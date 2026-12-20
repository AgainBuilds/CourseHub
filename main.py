from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from storage import COLLECTIONS, DataStore, StorageError

BASE_DIR = Path(__file__).resolve().parent
app = FastAPI(
    title="Campus Correct API",
    description="Public academic resources and admin-only content management.",
    version="1.0.0",
)
store = DataStore()
TOKEN_LIFETIME_SECONDS = 12 * 60 * 60
MAX_UPLOAD_BYTES = 8 * 1024 * 1024


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def make_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def _sample_courses() -> list[dict[str, Any]]:
    return [
        {"id":"csi211","code":"CSI 211","name":"Data Structures","level":"200 Level","semester":"First Semester","desc":"Organizing, storing and processing data.","outline":["Introduction to data structures","Algorithm analysis","Linear and non-linear structures"],"scheme":["Weeks 1–2: Introduction","Weeks 3–5: Arrays, stacks and queues","Weeks 6–8: Linked lists and trees"],"topics":["Introduction to Data Structures","Arrays and Strings","Stacks and Queues","Linked Lists"],"materials":["Course outline (PDF)","Course scheme (PDF)","Lecture notes"]},
        {"id":"csi213","code":"CSI 213","name":"Database Systems","level":"200 Level","semester":"First Semester","desc":"Database design, queries and management.","outline":["Database concepts","Relational models","SQL and normalization"],"scheme":["Weeks 1–2: Fundamentals","Weeks 3–5: Relational modelling","Weeks 6–9: SQL"],"topics":["Database Fundamentals","Relational Model","SQL Basics","Normalization"],"materials":["Course outline (PDF)","SQL practice sheet"]},
        {"id":"csi215","code":"CSI 215","name":"Computer Networks","level":"200 Level","semester":"Second Semester","desc":"Network communication and protocols.","outline":["Network fundamentals","Network models","Routing and protocols"],"scheme":["Weeks 1–2: Foundations","Weeks 3–5: OSI and TCP/IP","Weeks 6–8: Routing"],"topics":["Network Fundamentals","OSI Model","IP Addressing","Routing"],"materials":["Course outline (PDF)","Course scheme (PDF)"]},
        {"id":"csi217","code":"CSI 217","name":"Web Technologies","level":"200 Level","semester":"Second Semester","desc":"The technologies behind the web.","outline":["Web architecture","HTML, CSS and JavaScript","HTTP and web services"],"scheme":["Weeks 1–2: Web foundations","Weeks 3–5: Frontend","Weeks 6–8: HTTP and APIs"],"topics":["How the Web Works","HTML and CSS","JavaScript","HTTP and APIs"],"materials":["Course outline (PDF)","Practice materials"]},
        {"id":"csi311","code":"CSI 311","name":"Operating Systems","level":"300 Level","semester":"First Semester","desc":"Processes, memory and operating systems.","outline":["OS concepts","Process management","Memory management"],"scheme":["Weeks 1–3: OS fundamentals","Weeks 4–6: Processes","Weeks 7–9: Memory"],"topics":["OS Fundamentals","Process Management","Memory Management"],"materials":["Course outline (PDF)"]},
        {"id":"csi313","code":"CSI 313","name":"Software Engineering","level":"300 Level","semester":"Second Semester","desc":"Methods for designing and building software.","outline":["Software processes","Requirements and design","Testing and maintenance"],"scheme":["Weeks 1–2: Processes","Weeks 3–5: Requirements","Weeks 6–9: Testing"],"topics":["Software Processes","Requirements","Software Design"],"materials":["Course outline (PDF)","Requirements template"]},
    ]


def _seed() -> None:
    courses = _sample_courses()
    assignments = [
        {"id":"assignment_data_structures","title":"Data Structures Exercise","description":"Practise arrays, stacks and queues.","course":"CSI 211","status":"Pending"},
        {"id":"assignment_database","title":"Database Systems Practice","description":"Write queries using sample tables.","course":"CSI 213","status":"Open"},
        {"id":"assignment_web","title":"Web Technologies Task","description":"Create a simple responsive page.","course":"CSI 217","status":"Pending"},
    ]
    projects = [
        {"id":"project_resource_page","title":"Student resource page","description":"Organize useful learning links."},
        {"id":"project_task_tracker","title":"Task tracker","description":"Practise adding and completing tasks."},
        {"id":"project_open_source","title":"Open-source starter","description":"Explore beginner-friendly contributions."},
    ]
    seeds = {
        "courses": courses,
        "assignments": assignments,
        "projects": projects,
        "questions": [],
        "recommendations": [],
        "contributors": [],
        "uploads": [],
    }
    for name, records in seeds.items():
        store.seed_collection(name, records)


