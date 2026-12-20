
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  const safeLink = value => {
    if (!value) return "";
    const text = String(value).trim();
    if (text.startsWith("/")) return text.startsWith("//") || text.includes("\\") ? "" : text;
    try {
      const url = new URL(text, window.location.origin);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  };

  const formatDate = value => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
  };

  const fallback = {
    courses: [],
    assignments: [],
    projects: [],
    questions: [],
    recommendations: [],
    contributors: [],
    uploads: []
  };

  const state = { ...fallback, apiOnline: false };

  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(options.headers || {})
      }
    });

    const raw = await response.text();
    let data = null;

    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = raw;
    }

    if (!response.ok) {
      throw new Error(data?.detail || data?.message || `Request failed (${response.status})`);
    }

    return data;
  };

  function setApiStatus(message, mode = "normal") {
    const el = $("#apiStatus");
    if (!el) return;
    el.textContent = message;
    el.className = `api-status ${mode}`;
  }

  function collectionArray(value) {
    return Array.isArray(value) ? value : [];
  }

  async function loadData() {
    const names = [
      "courses",
      "assignments",
      "projects",
      "questions",
      "recommendations",
      "contributors",
      "uploads"
    ];

    const [statusResult, ...results] = await Promise.allSettled([
      api("/api/status"),
      ...names.map(name => api(`/api/${name}`))
    ]);

    let failures = 0;

    results.forEach((result, index) => {
      const name = names[index];

      if (result.status === "fulfilled") {
        state[name] = collectionArray(result.value);
      } else {
        failures += 1;
        state[name] = fallback[name];
      }
    });

    state.apiOnline = failures === 0;

    const storage = statusResult.status === "fulfilled"
      ? statusResult.value?.storage
      : null;

    if (failures === 0 && storage?.persistent) {
      setApiStatus("Connected · GitHub", "online");
    } else if (failures === 0 && storage?.mode === "local") {
      setApiStatus("Connected · local only", "warning");
    } else if (failures === names.length) {
      setApiStatus("Offline preview", "offline");
    } else {
      setApiStatus("Partially connected", "offline");
    }

    renderCourses();
    renderAssignments();
    renderProjects();
    populateCourseOptions();
    renderQuestions();
    renderRecommendations();
    renderContributors();
    renderUploads();
    route();
  }

  // Course listing: no search field, level filter or semester filter.
  function renderCourses() {
    const grid = $("#courseGrid");
    const empty = $("#courseEmpty");

    if (!grid || !empty) return;

    grid.innerHTML = state.courses.map(course => `
      <a class="course-card" href="#course/${encodeURIComponent(course.id)}">
        <b>${escapeHTML(course.code || "COURSE")}</b>
        <h3>${escapeHTML(course.name || "Untitled course")} →</h3>
        <p>${escapeHTML(course.level || "")} · ${escapeHTML(course.semester || "")}</p>
      </a>
    `).join("");

    empty.hidden = state.courses.length > 0;
  }

  function populateCourseOptions() {
    const questionCourse = $("#questionCourse");
    const filter = $("#questionFilter");

    if (questionCourse) {
      const oldCourse = questionCourse.value;

      questionCourse.innerHTML =
        '<option value="">Choose a course</option>' +
        state.courses.map(course => `
          <option value="${escapeHTML(course.code || course.id)}">
            ${escapeHTML(course.code || "")} — ${escapeHTML(course.name || "")}
          </option>
        `).join("");

      if ([...questionCourse.options].some(option => option.value === oldCourse)) {
        questionCourse.value = oldCourse;
      }
    }

    if (filter) {
      const oldFilter = filter.value;

      filter.innerHTML =
        '<option value="all">All courses</option>' +
        state.courses.map(course => `
          <option value="${escapeHTML(course.code || course.id)}">
            ${escapeHTML(course.code || course.name || "")}
          </option>
        `).join("");

      if ([...filter.options].some(option => option.value === oldFilter)) {
        filter.value = oldFilter;
      }
    }
  }

  function renderAssignments() {
    const container = $("#assignmentList");
    if (!container) return;

    container.innerHTML = state.assignments.map(item => {
      const status = item.status || "Open";
      const due = item.due_date
        ? ` · Due ${escapeHTML(formatDate(item.due_date))}`
        : "";

      const href = safeLink(item.url);

      return `
        <article class="assignment">
          <b>${escapeHTML(item.title || "Untitled assignment")}</b>
          <p>${escapeHTML(item.description || "")}</p>
          <small>${escapeHTML(item.course || "General")}${due} · </small>
          <span class="tag ${String(status).toLowerCase() === "open" ? "open" : ""}">
            ${escapeHTML(status)}
          </span>
          ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">Open task →</a>` : ""}
        </article>
      `;
    }).join("") || '<p class="muted">No assignments have been added yet.</p>';
  }

  function renderProjects() {
    const grid = $("#projectGrid");
    const empty = $("#projectEmpty");
    if (!grid || !empty) return;

    grid.innerHTML = state.projects.map(item => {
      const href = safeLink(item.url || item.link);

      return `
        <article class="project">
          <b>${escapeHTML(item.title || "Untitled project")}</b>
          <p>${escapeHTML(item.description || "")}</p>
          ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">View project →</a>` : ""}
        </article>
      `;
    }).join("");

    empty.hidden = state.projects.length > 0;
  }

  function renderQuestions() {
    const container = $("#questionList");
    const empty = $("#questionEmpty");
    if (!container || !empty) return;

    const search = ($("#questionSearch")?.value || "").trim().toLowerCase();
    const filter = $("#questionFilter")?.value || "all";

    const list = state.questions.filter(item =>
      (filter === "all" || item.course === filter) &&
      `${item.title || ""} ${item.body || ""}`.toLowerCase().includes(search)
    );

    container.innerHTML = list.map(item => `
      <article class="question">
        <b>${escapeHTML(item.title || "Untitled question")}</b>
        <p>${escapeHTML(item.body || "")}</p>
        <small>
          ${escapeHTML(item.course || "General")} ·
          ${escapeHTML(item.author || "Anonymous")}
          ${item.created_at ? ` · ${escapeHTML(formatDate(item.created_at))}` : ""}
        </small>
      </article>
    `).join("");

    empty.hidden = list.length > 0;
  }

  function renderRecommendations() {
    const container = $("#recommendationList");
    const empty = $("#recommendationEmpty");
    if (!container || !empty) return;

    container.innerHTML = state.recommendations.map(item => {
      const href = safeLink(item.url || item.link);

      return `
        <article class="resource-card">
          <span class="eyebrow">${escapeHTML(item.category || "RECOMMENDED")}</span>
          <b>${escapeHTML(item.title || "Untitled recommendation")}</b>
          <p>${escapeHTML(item.description || "")}</p>
          ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">Explore resource →</a>` : ""}
        </article>
      `;
    }).join("");

    empty.hidden = state.recommendations.length > 0;
  }

  function renderContributors() {
    const container = $("#contributorList");
    const empty = $("#contributorEmpty");
    if (!container || !empty) return;

    container.innerHTML = state.contributors.map(item => {
      const href = safeLink(item.profile_url || item.url);

      return `
        <article class="contributor-card">
          <b>${escapeHTML(item.name || "Contributor")}</b>
          <span>${escapeHTML(item.role || "Community contributor")}</span>
          <p>${escapeHTML(item.contribution || item.description || "")}</p>
          ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">View profile →</a>` : ""}
        </article>
      `;
    }).join("");

    empty.hidden = state.contributors.length > 0;
  }

  function renderUploads() {
    const container = $("#uploadList");
    const empty = $("#uploadEmpty");
    if (!container || !empty) return;

    container.innerHTML = state.uploads.map(item => {
      const href = safeLink(item.url);
      const size = Number(item.size)
        ? `${(Number(item.size) / 1024).toFixed(0)} KB`
        : "File";

      return `
        <article class="resource-card">
          <span class="eyebrow">${escapeHTML(item.category || "MATERIAL")}</span>
          <b>${escapeHTML(item.title || item.filename || "Learning material")}</b>
          <p>${escapeHTML(item.description || item.course || "")}</p>
          <small>${escapeHTML(item.filename || "")} · ${escapeHTML(size)}</small>
          ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">Open / download →</a>` : ""}
        </article>
      `;
    }).join("");

    empty.hidden = state.uploads.length > 0;
  }

  function renderCourseContent(container, course, tabName) {
    if (tabName === "Outline") {
      const outline = Array.isArray(course.outline) ? course.outline : [];

      container.innerHTML = outline.length
        ? `<ul class="detail-list">${outline.map(item => `
            <li>${escapeHTML(typeof item === "string" ? item : item.title || "")}</li>
          `).join("")}</ul>`
        : '<p class="muted">No course outline has been added yet.</p>';

      return;
    }

    if (tabName === "Materials") {
      const materials = Array.isArray(course.materials) ? course.materials : [];

      container.innerHTML = materials.length
        ? `<ul class="detail-list">${materials.map(material => {
            const title = typeof material === "string"
              ? material
              : material.title || material.filename || "Download";

            const href = typeof material === "object"
              ? safeLink(material.url)
              : "";

            return `<li>${href
              ? `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(title)}</a>`
              : escapeHTML(title)}</li>`;
          }).join("")}</ul>`
        : '<p class="muted">No course materials have been added yet.</p>';

      return;
    }
  }

  function showCourse(id) {
    const course = state.courses.find(item => String(item.id) === String(id));

    $("#courseDetail")?.remove();

    if (!course) return;

    const section = document.createElement("section");
    section.id = "courseDetail";
    section.className = "panel course-detail";

    const tabs = ["Outline", "Materials"];

    section.innerHTML = `
      <a href="#courses" class="resource">← Back to courses</a>
      <p class="eyebrow">
        ${escapeHTML(course.code || "")} ·
        ${escapeHTML(course.level || "")} ·
        ${escapeHTML(course.semester || "")}
      </p>
      <h1>${escapeHTML(course.name || "Untitled course")}</h1>

      <div class="tabs" role="tablist" aria-label="Course information">
        ${tabs.map((name, index) => `
          <button
            type="button"
            role="tab"
            aria-selected="${index === 0}"
            class="${index === 0 ? "active" : ""}"
            data-tab="${name}"
          >${name}</button>
        `).join("")}
      </div>

      <div id="courseContent"></div>
    `;

    $("#courses").after(section);

    const content = $("#courseContent", section);

    $$(".tabs button", section).forEach(button => {
      button.addEventListener("click", () => {
        $$(".tabs button", section).forEach(tab => {
          const active = tab === button;
          tab.classList.toggle("active", active);
          tab.setAttribute("aria-selected", String(active));
        });

        renderCourseContent(content, course, button.dataset.tab);
      });
    });

    renderCourseContent(content, course, "Outline");
    section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function route() {
    const hash = window.location.hash || "#home";

    if (hash.startsWith("#course/")) {
      const id = decodeURIComponent(hash.slice("#course/".length));
      showCourse(id);
    } else {
      $("#courseDetail")?.remove();
    }

    $("#nav")?.classList.remove("open");
    $("#menu")?.setAttribute("aria-expanded", "false");
  }

  // Question search remains available; course-list filters are removed.
  $("#questionSearch")?.addEventListener("input", renderQuestions);
  $("#questionFilter")?.addEventListener("change", renderQuestions);

  $("#questionForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const button = $("#questionSubmit");
    const formData = new FormData(form);

    const payload = {
      title: String(formData.get("title") || "").trim(),
      course: String(formData.get("course") || "").trim(),
      author: String(formData.get("author") || "").trim() || "Anonymous",
      body: String(formData.get("body") || "").trim()
    };

    button.disabled = true;
    button.textContent = "Sending…";
    $("#feedback").textContent = "";

    try {
      const created = await api("/api/questions", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      state.questions.unshift(created);
      form.reset();
      renderQuestions();

      $("#feedback").classList.remove("error");
      $("#feedback").textContent = "Your question has been shared with the community.";
      $("#questions").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
      $("#feedback").textContent =
        `Your question could not be submitted: ${error.message}. Please try again when the server is available.`;
      $("#feedback").classList.add("error");
    } finally {
      button.disabled = false;
      button.textContent = "Send question →";
    }
  });

  $("#menu")?.addEventListener("click", () => {
    const open = $("#nav").classList.toggle("open");
    $("#menu").setAttribute("aria-expanded", String(open));
  });

  $$("#nav a").forEach(link => {
    link.addEventListener("click", () => {
      $("#nav").classList.remove("open");
      $("#menu").setAttribute("aria-expanded", "false");
    });
  });

  window.addEventListener("hashchange", route);

  if ($("#year")) {
    $("#year").textContent = new Date().getFullYear();
  }

  loadData().catch(error => {
    console.error("Campus Correct could not load its data:", error);
    setApiStatus("Using offline preview", "offline");

    Object.keys(fallback).forEach(name => {
      state[name] = fallback[name];
    });

    renderCourses();
    renderAssignments();
    renderProjects();
    populateCourseOptions();
    renderQuestions();
    renderRecommendations();
    renderContributors();
    renderUploads();
    route();
  });
})();
