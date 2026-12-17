# PlanForge — SaaS Project Management Platform

Project 05 of a 10-website full-stack portfolio. A complete SaaS project management
platform — projects, Kanban boards, task assignment, priorities and deadlines, team
roles, activity logs, in-app notifications and an admin dashboard — running entirely
on **free** services (Cloudflare Pages + Workers + D1 free tiers). No paid APIs,
no credit card, no paid templates.

> Status: **live on free Cloudflare tiers.**
> - Website: https://planforge-pm.pages.dev
> - API: https://planforge-api.aq043518.workers.dev/api/health
> - Repository: intended `ameerqasim615/planforge-saas-project-management` — creation via
>   the GitHub App returned 403 (app needs "All repositories" access); push pending that fix.

## Demo accounts (seed data, local/demo only)

| Role        | Email                  | Password   |
|-------------|------------------------|------------|
| Admin       | admin@planforge.demo   | Admin@123  |
| Team lead   | demo@planforge.demo    | Demo@123   |
| Designer    | sara@planforge.demo    | Sara@123   |
| Developer   | bilal@planforge.demo   | Bilal@123  |
| PM          | ayesha@planforge.demo  | Ayesha@123 |
| Developer   | omar@planforge.demo    | Omar@123   |
| QA          | zain@planforge.demo    | Zain@123   |

Change these before any real deployment. The login page has one-click demo fill buttons.

## Architecture

```
Browser (React SPA, Cloudflare Pages)
        │  fetch /api/*  (Bearer JWT)
        ▼
Cloudflare Worker (Hono, TypeScript REST API)
        │  parameterized SQL only
        ▼
Cloudflare D1 (SQLite) — users, projects, project_members, tasks,
                         task_comments, notifications, activity_log
```

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Lucide icons, React Router.
  Indigo/violet SaaS identity, sidebar app shell, drag-and-drop Kanban.
- **Backend:** Cloudflare Workers + Hono. REST endpoints under `/api/*`.
- **Database:** Cloudflare D1 (SQLite) with versioned migrations and seed data.
  Everything is database-backed — the browser holds only the auth token.
- **Auth:** PBKDF2-SHA256 password hashing (100k iterations, per-user salt, WebCrypto),
  HMAC-SHA256 signed JWTs, global RBAC (`admin` / `user`) plus per-project roles
  (`owner` / `admin` / `member` / `viewer`) enforced server-side on every endpoint,
  input validation, rate limiting on auth endpoints, security headers.

## Folder structure

```
project-05-saas-project-management/
├── frontend/                  # React + TypeScript + Vite + Tailwind
│   ├── src/
│   │   ├── components/        # Sidebar shell, public nav/footer, UI kit, forms
│   │   ├── context/           # Auth + toast provider
│   │   ├── lib/               # API client, types, formatting
│   │   └── pages/             # Landing, Login/Register, Dashboard, Projects,
│   │                          # ProjectDetail (board/list/team/activity),
│   │                          # Tasks, Notifications, Settings, Admin
│   ├── index.html             # SEO + Open Graph meta
│   └── vite.config.ts         # /api proxy to local Worker
├── worker/                    # Cloudflare Worker API (Hono)
│   ├── src/index.ts           # All REST endpoints, auth, RBAC
│   └── wrangler.toml          # Worker + D1 binding config
├── migrations/0001_init.sql   # Database schema (7 tables, FKs, indexes)
├── db/seed.sql                # 7 demo users, 5 projects, 26 tasks, activity, notifications
├── tests/                     # Automated API tests + screenshot script
├── evidence/                  # Verification screenshots (desktop + mobile)
├── .env.example / worker/.dev.vars.example
└── package.json               # Convenience scripts
```

## Run locally (no Cloudflare account needed)

Requires Node.js 18+.

```bash
# 1. Install dependencies
cd worker && npm install
cd ../frontend && npm install
cd ..

# 2. Create the local D1 database and seed demo data
cp worker/.dev.vars.example worker/.dev.vars
npm run db:migrate:local
npm run db:seed:local

# 3. Start the API (terminal 1) — http://127.0.0.1:8787
npm run dev:api

# 4. Start the frontend (terminal 2) — http://127.0.0.1:5173
npm run dev:web

# 5. (Optional) Run the automated API test suite against the local Worker
npm run test:api
```

Open http://127.0.0.1:5173 and log in with a demo account above.
Local D1 data lives in `worker/.wrangler/state/` (git-ignored).

## Features

**Public**
- SaaS landing page: hero with live workspace stats from the database, feature grid,
  workflow, pricing tiers, FAQ, SEO/Open Graph meta

**Registered users**
- Register / login / logout, profile + password change in Settings
- Dashboard: project/task/overdue/notification stats, recent projects with live
  progress, "due soon for you", task pipeline, recent activity
- Projects CRUD with status (planning/active/on hold/completed/archived), colour,
  start/due dates; search, status filter, sorting (updated/newest/name/due/progress),
  pagination — all in the URL
- Kanban board (To Do / In Progress / Review / Done) with **drag-and-drop** plus
  move buttons for touch/keyboard; every move persists to D1 and recomputes progress
- List view with inline status changes; task search + priority/assignee filters
- Tasks CRUD: assign to team members, priorities (low→urgent), deadlines with
  overdue flags, descriptions, comments
