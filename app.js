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
    courses: [
      { id: "csi211", code: "CSI 211", name: "Data Structures", level: "200 Level", semester: "First Semester", desc: "Organizing, storing and processing data.", outline: ["Introduction to data structures", "Algorithm analysis", "Linear and non-linear structures"], scheme: ["Weeks 1–2: Introduction", "Weeks 3–5: Arrays, stacks and queues", "Weeks 6–8: Linked lists and trees"], topics: ["Introduction to Data Structures", "Arrays and Strings", "Stacks and Queues", "Linked Lists"], materials: ["Course outline (PDF)", "Course scheme (PDF)", "Lecture notes"] },
      { id: "csi213", code: "CSI 213", name: "Database Systems", level: "200 Level", semester: "First Semester", desc: "Database design, queries and management.", outline: ["Database concepts", "Relational models", "SQL and normalization"], scheme: ["Weeks 1–2: Fundamentals", "Weeks 3–5: Relational modelling", "Weeks 6–9: SQL"], topics: ["Database Fundamentals", "Relational Model", "SQL Basics", "Normalization"], materials: ["Course outline (PDF)", "SQL practice sheet"] },
      { id: "csi215", code: "CSI 215", name: "Computer Networks", level: "200 Level", semester: "Second Semester", desc: "Network communication and protocols.", outline: ["Network fundamentals", "Network models", "Routing and protocols"], scheme: ["Weeks 1–2: Foundations", "Weeks 3–5: OSI and TCP/IP", "Weeks 6–8: Routing"], topics: ["Network Fundamentals", "OSI Model", "IP Addressing", "Routing"], materials: ["Course outline (PDF)", "Course scheme (PDF)"] },
      { id: "csi217", code: "CSI 217", name: "Web Technologies", level: "200 Level", semester: "Second Semester", desc: "The technologies behind the web.", outline: ["Web architecture", "HTML, CSS and JavaScript", "HTTP and web services"], scheme: ["Weeks 1–2: Web foundations", "Weeks 3–5: Frontend", "Weeks 6–8: HTTP and APIs"], topics: ["How the Web Works", "HTML and CSS", "JavaScript", "HTTP and APIs"], materials: ["Course outline (PDF)", "Practice materials"] },
      { id: "csi311", code: "CSI 311", name: "Operating Systems", level: "300 Level", semester: "First Semester", desc: "Processes, memory and operating systems.", outline: ["OS concepts", "Process management", "Memory management"], scheme: ["Weeks 1–3: OS fundamentals", "Weeks 4–6: Processes", "Weeks 7–9: Memory"], topics: ["OS Fundamentals", "Process Management", "Memory Management"], materials: ["Course outline (PDF)"] },
      { id: "csi313", code: "CSI 313", name: "Software Engineering", level: "300 Level", semester: "Second Semester", desc: "Methods for designing and building software.", outline: ["Software processes", "Requirements and design", "Testing and maintenance"], scheme: ["Weeks 1–2: Processes", "Weeks 3–5: Requirements", "Weeks 6–9: Testing"], topics: ["Software Processes", "Requirements", "Software Design"], materials: ["Course outline (PDF)", "Requirements template"] }
    ],
    assignments: [
      { id: "assignment_data_structures", title: "Data Structures Exercise", description: "Practise arrays, stacks and queues.", course: "CSI 211", status: "Pending" },
      { id: "assignment_database", title: "Database Systems Practice", description: "Write queries using sample tables.", course: "CSI 213", status: "Open" },
      { id: "assignment_web", title: "Web Technologies Task", description: "Create a simple responsive page.", course: "CSI 217", status: "Pending" }
    ],
    projects: [
      { id: "project_resource_page", title: "Student resource page", description: "Organize useful learning links." },
      { id: "project_task_tracker", title: "Task tracker", description: "Practise adding and completing tasks." },
      { id: "project_open_source", title: "Open-source starter", description: "Explore beginner-friendly contributions." }
    ],
    questions: [], recommendations: [], contributors: [], uploads: []
  };

  const state = { ...fallback, apiOnline: false };
  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      ...options,
      headers: { ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...(options.headers || {}) }
    });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
    if (!response.ok) throw new Error(data?.detail || data?.message || `Request failed (${response.status})`);
    return data;
  };

  function setApiStatus(message, mode = "normal") {
    const el = $("#apiStatus");
    if (!el) return;
    el.textContent = message;
    el.className = `api-status ${mode}`;
  }

  function collectionArray(value) { return Array.isArray(value) ? value : []; }

  async function loadData() {
    const names = ["courses", "assignments", "projects", "questions", "recommendations", "contributors", "uploads"];
    const [statusResult, ...results] = await Promise.allSettled([
      api("/api/status"),
      ...names.map(name => api(`/api/${name}`))
    ]);
    let failures = 0;
    results.forEach((result, index) => {
      const name = names[index];
      if (result.status === "fulfilled") state[name] = collectionArray(result.value);
      else {
        failures += 1;
        state[name] = fallback[name];
      }
    });
    state.apiOnline = failures === 0;
    const storage = statusResult.status === "fulfilled" ? statusResult.value?.storage : null;
    if (failures === 0 && storage?.persistent) setApiStatus("Connected · GitHub", "online");
    else if (failures === 0 && storage?.mode === "local") setApiStatus("Connected · local only", "warning");
    else if (failures === names.length) setApiStatus("Offline preview", "offline");
    else setApiStatus("Partially connected", "offline");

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

  function renderCourses() {
    const search = $("#courseSearch").value.trim().toLowerCase();
    const level = $("#level").value;
    const semester = $("#semester").value;
    const list = state.courses.filter(course =>
      (level === "all" || course.level === level) &&
      (semester === "all" || course.semester === semester) &&
      `${course.code || ""} ${course.name || ""}`.toLowerCase().includes(search)
    );
    $("#courseGrid").innerHTML = list.map(course => `
      <a class="course-card" href="#course/${encodeURIComponent(course.id)}">
        <b>${escapeHTML(course.code || "COURSE")}</b>
        <h3>${escapeHTML(course.name || "Untitled course")} →</h3>
        <p>${escapeHTML(course.level || "")} · ${escapeHTML(course.semester || "")}</p>
      </a>`).join("");
    $("#courseEmpty").hidden = list.length > 0;
  }

  function populateCourseOptions() {
    const questionCourse = $("#questionCourse");
    const filter = $("#questionFilter");
    const oldCourse = questionCourse.value;
    const oldFilter = filter.value;
    questionCourse.innerHTML = '<option value="">Choose a course</option>' + state.courses.map(course =>
      `<option value="${escapeHTML(course.code || course.id)}">${escapeHTML(course.code || "")} — ${escapeHTML(course.name || "")}</option>`
    ).join("");
    filter.innerHTML = '<option value="all">All courses</option>' + state.courses.map(course =>
      `<option value="${escapeHTML(course.code || course.id)}">${escapeHTML(course.code || course.name || "")}</option>`
    ).join("");
    if ([...questionCourse.options].some(option => option.value === oldCourse)) questionCourse.value = oldCourse;
    if ([...filter.options].some(option => option.value === oldFilter)) filter.value = oldFilter;
  }

  function renderAssignments() {
    const list = state.assignments;
    $("#assignmentList").innerHTML = list.map(item => {
      const status = item.status || "Open";
      const due = item.due_date ? ` · Due ${escapeHTML(formatDate(item.due_date))}` : "";
      return `<article class="assignment"><b>${escapeHTML(item.title || "Untitled assignment")}</b>
        <p>${escapeHTML(item.description || "")}</p>
        <small>${escapeHTML(item.course || "General")}${due} · </small>
        <span class="tag ${String(status).toLowerCase() === "open" ? "open" : ""}">${escapeHTML(status)}</span>
        ${item.url && safeLink(item.url) ? `<a class="inline-link" href="${escapeHTML(safeLink(item.url))}" target="_blank" rel="noopener noreferrer">Open task →</a>` : ""}
      </article>`;
    }).join("") || '<p class="muted">No assignments have been added yet.</p>';
  }

  function renderProjects() {
    $("#projectGrid").innerHTML = state.projects.map(item => {
      const href = safeLink(item.url || item.link);
      return `<article class="project"><b>${escapeHTML(item.title || "Untitled project")}</b><p>${escapeHTML(item.description || "")}</p>
        ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">View project →</a>` : ""}</article>`;
    }).join("");
    $("#projectEmpty").hidden = state.projects.length > 0;
  }

  function renderQuestions() {
    const search = $("#questionSearch").value.trim().toLowerCase();
    const filter = $("#questionFilter").value;
    const list = state.questions.filter(item =>
      (filter === "all" || item.course === filter) &&
      `${item.title || ""} ${item.body || ""}`.toLowerCase().includes(search)
    );
    $("#questionList").innerHTML = list.map(item => `
      <article class="question"><b>${escapeHTML(item.title || "Untitled question")}</b>
        <p>${escapeHTML(item.body || "")}</p>
        <small>${escapeHTML(item.course || "General")} · ${escapeHTML(item.author || "Anonymous")}${item.created_at ? ` · ${escapeHTML(formatDate(item.created_at))}` : ""}</small>
      </article>`).join("");
    $("#questionEmpty").hidden = list.length > 0;
  }

  function renderRecommendations() {
    $("#recommendationList").innerHTML = state.recommendations.map(item => {
      const href = safeLink(item.url || item.link);
      return `<article class="resource-card"><span class="eyebrow">${escapeHTML(item.category || "RECOMMENDED")}</span>
        <b>${escapeHTML(item.title || "Untitled recommendation")}</b><p>${escapeHTML(item.description || "")}</p>
        ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">Explore resource →</a>` : ""}</article>`;
    }).join("");
    $("#recommendationEmpty").hidden = state.recommendations.length > 0;
  }

  function renderContributors() {
    $("#contributorList").innerHTML = state.contributors.map(item => {
      const href = safeLink(item.profile_url || item.url);
      return `<article class="contributor-card"><b>${escapeHTML(item.name || "Contributor")}</b>
        <span>${escapeHTML(item.role || "Community contributor")}</span><p>${escapeHTML(item.contribution || item.description || "")}</p>
        ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">View profile →</a>` : ""}</article>`;
    }).join("");
    $("#contributorEmpty").hidden = state.contributors.length > 0;
  }

  function renderUploads() {
    $("#uploadList").innerHTML = state.uploads.map(item => {
      const href = safeLink(item.url);
      const size = Number(item.size) ? `${(Number(item.size) / 1024).toFixed(0)} KB` : "File";
      return `<article class="resource-card"><span class="eyebrow">${escapeHTML(item.category || "MATERIAL")}</span>
        <b>${escapeHTML(item.title || item.filename || "Learning material")}</b><p>${escapeHTML(item.description || item.course || "")}</p>
        <small>${escapeHTML(item.filename || "")} · ${escapeHTML(size)}</small>
        ${href ? `<a class="inline-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">Open / download →</a>` : ""}</article>`;
    }).join("");
    $("#uploadEmpty").hidden = state.uploads.length > 0;
  }

  function renderCourseContent(container, course, tabName) {
    const list = Array.isArray(course[tabName.toLowerCase()]) ? course[tabName.toLowerCase()] : [];
    if (tabName === "Overview") {
      container.innerHTML = `<p>${escapeHTML(course.desc || "Course overview not added yet.")}</p>`;
      return;
    }
    if (tabName === "Topics") {
      container.innerHTML = list.length ? list.map((topic, index) => {
        const value = typeof topic === "string" ? topic : topic.title || "Topic";
        const notes = typeof topic === "object" ? topic.description || "" : "Topic notes and learning materials will be added here.";
        return `<details><summary>${index + 1}. ${escapeHTML(value)}</summary><p class="muted">${escapeHTML(notes)}</p></details>`;
      }).join("") : '<p class="muted">No topics have been added yet.</p>';
      return;
    }
    if (tabName === "Materials") {
      container.innerHTML = list.length ? `<ul class="detail-list">${list.map(material => {
        const title = typeof material === "string" ? material : material.title || material.filename || "Download";
        const href = typeof material === "object" ? safeLink(material.url) : "";
        return `<li>${href ? `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(title)}</a>` : escapeHTML(title)}</li>`;
      }).join("")}</ul>` : '<p class="muted">No course materials have been added yet.</p>';
      return;
    }
    container.innerHTML = list.length ? `<ul class="detail-list">${list.map(item => `<li>${escapeHTML(item)}</li>`).join("")}</ul>` : `<p class="muted">No ${escapeHTML(tabName.toLowerCase())} has been added yet.</p>`;
  }

  function showCourse(id) {
    const course = state.courses.find(item => String(item.id) === String(id));
    $("#courseDetail")?.remove();
    if (!course) return;
    const section = document.createElement("section");
    section.id = "courseDetail";
    section.className = "panel course-detail";
    const tabs = ["Overview", "Outline", "Scheme", "Topics", "Materials"];
    section.innerHTML = `<a href="#courses" class="resource">← Back to courses</a>
      <p class="eyebrow">${escapeHTML(course.code || "")} · ${escapeHTML(course.level || "")} · ${escapeHTML(course.semester || "")}</p>
      <h1>${escapeHTML(course.name || "Untitled course")}</h1><p class="muted">${escapeHTML(course.desc || "")}</p>
      <div class="tabs" role="tablist" aria-label="Course information">${tabs.map((name, index) => `<button type="button" role="tab" aria-selected="${index === 0}" class="${index === 0 ? "active" : ""}" data-tab="${name}">${name}</button>`).join("")}</div>
      <div id="courseContent"></div>`;
    $("#courses").after(section);
    const content = $("#courseContent", section);
    $$(".tabs button", section).forEach(button => button.addEventListener("click", () => {
      $$(".tabs button", section).forEach(tab => {
        const active = tab === button;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      renderCourseContent(content, course, button.dataset.tab);
    }));
    renderCourseContent(content, course, "Overview");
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
    $("#nav").classList.remove("open");
    $("#menu").setAttribute("aria-expanded", "false");
  }

  $("#level").addEventListener("change", renderCourses);
  $("#semester").addEventListener("change", renderCourses);
  $("#courseSearch").addEventListener("input", renderCourses);
  $("#questionSearch").addEventListener("input", renderQuestions);
  $("#questionFilter").addEventListener("change", renderQuestions);

  $("#questionForm").addEventListener("submit", async event => {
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
      const created = await api("/api/questions", { method: "POST", body: JSON.stringify(payload) });
      state.questions.unshift(created);
      form.reset();
      renderQuestions();
      $("#feedback").classList.remove("error");
      $("#feedback").textContent = "Your question has been shared with the community.";
      $("#questions").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
      $("#feedback").textContent = `Your question could not be submitted: ${error.message}. Please try again when the server is available.`;
      $("#feedback").classList.add("error");
    } finally {
      button.disabled = false;
      button.textContent = "Send question →";
    }
  });

  $("#menu").addEventListener("click", () => {
    const open = $("#nav").classList.toggle("open");
    $("#menu").setAttribute("aria-expanded", String(open));
  });
  $$("#nav a").forEach(link => link.addEventListener("click", () => {
    $("#nav").classList.remove("open");
    $("#menu").setAttribute("aria-expanded", "false");
  }));
  window.addEventListener("hashchange", route);
  $("#year").textContent = new Date().getFullYear();

  loadData().catch(error => {
    console.error("Campus Correct could not load its data:", error);
    setApiStatus("Using offline preview", "offline");
    Object.keys(fallback).forEach(name => { state[name] = fallback[name]; });
    renderCourses(); renderAssignments(); renderProjects(); populateCourseOptions();
    renderQuestions(); renderRecommendations(); renderContributors(); renderUploads(); route();
  });
})();