try:
    _seed()
except StorageError as exc:
    # The app remains able to start; API requests will report storage errors.
    print(f"Campus Correct storage initialization warning: {exc}")


def _b64(data: bytes) -> str:
    import base64
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _unb64(value: str) -> bytes:
    import base64
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def issue_token() -> str:
    password = os.getenv("ADMIN_PASSWORD", "")
    if not password:
        raise HTTPException(status_code=503, detail="Admin login is not configured on the server.")
    payload = _b64(json.dumps({"exp": int(time.time()) + TOKEN_LIFETIME_SECONDS, "nonce": secrets.token_hex(8)}).encode())
    signature = hmac.new(password.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"


def require_admin(authorization: str | None = Header(default=None)) -> str:
    password = os.getenv("ADMIN_PASSWORD", "")
    if not password:
        raise HTTPException(status_code=503, detail="Admin login is not configured on the server.")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin login required.")
    token = authorization[7:].strip()
    try:
        payload_part, signature = token.split(".", 1)
        expected = hmac.new(password.encode(), payload_part.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("signature")
        payload = json.loads(_unb64(payload_part))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("expired")
    except Exception:
        raise HTTPException(status_code=401, detail="Admin session is invalid or expired.")
    return "admin"


class LoginBody(BaseModel):
    password: str = Field(min_length=1, max_length=256)


class QuestionBody(BaseModel):
    title: str = Field(min_length=3, max_length=100)
    course: str = Field(min_length=1, max_length=80)
    author: str = Field(default="Anonymous", max_length=40)
    body: str = Field(min_length=5, max_length=1500)


@app.exception_handler(StorageError)
async def storage_exception_handler(_request, exc: StorageError):
    return Response(
        content=json.dumps({"detail": str(exc)}),
        status_code=503,
        media_type="application/json",
    )


@app.get("/health")
def health():
    return {"ok": True, "service": "Campus Correct", "storage": store.status()}


@app.get("/api/status")
def api_status():
    return {"ok": True, "storage": store.status()}


@app.get("/api/{collection}")
def get_collection(collection: str):
    if collection not in COLLECTIONS:
        raise HTTPException(status_code=404, detail="Collection not found")
    try:
        records = store.read_collection(collection)
        if collection == "questions":
            records = [item for item in records if str(item.get("status", "published")).lower() not in {"hidden", "pending", "draft"}]
        if collection == "uploads":
            return [{key: value for key, value in item.items() if key != "storage_path"} for item in records]
        return records
    except StorageError:
        raise


@app.post("/api/questions", status_code=201)
def submit_question(body: QuestionBody):
    record = {
        "id": make_id("question"),
        "title": body.title.strip(),
        "course": body.course.strip(),
        "author": body.author.strip() or "Anonymous",
        "body": body.body.strip(),
        "status": "published",
        "created_at": now_iso(),
    }
    store.mutate_collection("questions", lambda rows: rows.insert(0, record))
    return record


@app.post("/api/admin/login")
def admin_login(body: LoginBody):
    password = os.getenv("ADMIN_PASSWORD", "")
    if not password:
        raise HTTPException(status_code=503, detail="Admin login is not configured on the server.")
    if not hmac.compare_digest(body.password, password):
        raise HTTPException(status_code=401, detail="Incorrect admin password.")
    return {"token": issue_token(), "expires_in": TOKEN_LIFETIME_SECONDS}


@app.get("/api/admin/{collection}")
def admin_get_collection(collection: str, _admin: str = Depends(require_admin)):
    if collection not in COLLECTIONS:
        raise HTTPException(status_code=404, detail="Collection not found")
    return store.read_collection(collection)


@app.post("/api/admin/{collection}", status_code=201)
def admin_create_record(collection: str, payload: dict[str, Any], _admin: str = Depends(require_admin)):
    if collection not in COLLECTIONS or collection == "uploads":
        raise HTTPException(status_code=404, detail="Collection not found or use the upload endpoint")
    record = dict(payload)
    record["id"] = str(record.get("id") or make_id(collection[:-1] if collection.endswith("s") else collection))
    record.setdefault("created_at", now_iso())
    store.mutate_collection(collection, lambda rows: rows.append(record))
    return record


@app.put("/api/admin/{collection}/{item_id}")
def admin_update_record(collection: str, item_id: str, payload: dict[str, Any], _admin: str = Depends(require_admin)):
    if collection not in COLLECTIONS:
        raise HTTPException(status_code=404, detail="Collection not found")
    result: dict[str, Any] = {}
    found = False

    def update(rows: list[dict[str, Any]]):
        nonlocal found, result
        for index, row in enumerate(rows):
            if str(row.get("id")) == item_id:
                found = True
                result = {**row, **payload, "id": item_id, "updated_at": now_iso()}
                rows[index] = result
                return
    store.mutate_collection(collection, update)
    if not found:
        raise HTTPException(status_code=404, detail="Record not found")
    return result


@app.delete("/api/admin/{collection}/{item_id}")
def admin_delete_record(collection: str, item_id: str, _admin: str = Depends(require_admin)):
    if collection not in COLLECTIONS:
        raise HTTPException(status_code=404, detail="Collection not found")
    removed: dict[str, Any] = {}

    def delete(rows: list[dict[str, Any]]):
        nonlocal removed
        for index, row in enumerate(rows):
            if str(row.get("id")) == item_id:
                removed = rows.pop(index)
                return
    store.mutate_collection(collection, delete)
    if not removed:
        raise HTTPException(status_code=404, detail="Record not found")
    if collection == "uploads" and removed.get("storage_path"):
        store.delete_upload(removed["storage_path"])
    return {"deleted": True, "id": item_id}


@app.post("/api/admin/uploads/upload", status_code=201)
async def admin_upload(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    description: str = Form(default=""),
    category: str = Form(default="General"),
    course: str = Form(default=""),
    _admin: str = Depends(require_admin),
):
    filename = Path(file.filename or "upload").name
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="The selected file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File is too large. Maximum size is 8 MB.")
    upload_id = make_id("upload")
    storage_path = store.save_upload(upload_id, filename, content)
    record = {
        "id": upload_id,
        "title": title.strip() or filename,
        "description": description.strip(),
        "category": category.strip() or "General",
        "course": course.strip(),
        "filename": filename,
        "content_type": file.content_type or "application/octet-stream",
        "size": len(content),
        "storage_path": storage_path,
        "url": f"/api/uploads/{upload_id}",
        "created_at": now_iso(),
    }
    try:
        store.mutate_collection("uploads", lambda rows: rows.insert(0, record))
    except Exception:
        store.delete_upload(storage_path)
        raise
    return record


@app.get("/api/uploads/{upload_id}")
def get_upload(upload_id: str):
    records = store.read_collection("uploads")
    record = next((item for item in records if str(item.get("id")) == upload_id), None)
    if not record:
        raise HTTPException(status_code=404, detail="File not found")
    try:
        content = store.read_upload(record.get("storage_path", ""))
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="File not found")
    original_filename = str(record.get("filename", "download"))
    filename = re.sub(r'[^A-Za-z0-9._ -]', "_", original_filename)
    return Response(
        content=content,
        media_type=record.get("content_type") or "application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename=\"{filename}\"; filename*=UTF-8''{quote(original_filename)}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(BASE_DIR / "index.html")


@app.get("/admin", include_in_schema=False)
@app.get("/admin/", include_in_schema=False)
def admin_page():
    return FileResponse(BASE_DIR / "admin.html")


@app.get("/{asset_name}", include_in_schema=False)
def frontend_assets(asset_name: str):
    allowed = {"app.js", "styles.css", "admin.js", "admin.css", "favicon.ico"}
    if asset_name not in allowed:
        raise HTTPException(status_code=404, detail="Not found")
    path = BASE_DIR / asset_name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(path)