- Project progress % calculated live from completed tasks
- Team management: add members by email (with registered-user search suggestions),
  roles owner/admin/member/viewer, role changes, remove/leave — viewers are
  read-only, enforced by the API
- Activity log per project and across your workspace
- In-app notifications (DB-backed): assignments, status changes, comments, team
  invites; unread badge, mark read / read-all, search, delete
- My Tasks page across all projects with scope/status/priority/project/overdue
  filters and sorting
- Toasts, confirmation dialogs for every delete, responsive sidebar shell

**Admin**
- Overview statistics from the real database (users, projects, tasks, overdue,
  notifications, comments), projects/tasks by status, workspace activity
- User management: search, role filter, role changes, activate/deactivate, delete
  (with self-protection and confirmations)
- All projects: search, status filter, progress, owner, delete with confirmation
- Searchable, paginated tables

## API summary

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/health` · `/api/meta` | Public |
| POST | `/api/auth/register` · `/api/auth/login` · `/api/auth/logout` | Public / user |
| GET/PATCH | `/api/auth/me`, POST `/api/auth/change-password` | User |
| GET | `/api/dashboard` | User |
| GET | `/api/users/search?q=` (invite suggestions) | User |
| GET/POST | `/api/projects` (search/filter/sort/pagination) | User (own/member; admin: all) |
| GET/PUT/DELETE | `/api/projects/:id` | Member / owner+admin / owner |
| GET/POST | `/api/projects/:id/members` (add by email + role) | Member / owner+admin |
| PATCH/DELETE | `/api/projects/:id/members/:userId` | Owner+admin (or self-leave) |
| GET/POST | `/api/projects/:id/tasks` (search/filter/sort/pagination) | Member / non-viewer |
| GET | `/api/tasks` (scope/status/priority/project/overdue filters) | User |
| GET/PUT/DELETE | `/api/tasks/:id`, PATCH `/api/tasks/:id/status` | Member / non-viewer |
| POST | `/api/tasks/:id/comments` | Member |
| GET | `/api/activity` (optional `project_id`) | User |
| GET | `/api/notifications`, PATCH `/api/notifications/:id/read`, POST `/api/notifications/read-all`, DELETE `/api/notifications/:id` | User |
| GET | `/api/admin/stats` · `/api/admin/users` · `/api/admin/projects` | Admin |
| PATCH/DELETE | `/api/admin/users/:id`, DELETE `/api/admin/projects/:id` | Admin |

## Deploy free on Cloudflare (Pages + Workers + D1)

All steps use the free tier; no credit card is required for Pages/Workers/D1 free plans.

1. Create a free account at https://dash.cloudflare.com and install Wrangler:
   `npm i -g wrangler`, then `wrangler login`.
2. Create the database: `cd worker && npx wrangler d1 create planforge-db`.
   Copy the printed `database_id` into `worker/wrangler.toml`.
3. Apply schema + seed to the remote DB:
   `npx wrangler d1 migrations apply planforge-db --remote`
   `npx wrangler d1 execute planforge-db --remote --file=../db/seed.sql`
4. Set a strong JWT secret: `npx wrangler secret put JWT_SECRET`
   (local dev uses `worker/.dev.vars`, which is git-ignored).
5. Deploy the API: `npx wrangler deploy` → note the
   `https://planforge-api.<you>.workers.dev` URL.
6. Build the frontend pointing at the API:
   `cd ../frontend && VITE_API_URL=https://planforge-api.<you>.workers.dev npm run build`
7. Deploy to Pages: `npx wrangler pages deploy dist --project-name planforge-pm`
   (SPA deep links are handled by `frontend/public/_redirects`).
8. Change the demo account passwords immediately after first login.

## Verification performed

- TypeScript typecheck (frontend + worker) and production build: pass.
- Local D1 migrations + seed applied via Wrangler: pass (7 users, 5 projects,
  26 tasks, 6 notifications).
- **61 automated API checks** against the local Worker (`tests/api.test.mjs`):
  health/meta, protected-route 401s, register validation/duplicate, wrong-password
  401, demo + admin login, non-admin 403s, dashboard, project list/search/filter,
  seeded progress calculation (2/8 = 25%), project CRUD + validation, non-member
  404, team add by email / duplicate 409 / unknown email 404, user search, task
  create + assign, assignee-must-be-member, progress 0% → 50% after moving a task
  to Done, status-move persistence, task update, comments, task filters, viewer
  read-only 403s, notifications list/read/read-all with unread counts, activity
  log, task/project delete, admin stats/users/projects. **All 61 passed.**
- Browser screenshots (desktop 1440px, mobile 390px): landing, dashboard, Kanban
  board, projects, admin — no horizontal overflow; demo and admin login flows land
  on `/dashboard` and `/admin` respectively.
- Live deployment verified: site and deep links return HTTP 200, API health OK,
  demo admin and demo user login succeed against the live API.

## Known limitations (honest list)

- Team invites require the teammate to already have an account (no email sending —
  no free transactional email wired); they are notified in-app.
- Pricing on the landing page is illustrative; no payments are taken.
- JWTs are stateless (7-day expiry); logout clears the client token but does not
  revoke server-side.
- Rate limiting is per-isolate in-memory — adequate for a demo, not a distributed limiter.
- Kanban ordering within a column is by creation/position; drag-and-drop moves tasks
  between columns (status), not fine-grained reordering within a column.
