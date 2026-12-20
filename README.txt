CAMPUS CORRECT — COMPLETE APP
=============================

This package combines the supplied Course Hub frontend files with a FastAPI
backend, a password-protected admin dashboard, API integration, upload handling,
and GitHub-backed data persistence.

FILES (all application files are in the project root)
----------------------------------------------------
index.html       Public website; keeps the supplied visual design.
styles.css       Original styles plus responsive/layout/accessibility fixes.
app.js           Public frontend, connected to the backend API.
main.py          FastAPI application and public/admin API routes.
storage.py       GitHub branch storage with a local development fallback.
admin.html       Admin login and dashboard.
admin.css        Admin dashboard styles.
admin.js         Admin CRUD and file-upload interactions.
requirements.txt Python dependencies.
render.yaml      Render Blueprint configuration.

WHAT IS CONNECTED
-----------------
- Courses: public list and course detail tabs; admin create, edit and delete.
- Assignments: public list; admin create, edit and delete.
- Projects: public list; admin create, edit and delete.
- Questions: public submission and shared community list; admin moderation/editing/deletion.
- Recommendations: public section; admin create, edit and delete.
- Contributors: public section; admin create, edit and delete.
- Uploads: admin file upload (maximum 8 MB), public download, admin deletion.
- Admin login: password-protected, signed session token (12-hour expiry).
- Course editor has dedicated fields for code, name, level, semester, description,
  outline, scheme, topics and materials (one list entry per line).
- Question visibility can be set to published, pending or hidden in the admin.
  Pending/hidden questions do not appear in the public community list.
- Health endpoint: /health. API docs: /docs.

RUN LOCALLY
-----------
1. Install Python 3.10 or newer.
2. In this folder, run:
       pip install -r requirements.txt
3. Set an admin password before starting the server:
       ADMIN_PASSWORD=choose-a-long-password
   On Windows PowerShell:
       $env:ADMIN_PASSWORD="choose-a-long-password"
4. Start the server:
       uvicorn main:app --reload
5. Open http://127.0.0.1:8000
6. Admin dashboard: http://127.0.0.1:8000/admin

Without GitHub variables, the app uses root-level local JSON data files for
local development. This local fallback is not persistent across normal Render
redeploys, so configure GitHub storage before using the live service.

DEPLOY TO RENDER
----------------
1. Push the contents of this ZIP's extracted folder to the root of your GitHub
   application repository (do not put the app inside another folder).
2. In Render, create a new Blueprint and select that repository. Render reads
   render.yaml and creates the web service.
3. Set the following environment variables on the Render service:

       GITHUB_REPO=OWNER/REPOSITORY
       GITHUB_TOKEN=YOUR_GITHUB_TOKEN
       GITHUB_DATA_BRANCH=campus-correct-data
       ADMIN_PASSWORD=YOUR_LONG_RANDOM_ADMIN_PASSWORD

   render.yaml sets GITHUB_DATA_BRANCH and generates an ADMIN_PASSWORD value
   automatically. Set GITHUB_REPO and GITHUB_TOKEN yourself. If you keep the
   generated ADMIN_PASSWORD, copy its value from Render's environment page and
   use it for the admin login.

4. For GITHUB_TOKEN, use a fine-grained GitHub Personal Access Token scoped to
   the repository above, with repository Contents permission set to Read and
   write. The app creates the campus-correct-data branch if it does not exist.
5. Redeploy after setting the variables. Check https://YOUR-SERVICE.onrender.com/health.
6. Open https://YOUR-SERVICE.onrender.com/admin and sign in.

GITHUB DATA STORAGE
-------------------
The app stores JSON collections under data/ on a dedicated data branch and
uploaded files under uploads/ on that branch. These data files are not kept in
the application branch. The branch is created automatically from the repo's
default branch. Keep the GitHub token private; never put it in app.js or HTML.

NOTES / LIMITATIONS
-------------------
- This bundle is prepared for deployment but has NOT been deployed to your
  Render account. You must connect the GitHub repository and set the secrets.
- I could not verify the remote GitHub repository from this session, so the
  GITHUB_REPO environment variable is intentionally not hardcoded.
- The seed courses, assignments and projects are the sample content from the
  supplied frontend. Replace them with verified school content in the admin.
- Course materials in the supplied sample data are labels, not actual files.
  Upload real materials in the admin dashboard to create working downloads.
- The frontend uses a fallback preview if the API cannot be reached. It shows
  a connection status rather than silently claiming backend data is loaded.
- Uploaded files are limited to 8 MB and stored through GitHub Contents API.
- The backend does not create student accounts; students can browse and submit
  questions without registration.
