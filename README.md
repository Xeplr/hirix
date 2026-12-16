# intervw

An xeplr application, created by [`@xeplr/cli`](https://www.npmjs.com/package/@xeplr/cli).

```
hirix/
├─ api/        the API and the sign-in service          → api/README.md
├─ ui/         the React app                           → ui/README.md
├─ mobile/     the same app on a phone, drawn natively  → mobile/README.md
├─ BUILDING.md every step of building the app: what is a click, what needs a function
├─ CLAUDE.md   how to change this app — for Claude, and a good read for people
└─ .claude/    Claude Code's ui-builder agent and the guard that asks you before UI is drawn by hand
```

## Start it

Needs **PostgreSQL** and **Redis** running.

```bash
cd api && npm run start-auth     # sign-in           http://localhost:19141
cd api && npm run start-api      # the API           http://localhost:19142
cd ui  && npm run dev            # the app           http://localhost:19140
```

Open http://localhost:19140 and sign in as `admin@hirix.local`.

Flows (`@xeplr/workflow-api`) run **inside the API**, in a database of their
own that the API creates on first start — nothing else to start. Their clock,
`@xeplr/jobs` (schedules, Wait boxes running out, reminders), starts with them,
in a database of its own (`DB_JOBS`), also created on first start.

## Where each address goes

The browser only ever calls **paths** on the app's own address — never a port.
What serves each path is decided in ONE place per environment: Vite's dev proxy
locally (`ui/vite.config.js`, from `ui/.env`), nginx in production.

| path | served by | local (`ui/.env`) | production (nginx) |
|---|---|---|---|
| `/auth/api/…` | the sign-in service | `AUTH_URL` | `127.0.0.1:<AUTH_PORT>` |
| `/api/workflow/…` | flows — `@xeplr/workflow-api`, inside the API | `API_URL` | `127.0.0.1:<HIRIX_PORT>` |
| `/api/…`, `/health`, `/whoami` | the API | `API_URL` | `127.0.0.1:<HIRIX_PORT>` |

### Production

**Deploying is `deploy/`** — the same three scripts as Xeplr Analytics:
`deploy/bundle.sh` builds a zip, its `activate.sh` installs it on the server
beside the earlier releases, switches the services, health-checks and rolls
back if it does not come up. `.github/workflows/deploy.yml` runs both: a push
to `develop` deploys the dev copy, `main` deploys production from the Actions
tab. Each copy is a GitHub environment (`production`, `dev`) holding the same
names with its own values: the secrets `DEPLOY_HOST`, `DEPLOY_USER`,
`DEPLOY_SSH_KEY`, and the variables `DEPLOY_ROOT`, `APP_URL`, `API_PORT`,
`AUTH_PORT`. The ports are written into the server's env file; unset, the file keeps its own, and a first deploy takes
`19142` / `19141`. The whole list, the server's layout and doing
it by hand are in **[`deploy/README.md`](deploy/README.md)**.
`.github/workflows/ci.yml` checks every push: no known vulnerability, the
pages check, the UI build, the API's tests.

**Settings never fail a deploy** (`@xeplr/setup`, `api/setup.schema.js`).
The two services run from the units in `deploy/` (`api.service`,
`auth.service` — `Restart=always`, `NODE_ENV=production`). With no
`api/production.env` yet — or one missing something only a person knows —
the API does not exit: it serves **the setup page** on its own port
(`https://<domain>/setup`, or `http://127.0.0.1:19142/setup`), behind a
one-time code written to `api/SETUP_CODE` (deployed by `deploy.yml`, the
run's summary shows it; it is never in a log). The page asks for the database
server and password, the database names, the data folder, the domain, and
the Super Admin's email and password — chosen there, so you sign in with
them straight after; everything else is generated or worked out — the
encryption key, the sign-in secret, the encrypted logins, the email links.
Saving writes `api/production.env`, the
services restart into it, and the API makes its databases. The sign-in
service waits meanwhile instead of crash-looping. The API's port
(`HIRIX_PORT`) must be in the file (or the unit's environment) for the
page to be reachable: copy `api/production.env.example` as a start.
Deployed by `activate.sh`, the settings live in `<root>/shared/production.env`
(made from that example on the first deploy, with the data, log and upload
folders beside it), the setup code in `<root>/shared/SETUP_CODE`, and both outlive
every release.

Mail (`SMTP_*`) is a feature: missing, the app runs and only the Super Admin
can get in; `GET /setup/status` says what it needs.

**After setup**, the Super Admin changes settings on **App settings** (the
settings menu, top right; `@xeplr/ui-setup`). Generated values are never
changeable there; secrets show only *set*; every live check (the database
login) must pass; every change is recorded in `settings_audit` (names only,
never values); then both services restart into it.

nginx serves the built UI and routes the paths (`deploy/nginx.conf.example`
is the whole site, ready to copy):

```nginx
server {
  server_name app.example.com;
  root /srv/hirix/current/ui;

  location /auth/api/     { proxy_pass http://127.0.0.1:19141; }
  location /api/          { proxy_pass http://127.0.0.1:19142; }
  location = /health      { proxy_pass http://127.0.0.1:19142; }
  location = /whoami      { proxy_pass http://127.0.0.1:19142; }
  location /setup         { proxy_pass http://127.0.0.1:19142; }   # setup page + /setup/status
  location /              { try_files $uri /index.html; }   # the React app's own pages
}
```

Every one of these checks the same sign-in token, so one login covers them all.

## What is in it

- **Sign-in** — login, register, password reset, profile, and the admin screens for users, roles and permissions (`@xeplr/auth`, `@xeplr/ui-account`).
- **Tasks** — a sample built from screens: a list, and a form it opens on a page of its own, saved into an ordinary `tasks` table. The form is filled in over three steps and uses every control there is — text, a dropdown, radio buttons, a tick box, a date, a date and time, several tags at once, and a file.
- **App settings** — in the settings menu, for Super Admin: every setting the install runs with (its env file), changed in place; the app restarts into the change, and every change is recorded (`@xeplr/setup`, `@xeplr/ui-setup`). Before the first setup the API serves a setup page instead — see Production.
- **Connections** — in the settings menu, for admins: the systems this app reads from and writes to — a Google Sheet (upload the Google key file; it says which address to share each sheet with), a Shopify store, a database, another system's API, an S3 bucket. "Add a connection" asks *what* first, then only that type's fields; passwords and keys are stored encrypted and never shown again. A flow step or a job names a saved connection and gets its login only while it runs (`@xeplr/connections`, `@xeplr/ui-connections`).
- **Configure UI** — in the settings menu, for Super Admin: every form (make one, design it, publish it, add it to Home), every flow (screens one after another — each screen's events, and where it goes next) and the side rail itself (rename, reorder, hide).
- **Video interviews** — Interviews, Candidates, Team, My interviews and the recorded sitting (see "Video interviews" below).
- **Flows** — a tile on Home: the journeys people can start, run by `@xeplr/workflow-api` inside the API.
- **A phone app** — `mobile/` (Expo): every form added to the menu, its list, add / edit, its buttons and the journeys, drawn natively from what the server holds — no screen code, nothing to change when a form is added (see `mobile/README.md`).
- **Functions** — `api/functions/`: your code, registered by event and picked by name in a screen's events or a flow step (see "Functions" below).

## Create a new UI

**[`BUILDING.md`](BUILDING.md) is the step-by-step guide** — masters, forms,
the menu, roles and flows by clicking; buttons, worked-out lists, rules and
emails as a function you write in `api/functions/` and then pick from a
dropdown in the designer; and what still needs a page written by hand.

- **Without code** — Configure UI → Forms → New form → design → Publish → Add to menu.
- **With Claude** — open Claude in this folder and give it (change the name and the fields):

  > Create a new UI for farming departments. One record is a farming department with: Name (required), Region (dropdown: North, South, East, West), Area in acres (number, at least 0), Started on (date), Notes (long text). Show Name, Region and Area in the list. Follow "Create a new UI" in CLAUDE.md.

## Video interviews

A company asks a candidate a few questions; the candidate answers on camera in one sitting, and the recording goes to the company's own S3 bucket or Google shared drive. Every form here is a screen (JSON in `api/screens/`); the recording itself is the factory's `recorder` control (`api/screens/interview_session/`).

**Companies.** Each company is a tenant: `mtId1`, sent by the browser as the `x-company-id` header (`AUTH_TENANT_HEADER`). Whoever creates a company (`/select` → add a company) becomes its **CompanyAdmin**. Interviews, candidates, recordings, timelines and files are the company's only — another company's are not found, and files go to `XEPLR_DATA_DIR/hirix/<company>/interviews/`.

**Roles** (`api/migrations-auth/0009_hiring_roles.sql`):

| role | who | gets it how | may |
|---|---|---|---|
| **Super Admin** | runs the install | made at setup | everything, and designs/publishes forms |
| **CompanyAdmin** | runs a company | creating the company | everything a recruiter may, plus **Team**, Connections and the company's people |
| **Recruiter** | hires for a company | added on **Team** by a company admin (an invitation email when they have no account) | Interviews, their questions, Candidates (links, details, timeline, "New link") |
| **Candidate** | is interviewed | signing up (`AUTH_REGISTER_ROLES=Candidate`) | **My interviews**: the interviews sent to their email, in any company — nothing of a company's |

Taking an interview needs no account: the link (`INTERVIEW_LINK_URL/<token>`) works for one sitting until it expires. A candidate who signs up with the same email also sees it under My interviews. Someone who signs up to *hire* starts as a Candidate and adds their company ("Hiring? Add your company"), which makes them its CompanyAdmin.

**Before the video: the candidate's details.** When the interview has **Ask for the candidate's details first** ticked (on unless switched off), the link opens a short form first — name (filled in from the link), contact number, date of birth, address, resume, and education: college, course, year, branch (the `candidate_profile_edit` screen; change its fields in Configure UI → Forms). The email comes from the link. Aggregate % and the college ID card are no longer asked; their columns and earlier answers stay. It is sent once per candidate: a later round's link goes straight to the video. Recruiters see it on the candidate's page under **Details they sent**. Saved by xeplr's own form routes for that link only (`/api/interview-form/<token>`, `api/routes/candidateForm.js`).

**One timer per question.** No time to think first: each question has one clock — the question's own **Seconds for this question**, else the interview's **Seconds per question** (default 50). The camera is large with the question beside it; **Next question →** moves on early, and when the time is up the next question starts by itself.

**The sitting.** Google Chrome or Microsoft Edge on a computer (only they can tell a second screen is attached), camera and microphone on, one screen, full screen. Leaving the tab or full screen, a second screen appearing or the camera stopping is put on the timeline and, as the interview says (`onLeave`), noted or ends the sitting. One video for the whole sitting, sent in pieces as it records (`/api/interview-session/:token`), so a crash keeps what was sent.

**Where recordings go** — per interview, **Store recordings in**: a saved connection (Settings → Connections):

- **S3 bucket** — bucket, region, keys (`@xeplr/actions` `s3-upload`).
- **Google shared drive** — the service account's JSON key and the folder's link. Add the service account's email to the shared drive as a Content manager; My Drive folders are refused (a service account has no storage of its own). **Test** checks the folder. Uploaded with `@xeplr/actions` `drive-upload` (resumable, in pieces).

**Made smaller first.** A browser records 2–3 Mbit/s, about 1 GB an hour. Before a recording is stored it is re-encoded (`@xeplr/actions` `video-compress`, ffmpeg from the `ffmpeg-static` package): H.264 MP4, no taller than 720 lines, at most 700 kbit/s. A person at a desk comes out 10–40× smaller (≈ 50–350 MB an hour) and plays in every browser. It takes a few minutes for a long interview, one recording at a time. If it can't be done, the recording is stored as it was and the timeline says why; it is never lost to making it smaller. `npm ci` downloads the ffmpeg binary (~80 MB, from GitHub), so the server needs to reach github.com when it installs.

The candidate page shows *stored*, or the error and a retry.

## Home: a tile for every place

There is **no side rail**. **Home** shows a tile for every place you may open — Interviews, Candidates, Interview rollouts, Email templates, Team, Connections, … — each with a line on what it is for; the logo in the top bar brings you back. Who sees which tile is the menu's roles; rename and reorder them in Configure UI → Menu. The admin places are in the settings menu (top right) too.

## Interview rollouts: one per opening

**Interview rollouts** (Hiring) sends an interview to candidates: each gets their own link by email. A rollout **stays open** — keep one per opening:

- **Add candidates** (on the rollout's page): tick candidates not in it yet, or type new people's name and email (a new candidate is made; an email already on the Candidates list is that candidate). Only they are sent the invitation, with the rollout's message and extra questions. Nobody gets a second link from the same rollout.
- **Remind**: sends the invitation again, with their **same** link, to everyone in it who has not started and whose link still works; you may add a line. Those whose link expired are named — add them again for a new link.
- **Results** shows everyone in it, first batch and later ones together.

## Email templates

What the emails say is designed in the **email designer**, not in code: **Email templates** (a tile on Home) lists the emails this app sends — today the **Interview invitation** an Interview rollout sends each candidate — and a row opens the designer on it. The values it can use are offered as you type `{{`: the candidate's name, your company's name, their own link, the day it stops working, and the rollout's message.

- **Which email an interview sends:** the interview's **Invitation email** (a dropdown of your company's emails; empty = **Interview invitation**). Every rollout of that interview sends it.
- **More emails:** on the Email templates list, a row's **⋯ → Make a copy…** makes a new email of your company from that one, under the name you give; open it to change what it says, then pick it on an interview. **⋯ → Remove** takes away one of your own (your own wording of a default brings the default back; an email an interview still sends is kept until another is picked there). A rollout whose interview's email is gone is refused before anyone is sent anything.
- **Every company starts from the same invitation** (`api/migrations-email/`). The first time a company saves it, it gets **its own copy**; every other company keeps the default. Nobody changes the default from the app — it ships with the app.
- **Who may edit:** CompanyAdmin and Recruiter (and Super Admin, inside a company). A Candidate never sees it.
- **Where it is kept:** `@xeplr/email`'s template store, a database of its own (`EMAIL_DB_NAME`, `hirix_email`), created and migrated when the API starts.
- **Sent** through the install's mail server (App settings → Email), as before.

## Flows

Your forms, one after another. Design one in **Configure UI → Flows**: pick the screens, and for each one say what runs around its records (its **events**) and where the journey goes once it is saved — a screen, a **function that decides**, or the end. Publish it, and people start it from **Flows** in the side rail (or at `/journey/<key>`). The run id joins the address once it starts, so a journey can be reloaded, left, or handed to someone else and opened on the step it is on.

Flows are run by **`@xeplr/workflow-api`**, **inside this API** — `bin/www` starts it after the screens. Nothing else to start:

| | |
|---|---|
| **Database** | its own, `DB_WORKFLOW` (`hirix_workflow`), beside this app's — a sub-product embedded in an app keeps its tables apart. Created and migrated the first time the API starts. Each screen still saves into its own table in `DB_API`. |
| **Tenancy** | this app's — flows and runs belong to the company chosen after signing in, checked by the same membership gate as everything else. Workflow never creates companies or workspaces of its own. |
| **Permissions** | each route checks the caller's (`List flows`, `Start flow run`, `Publish flow`…), granted by `@xeplr/workflow-api`'s `migrations-auth`, which `XEPLR_AUTH_MIGRATIONS` loads. |
| **Its clock** | `@xeplr/jobs`, started with it, in a database of its own, `DB_JOBS` (`hirix_jobs`), created and migrated on first start. Workflow runs no timer: a flow on a schedule is a job, and everything that falls due with time — a Wait box running out, a reminder or an escalation, a run whose process died — is one system job, every minute. There are no jobs screens in this app; the jobs only run. |

## Functions — your code, picked by name

Code around a form's records — a check on save, an email after, a list narrowed to the user's own — is a **function** in `api/functions/`, registered with `@xeplr/actions` under the **event** it is for. A screen names it in its `events`; a flow step names a `decide` function to choose where to go next. The designer shows each event only the functions written for it, with what they are handed and return; the code stays in `api/functions/` and runs on the server.

| event | runs | return |
|---|---|---|
| `beforeLoad` | before records are read | nothing, or a narrower `ctx.query` |
| `beforeSave` | before a record is written | the values to save; `ctx.reject(message, { field })` refuses |
| `afterSave` | once it is saved | (ignored) |
| `beforeDelete` | before a delete | nothing; `ctx.reject` refuses |
| `onError` | when load / save / delete failed | (ignored) |
| `decide` | a flow step is done | the next step's key |

A screen's **controls** name functions too, each picked from a dropdown in the designer:

| event | named by | return |
|---|---|---|
| `button` | a button's **Runs** (Actions → Buttons) | `{ message }` |
| `buttonOptions` | a checklist in a button's popup | the entries to tick |
| `listRows` | a list's **Rows from** | `{ rows, counts, kpis }` |
| `rowDetails` | a list column's **Hover box from** | the hover box's lines |
| `recordDetails` | a Details control's **Details from** | `{ sections }` |
| `feedEntries` | a Comments & history control's **Entries from** | the comments and events |
| `suggest` | an Autocomplete field's **Suggestions from** | the suggestions |

Every step of building the app — which are clicks, which need a function, and a recipe for each — is in **`BUILDING.md`**.

`api/functions/index.js` registers two to start from: `tidyTaskTitle` (Tasks' `beforeSave`) and `byPriority` (a `decide`). A screen that names a function nobody registered is refused when it is published, by name.

## Rules this app follows

| Rule | Why |
|---|---|
| Records live in **real tables**, one column per field — never JSON. | Reports stay plain SQL. |
| A **key** and a **label**, everywhere: code uses keys (form keys, menu keys); people read labels, renamed in Configure UI. | Renaming what people see never breaks code. |
| **`REDIS_PREFIX`** in `api/development.env` is required and unique to this app. | Apps sharing a Redis would otherwise serve each other's sessions and permissions. |
| Designing and publishing forms is **Super Admin only**. | Publishing changes database tables. |
| **App settings** is **Super Admin only** (a `system`-scope API); generated values (`ENCRYPTION_KEY`, `AUTH_JWT_SECRET`) are never changeable, secrets never shown, every change audited by name. | It changes the whole install, for every company on it. A new key would make every stored login unreadable. |
| A missing setting **never stops the deploy**: core missing → the setup page; a feature's (mail) → that feature off. | Nobody hand-writes the env file; nothing crash-loops. |
| Rules that must hold go in **server functions** (`api/functions/`), named in a screen's events; the browser only shapes what people see and send. | The browser is not a security boundary. |
| Every data address is under **`/api`**. | A page and a data path must never collide. |
| A screen is a **document**; a button is a **registered function and its parameters**; a page written by hand is **web only**, listed in `ui/pages.json` with the reason. | What is a document can be drawn anywhere — a phone app too. The pre-commit hook and Configure UI → Menu say which pages are not. |
| Claude builds UI only from screens: UI work goes to the **`ui-builder` agent**, and the **guard** (`.claude/settings.json`) asks you before Claude writes a page by hand, raw controls, a stylesheet or a web-only page. The pre-commit refuses a route nobody listed in `ui/pages.json`. | A rule written down is forgotten in a long task; a check on every write is not. |
| Every file the app keeps is under **`XEPLR_DATA_DIR`**, a folder per company. | One place to back up, and no company reads another's files. |

The full list, and where each piece lives, is in `CLAUDE.md`.
