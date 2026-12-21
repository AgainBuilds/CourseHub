
(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  const tokenKey = "campusCorrectAdminToken";
  let token = sessionStorage.getItem(tokenKey) || "";
  let records = [];
  let selectedId = null;
  let isNew = false;
  let originalRecord = {};

  const fields = {
    courses: [
      { key: "code", label: "Course code", required: true },
      { key: "name", label: "Course name", required: true },
      {
        key: "level",
        label: "Level",
        type: "select",
        options: ["100 Level", "200 Level", "300 Level", "400 Level"],
        required: true
      },
      {
        key: "semester",
        label: "Semester",
        type: "select",
        options: ["First Semester", "Second Semester"],
        required: true
      },
      {
        key: "units",
        label: "Credit units",
        type: "number",
        min: "0",
        step: "1",
        required: true,
        placeholder: "e.g. 3"
      },
      {
        key: "status",
        label: "Course status",
        type: "select",
        options: ["C", "R"],
        required: true,
        help: "C = Compulsory; R = Required."
      },
      {
        key: "lh",
        label: "Lecture hours (LH)",
        type: "number",
        min: "0",
        step: "1",
        placeholder: "e.g. 30"
      },
      {
        key: "ph",
        label: "Practical hours (PH)",
        type: "number",
        min: "0",
        step: "1",
        placeholder: "e.g. 45"
      },
      { key: "desc", label: "Course description", type: "textarea", full: true },
      {
        key: "outline",
        label: "Course outline",
        type: "lines",
        full: true,
        help: "One outline item per line."
      },
      {
        key: "scheme",
        label: "Course scheme",
        type: "lines",
        full: true,
        help: "One week or scheme item per line."
      },
      {
        key: "topics",
        label: "Topics",
        type: "lines",
        full: true,
        help: "One topic per line."
      },
      {
        key: "materials",
        label: "Materials labels",
        type: "lines",
        full: true,
        help: "One material label per line. Upload actual files below."
      }
    ],

    assignments: [
      { key: "course", label: "Course code", required: true, placeholder: "e.g. CSC 201" },
      { key: "due_date", label: "Test date", type: "date", required: true },
      { key: "description", label: "Note (optional)", type: "textarea", full: true }
    ],

    projects: [
      { key: "title", label: "Project title", required: true },
      { key: "url", label: "Project link", type: "url" },
      { key: "description", label: "Description", type: "textarea", full: true }
    ],

    questions: [
      { key: "title", label: "Question title", required: true },
      { key: "course", label: "Course code", required: true },
      { key: "author", label: "Author" },
      {
        key: "status",
        label: "Visibility",
        type: "select",
        options: ["published", "pending", "hidden"]
      },
      {
        key: "body",
        label: "Question details",
        type: "textarea",
        full: true,
        required: true
      }
    ],

    recommendations: [
      { key: "title", label: "Recommendation title", required: true },
      { key: "category", label: "Category" },
      { key: "url", label: "Resource link", type: "url", full: true },
      { key: "description", label: "Description", type: "textarea", full: true }
    ],

    contributors: [
      { key: "name", label: "Contributor name", required: true },
      { key: "role", label: "Role" },
      { key: "profile_url", label: "Profile link", type: "url", full: true },
      { key: "contribution", label: "Contribution", type: "textarea", full: true }
    ]
  };

  async function api(path, options = {}) {
    const isForm = options.body instanceof FormData;

    const headers = {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {})
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(path, { ...options, headers });
    const raw = await response.text();

    let data = null;

    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = raw;
    }

    if (!response.ok) {
      throw new Error(
        data?.detail ||
        data?.message ||
        `Request failed (${response.status})`
      );
    }

    return data;
  }

  function feedback(id, message, error = false) {
    const element = $(id);
    element.textContent = message;
    element.classList.toggle("error", error);
  }

  function currentCollection() {
    return $("#collectionSelect").value;
  }

  function blankRecord(collection) {
    const templates = {
      courses: {
        code: "",
        name: "",
        level: "200 Level",
        semester: "First Semester",
        units: 0,
        status: "C",
        lh: 0,
        ph: 0,
        desc: "",
        outline: [],
        scheme: [],
        topics: [],
        materials: []
      },

      assignments: {
        course: "",
        due_date: "",
        description: ""
      },

      projects: {
        title: "",
        description: "",
        url: ""
      },

      questions: {
        title: "",
        course: "",
        author: "Anonymous",
        body: "",
        status: "published"
      },

      recommendations: {
        title: "",
        description: "",
        category: "Learning resource",
        url: ""
      },

      contributors: {
        name: "",
        role: "Community contributor",
        contribution: "",
        profile_url: ""
      }
    };

    return templates[collection] || {};
  }

  function titleFor(record) {
    return (
      (record.due_date && `${record.course} test, ${record.due_date}`) ||
      record.title ||
      record.name ||
      record.code ||
      record.filename ||
      record.id ||
      "Untitled record"
    );
  }

  function renderRecords() {
    $("#recordList").innerHTML = records.map(record => `
      <button
        class="record-item ${String(record.id) === String(selectedId) ? "selected" : ""}"
        type="button"
        data-id="${escapeHTML(record.id)}"
      >
        <div>
          <b>${escapeHTML(titleFor(record))}</b>
          <small>${escapeHTML(
            record.course ||
            record.category ||
            record.role ||
            record.id ||
            ""
          )}</small>
        </div>
        <span>Edit →</span>
      </button>
    `).join("") ||
      '<p class="muted">No records in this collection yet. Use “New” to add one.</p>';

    [...$("#recordList").querySelectorAll("[data-id]")].forEach(button => {
      button.addEventListener("click", () => {
        selectRecord(button.dataset.id);
      });
    });
  }

  function readEditorRecord() {
    const record = { ...originalRecord };

    for (const input of $("#structuredFields").querySelectorAll("[data-field]")) {
      const key = input.dataset.field;

      if (currentCollection() === "courses" && key === "code") {
        record[key] = input.value.trim().toUpperCase();
      } else if (input.dataset.kind === "lines") {
        record[key] = input.value
          .split(/\r?\n/)
          .map(value => value.trim())
          .filter(Boolean);
      } else if (input.type === "number") {
        record[key] = input.value === "" ? null : Number(input.value);
      } else {
        record[key] = input.value.trim();
      }
    }

    return record;
  }

  function updatePreview() {
    if (!isNew && !selectedId) {
      $("#recordJson").value = "";
      return;
    }

    const record = readEditorRecord();

    if (selectedId) {
      record.id = selectedId;
    }

    $("#recordJson").value = JSON.stringify(record, null, 2);
  }

  function renderStructuredFields(record) {
    const collection = currentCollection();
    const host = $("#structuredFields");

    host.innerHTML = "";

    if (collection === "uploads") {
      const names = [
        "filename",
        "title",
        "description",
        "category",
        "course",
        "content_type",
        "size",
        "url",
        "created_at"
      ];

      host.innerHTML = names
        .filter(key => record[key] !== undefined)
        .map(key => `
          <label class="full">
            ${escapeHTML(
              key.replaceAll("_", " ").replace(/^./, c => c.toUpperCase())
            )}
            <span class="readonly-value">
              ${escapeHTML(record[key])}
            </span>
          </label>
        `).join("") ||
        '<p class="muted">Upload metadata unavailable.</p>';

      return;
    }

    const schema = fields[collection] || [];

    host.innerHTML = schema.map(field => {
      const value = record[field.key];
      const required = field.required ? "required" : "";
      const full = (
        field.full ||
        field.type === "textarea" ||
        field.type === "lines"
      ) ? "full" : "";

      let control;

      if (field.type === "select") {
        control = `
          <select data-field="${escapeHTML(field.key)}" ${required}>
            ${field.options.map(option => `
              <option
                value="${escapeHTML(option)}"
                ${String(value ?? "") === option ? "selected" : ""}
              >${escapeHTML(option)}</option>
            `).join("")}
          </select>
        `;
      } else if (
        field.type === "textarea" ||
        field.type === "lines"
      ) {
        const text = field.type === "lines"
          ? (
              Array.isArray(value)
                ? value.join("\n")
                : String(value ?? "")
            )
          : String(value ?? "");

        control = `
          <textarea
            data-field="${escapeHTML(field.key)}"
            data-kind="${field.type === "lines" ? "lines" : "text"}"
            ${required}
            placeholder="${escapeHTML(field.help || "")}"
          >${escapeHTML(text)}</textarea>
        `;
      } else {
        control = `
          <input
            data-field="${escapeHTML(field.key)}"
            type="${escapeHTML(field.type || "text")}"
            value="${escapeHTML(value ?? "")}"
            ${field.min !== undefined ? `min="${escapeHTML(field.min)}"` : ""}
            ${field.step !== undefined ? `step="${escapeHTML(field.step)}"` : ""}
            ${required}
            placeholder="${escapeHTML(field.placeholder || "")}"
          >
        `;
      }

      return `
        <label class="${full}">
          ${escapeHTML(field.label)}
          ${field.required ? "*" : ""}
          ${control}
          ${field.help ? `<small>${escapeHTML(field.help)}</small>` : ""}
        </label>
      `;
    }).join("");

    host.querySelectorAll("[data-field]").forEach(input => {
      input.addEventListener("input", updatePreview);
    });

    host.querySelectorAll("select[data-field]").forEach(input => {
      input.addEventListener("change", updatePreview);
    });
  }

  function setEditor(record, creating = false) {
    selectedId = record?.id || null;
    isNew = creating;
    originalRecord = record ? { ...record } : {};

    $("#editorTitle").textContent = creating
      ? "Create record"
      : (record ? `Edit: ${titleFor(record)}` : "Record editor");

    $("#saveButton").disabled = !record || currentCollection() === "uploads";
    $("#deleteButton").disabled = !record || creating;

    if (record) renderStructuredFields(record);
    else $("#structuredFields").innerHTML = '<p class="muted">Tap “+ New” or pick an item to edit.</p>';

    if (record && !creating && currentCollection() !== "uploads") {
      updatePreview();
    } else {
      $("#recordJson").value = record
        ? JSON.stringify(record, null, 2)
        : "";
    }

    feedback("#editorFeedback", "");
    renderRecords();
  }

  function selectRecord(id) {
    const record = records.find(
      item => String(item.id) === String(id)
    );

    if (record) {
      setEditor(record, false);
      showEditor();
    }
  }

  async function loadCollection() {
    const collection = currentCollection();

    selectedId = null;
    isNew = false;

    setEditor(null, false);

    $("#recordList").innerHTML =
      '<p class="muted">Loading records…</p>';

    try {
      records = await api(`/api/admin/${collection}`);

      setEditor(null, false);
      renderRecords();
    } catch (error) {
      records = [];
      renderRecords();
      feedback("#editorFeedback", error.message, true);
    }
  }

  async function login(event) {
    event.preventDefault();

    feedback("#loginFeedback", "Signing in…");

    try {
      const result = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          password: $("#password").value
        })
      });

      const payload = await result.json();

      if (!result.ok) {
        throw new Error(payload.detail || "Login failed");
      }

      token = payload.token;
      sessionStorage.setItem(tokenKey, token);

      $("#password").value = "";

      showDashboard();
    } catch (error) {
      feedback("#loginFeedback", error.message, true);
    }
  }

  async function showDashboard() {
    try {
      await api("/api/admin/courses");

      $("#loginPanel").hidden = true;
      $("#dashboard").hidden = false;

      await loadCollection();
    } catch (error) {
      token = "";
      sessionStorage.removeItem(tokenKey);

      $("#loginPanel").hidden = false;
      $("#dashboard").hidden = true;

      feedback("#loginFeedback", error.message, true);
    }
  }

  async function saveRecord() {
    const collection = currentCollection();

    if (collection === "uploads") {
      return;
    }

    const payload = readEditorRecord();

    const requiredMissing = [
      ...$("#structuredFields").querySelectorAll("[required]")
    ].some(input => !input.value.trim());

    if (requiredMissing) {
      feedback(
        "#editorFeedback",
        "Complete all required fields before saving.",
        true
      );
      return;
    }

    delete payload.id;

    const button = $("#saveButton");
    button.disabled = true;

    try {
      let saved;

      if (isNew) {
        saved = await api(`/api/admin/${collection}`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
      } else {
        if (!selectedId) {
          throw new Error("Select a record first.");
        }

        saved = await api(
          `/api/admin/${collection}/${encodeURIComponent(selectedId)}`,
          {
            method: "PUT",
            body: JSON.stringify(payload)
          }
        );
      }

      await loadCollection();
      selectRecord(saved.id);

      feedback("#editorFeedback", "Saved successfully.");
    } catch (error) {
      feedback("#editorFeedback", error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  async function deleteRecord() {
    if (
      !selectedId ||
      !window.confirm("Delete this record? This cannot be undone.")
    ) {
      return;
    }

    try {
      await api(
        `/api/admin/${currentCollection()}/${encodeURIComponent(selectedId)}`,
        { method: "DELETE" }
      );

      selectedId = null;

      setEditor(null, false);
      await loadCollection();

      feedback("#editorFeedback", "Record deleted.");
    } catch (error) {
      feedback("#editorFeedback", error.message, true);
    }
  }

  async function uploadFile(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");

    if (!(file instanceof File) || !file.size) {
      feedback("#uploadFeedback", "Choose a file first.", true);
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      feedback(
        "#uploadFeedback",
        "File is too large. Maximum size is 8 MB.",
        true
      );
      return;
    }

    const button = $("#uploadButton");
    button.disabled = true;
    button.textContent = "Uploading…";

    try {
      await api("/api/admin/uploads/upload", {
        method: "POST",
        body: formData
      });

      form.reset();

      feedback(
        "#uploadFeedback",
        "File uploaded and published on the public site."
      );

      if (currentCollection() === "uploads") {
        await loadCollection();
      }
    } catch (error) {
      feedback("#uploadFeedback", error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = "Upload file";
    }
  }

  $("#loginForm").addEventListener("submit", login);
  $("#collectionSelect").addEventListener("change", loadCollection);

  $("#newRecordButton").addEventListener("click", () => {
    const collection = currentCollection();

    if (collection === "uploads") {
      feedback(
        "#editorFeedback",
        "Upload a file using the form below."
      );
      return;
    }

    setEditor(blankRecord(collection), true);
    showEditor();
  });

  // one-tap shortcuts for phones
  function showEditor() {
    $(".editor-panel").scrollIntoView({ behavior: "smooth" });
  }

  async function quick(collection, extra) {
    $("#collectionSelect").value = collection;
    await loadCollection();
    if (extra) {
      setEditor({ ...blankRecord(collection), ...extra }, true);
      showEditor();
    } else {
      $(".records-panel").scrollIntoView({ behavior: "smooth" });
    }
  }

  $("#addTest").addEventListener("click", () => quick("assignments", {}));
  $("#addAnime").addEventListener("click", () => quick("recommendations", { category: "Anime" }));
  $("#editProjects").addEventListener("click", () => quick("projects"));

  $("#saveButton").addEventListener("click", saveRecord);
  $("#deleteButton").addEventListener("click", deleteRecord);
  $("#uploadForm").addEventListener("submit", uploadFile);

  $("#logoutButton").addEventListener("click", () => {
    token = "";
    sessionStorage.removeItem(tokenKey);

    $("#dashboard").hidden = true;
    $("#loginPanel").hidden = false;
  });

  if (token) {
    showDashboard();
  }
})();
