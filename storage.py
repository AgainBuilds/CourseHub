"""GitHub-backed JSON and upload storage, with a local development fallback."""
from __future__ import annotations

import base64
import json
import os
import re
import threading
import time
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote

import requests

BASE_DIR = Path(__file__).resolve().parent
COLLECTIONS = {
    "courses", "assignments", "projects", "questions",
    "recommendations", "contributors", "uploads",
}


def _safe_name(value: str) -> str:
    name = Path(value or "file").name
    name = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("._")
    return (name or "file")[:100]


class StorageError(RuntimeError):
    pass


class DataStore:
    """Stores JSON in a dedicated Git branch when configured; local files otherwise.

    GitHub writes use the Contents API and retry SHA conflicts by re-reading the
    collection and replaying the requested mutation. Local mode is intended for
    development only; Render should be configured with GITHUB_TOKEN and
    GITHUB_REPO so data survives redeploys.
    """

    def __init__(self) -> None:
        self.token = os.getenv("GITHUB_TOKEN", "").strip()
        self.repo = os.getenv("GITHUB_REPO", "").strip()
        self.branch = os.getenv("GITHUB_DATA_BRANCH", "campus-correct-data").strip()
        self.remote = bool(self.token and self.repo)
        self.base_url = "https://api.github.com"
        self.session = requests.Session()
        self.session.headers.update({
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "Campus-Correct/1.0",
        })
        if self.remote:
            self.session.headers["Authorization"] = f"Bearer {self.token}"
        self._lock = threading.RLock()
        self._branch_ready = False

    def status(self) -> dict[str, Any]:
        return {
            "mode": "github" if self.remote else "local",
            "persistent": self.remote,
            "repository_configured": bool(self.repo),
        }

    def _api(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        try:
            response = self.session.request(method, url, timeout=25, **kwargs)
        except requests.RequestException as exc:
            raise StorageError(f"Could not reach GitHub storage: {exc}") from exc
        return response

    def _check(self, response: requests.Response, expected: tuple[int, ...] = (200,)) -> None:
        if response.status_code not in expected:
            try:
                detail = response.json().get("message", "GitHub API request failed")
            except Exception:
                detail = "GitHub API request failed"
            # Do not include request headers or tokens in error messages.
            raise StorageError(f"GitHub storage error ({response.status_code}): {detail}")

    def _repo_url(self, suffix: str = "") -> str:
        return f"{self.base_url}/repos/{self.repo}{suffix}"

    def _ensure_branch(self) -> None:
        if not self.remote or self._branch_ready:
            return
        with self._lock:
            if self._branch_ready:
                return
            branch_url = self._repo_url(f"/branches/{quote(self.branch, safe='')}")
            check = self._api("GET", branch_url)
            if check.status_code == 200:
                self._branch_ready = True
                return
            if check.status_code != 404:
                self._check(check)

            repo_response = self._api("GET", self._repo_url())
            self._check(repo_response)
            default_branch = repo_response.json().get("default_branch") or "main"
            ref_response = self._api(
                "GET", self._repo_url(f"/git/ref/heads/{quote(default_branch, safe='')}")
            )
            self._check(ref_response)
            sha = ref_response.json()["object"]["sha"]
            created = self._api(
                "POST", self._repo_url("/git/refs"),
                json={"ref": f"refs/heads/{self.branch}", "sha": sha},
            )
            if created.status_code not in (201, 422):
                self._check(created, (201,))
            # 422 can mean another app replica created the branch at the same time.
            verify = self._api("GET", branch_url)
            self._check(verify)
            self._branch_ready = True

    def _content_url(self, path: str) -> str:
        encoded = "/".join(quote(part, safe="") for part in path.split("/"))
        return self._repo_url(f"/contents/{encoded}")

    def _read_remote(self, path: str) -> tuple[Any, str | None]:
        self._ensure_branch()
        response = self._api("GET", self._content_url(path), params={"ref": self.branch})
        if response.status_code == 404:
            return None, None
        self._check(response)
        body = response.json()
        try:
            raw = base64.b64decode(body.get("content", "")).decode("utf-8")
            return json.loads(raw), body.get("sha")
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise StorageError(f"Stored JSON file is invalid: {path}") from exc

    def _write_remote(self, path: str, value: Any, sha: str | None) -> str:
        self._ensure_branch()
        payload: dict[str, Any] = {
            "message": f"Campus Correct: update {path}",
            "content": base64.b64encode(
                json.dumps(value, ensure_ascii=False, indent=2).encode("utf-8")
            ).decode("ascii"),
            "branch": self.branch,
        }
        if sha:
            payload["sha"] = sha
        response = self._api("PUT", self._content_url(path), json=payload)
        self._check(response, (200, 201))
        return response.json().get("content", {}).get("sha", "")

    def _local_path(self, collection: str) -> Path:
        return BASE_DIR / f"_data_{collection}.json"

    def read_collection(self, collection: str) -> list[dict[str, Any]]:
        if collection not in COLLECTIONS:
            raise ValueError("Unknown collection")
        if self.remote:
            value, _ = self._read_remote(f"data/{collection}.json")
            return value if isinstance(value, list) else []
        path = self._local_path(collection)
        if not path.exists():
            return []
        try:
            value = json.loads(path.read_text(encoding="utf-8"))
            return value if isinstance(value, list) else []
        except (OSError, json.JSONDecodeError) as exc:
            raise StorageError(f"Local data file is invalid: {path.name}") from exc

    def mutate_collection(
        self,
        collection: str,
        mutator: Callable[[list[dict[str, Any]]], Any],
    ) -> Any:
        if collection not in COLLECTIONS:
            raise ValueError("Unknown collection")
        with self._lock:
            if not self.remote:
                path = self._local_path(collection)
                current = self.read_collection(collection)
                result = mutator(current)
                path.write_text(json.dumps(current, ensure_ascii=False, indent=2), encoding="utf-8")
                return result

            file_path = f"data/{collection}.json"
            last_error: Exception | None = None
            for _ in range(5):
                current, sha = self._read_remote(file_path)
                if not isinstance(current, list):
                    current = []
                result = mutator(current)
                try:
                    self._write_remote(file_path, current, sha)
                    return result
                except StorageError as exc:
                    # Contents API reports a SHA conflict as 409 or 422.
                    if "(409)" not in str(exc) and "(422)" not in str(exc):
                        raise
                    last_error = exc
                    time.sleep(0.25)
            raise StorageError(f"Could not save {collection} after repeated conflicts: {last_error}")

    def seed_collection(self, collection: str, records: list[dict[str, Any]]) -> None:
        if self.remote:
            existing, _ = self._read_remote(f"data/{collection}.json")
            if existing is None:
                self._write_remote(f"data/{collection}.json", records, None)
        else:
            path = self._local_path(collection)
            if not path.exists():
                path.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")

    def save_upload(self, upload_id: str, filename: str, content: bytes) -> str:
        safe = _safe_name(filename)
        storage_path = f"uploads/{upload_id}-{safe}"
        if self.remote:
            self._ensure_branch()
            # Use the Contents API to create a binary blob on the data branch.
            response = self._api(
                "PUT", self._content_url(storage_path),
                json={
                    "message": f"Campus Correct: upload {safe}",
                    "content": base64.b64encode(content).decode("ascii"),
                    "branch": self.branch,
                },
            )
            self._check(response, (200, 201))
        else:
            local = BASE_DIR / f"_upload_{upload_id}_{safe}"
            local.write_bytes(content)
            storage_path = local.name
        return storage_path

    def read_upload(self, storage_path: str) -> bytes:
        if self.remote:
            response = self._api(
                "GET", self._content_url(storage_path),
                params={"ref": self.branch},
                headers={"Accept": "application/vnd.github.raw+json"},
            )
            self._check(response)
            return response.content
        safe_path = Path(storage_path).name
        local = BASE_DIR / safe_path
        if not local.is_file() or local.parent.resolve() != BASE_DIR.resolve():
            raise FileNotFoundError("Upload not found")
        return local.read_bytes()

    def delete_upload(self, storage_path: str) -> None:
        if not storage_path:
            return
        if self.remote:
            self._ensure_branch()
            response = self._api(
                "GET", self._content_url(storage_path), params={"ref": self.branch}
            )
            if response.status_code == 404:
                return
            self._check(response)
            sha = response.json().get("sha")
            deleted = self._api(
                "DELETE", self._content_url(storage_path),
                json={"message": "Campus Correct: delete upload", "sha": sha, "branch": self.branch},
            )
            self._check(deleted, (200,))
        else:
            local = BASE_DIR / Path(storage_path).name
            if local.parent.resolve() == BASE_DIR.resolve() and local.exists():
                local.unlink()
