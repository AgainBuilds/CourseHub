<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#f8f8ff"><title>Campus Correct Admin</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="admin.css">
</head>
<body>
  <header class="topbar"><a class="brand" href="/"><span class="logo">▱</span>Campus Correct <small>Admin</small></a><a href="/">← View website</a></header>
  <main class="admin-wrap">
    <section class="panel login-panel" id="loginPanel">
      <p class="eyebrow">ADMIN ACCESS</p><h1>Sign in to manage Campus Correct</h1>
      <p class="muted">This area is restricted to the site administrator.</p>
      <form id="loginForm"><label>Admin password<input type="password" id="password" autocomplete="current-password" required></label><button class="btn" type="submit">Sign in</button><p id="loginFeedback" class="feedback" role="status"></p></form>
    </section>

    <section id="dashboard" hidden>
      <div class="dashboard-heading"><div><p class="eyebrow">CONTENT MANAGEMENT</p><h1>Admin dashboard</h1><p class="muted">Add, edit or remove public content. Changes are stored by the backend.</p></div><button class="btn secondary" id="logoutButton" type="button">Log out</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
        <button class="btn" type="button" id="addTest">+ Add test</button>
        <button class="btn" type="button" id="addAnime">+ Add anime</button>
        <button class="btn secondary" type="button" id="editProjects">Edit opportunities</button>
      </div>
      <div class="admin-grid">
        <section class="panel records-panel">
          <div class="panel-heading"><div><h2>Content</h2><p class="muted">Choose a collection to manage.</p></div><button class="btn small" id="newRecordButton" type="button">+ New</button></div>
          <label class="field-label">Collection<select id="collectionSelect">
            <option value="courses">Courses</option><option value="assignments">Tests</option><option value="projects">Projects &amp; opportunities</option><option value="questions">Questions</option><option value="recommendations">Recommendations</option><option value="contributors">Contributors</option><option value="uploads">Uploads</option>
          </select></label>
          <div id="recordList" class="record-list"></div>
        </section>
        <section class="panel editor-panel">
          <div class="panel-heading"><div><h2 id="editorTitle">Record editor</h2><p class="muted">Edit the selected item as JSON.</p></div></div>
          <div id="structuredFields" class="editor-fields"><p class="muted">Select a record or create a new one.</p></div>
          <details class="json-preview"><summary>Data preview (JSON)</summary><textarea id="recordJson" spellcheck="false" aria-label="Record JSON preview" readonly></textarea></details>
          <div class="editor-actions"><button class="btn" id="saveButton" type="button" disabled>Save changes</button><button class="btn danger" id="deleteButton" type="button" disabled>Delete</button></div>
          <p id="editorFeedback" class="feedback" role="status"></p>
          <p class="hint">Keep the JSON valid. The record ID is managed by the system when creating or updating an item.</p>
        </section>
      </div>
      <section class="panel upload-panel">
        <div><p class="eyebrow">FILE STORAGE</p><h2>Upload learning material</h2><p class="muted">Upload files up to 8 MB. Files are stored with the backend and appear on the public site.</p></div>
        <form id="uploadForm" class="upload-form">
          <label>Display title<input name="title" maxlength="120" placeholder="e.g. CSI 211 course outline"></label>
          <label>Category<input name="category" maxlength="60" value="Course material" placeholder="Course material"></label>
          <label>Course (optional)<input name="course" maxlength="80" placeholder="e.g. CSI 211"></label>
          <label class="full">Description<input name="description" maxlength="300" placeholder="What is this file for?"></label>
          <label class="full">Choose file<input type="file" name="file" required></label>
          <button class="btn" type="submit" id="uploadButton">Upload file</button><p id="uploadFeedback" class="feedback full" role="status"></p>
        </form>
      </section>
    </section>
  </main>
  <script src="admin.js?v=2" defer></script>
</body>
</html>
