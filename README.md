# CampusCore — Aster Institute of Technology

A modular college ERP / campus portal for the (fictional) **Aster Institute of
Technology, CSE department**: identity & access, academics, learning
materials, assignments, attendance, results & marksheets, library, hostel,
placements and fee invoices — plus two local-AI helpers (a course-material
assistant for students and a portal guide) and a public marketing site.

> **Status:** working monorepo — React/Vite frontend (`apps/web`) + Express
> API (`apps/api`) + PostgreSQL via Prisma. No public self-registration:
> every account is issued by an administrator with a temporary password that
> must be changed at first sign-in. Online payment capture is **not**
> implemented (fee invoices are tracked only). See
> [Limitations](#known-limitations) and [docs/ROADMAP.md](docs/ROADMAP.md).

```mermaid
flowchart LR
  Browser["Browser<br/>React 19 + Vite 6<br/>public site + /portal"] -->|"fetch + credentials: include<br/>API_BASE (VITE_API_URL)|" API
  API["Express 4 API (apps/api)<br/>cookie sessions · RBAC middleware<br/>Zod validation · audit log"] --> PG[("PostgreSQL 16<br/>Prisma 6 · 21 migrations")]
  API -->|"PDF text extraction (pdfjs-dist)"| PDF["LearningMaterial.content (Bytes)"]
  API -->|"http://127.0.0.1:11434/api/chat<br/>Ollama, qwen2.5:3b default"| LLM["Local LLM"]
```

---

## Table of contents

- [Tech stack](#tech-stack)
- [Features by module](#features-by-module)
- [Roles & authorization](#roles--authorization)
- [Data model](#data-model)
- [Security design](#security-design)
- [AI features (local-first)](#ai-features-local-first)
- [Repository structure](#repository-structure)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [API reference](#api-reference)
- [Testing](#testing)
- [Deployment notes](#deployment-notes)
- [Known limitations](#known-limitations)
- [Further documentation](#further-documentation)

## Tech stack

| Layer        | Technology |
|--------------|------------|
| Frontend     | React 19, TypeScript 5.7, Vite 6 (`apps/web`) |
| Backend      | Node ≥ 20, Express 4.21, TypeScript (ESM, `tsx` in dev) (`apps/api`) |
| Database     | PostgreSQL 16, Prisma 6.3 ORM, 21 migrations in `apps/api/prisma/migrations` |
| Auth         | Argon2id password hashing (`argon2`), opaque random session tokens (SHA-256 hashed at rest), HTTP-only cookies |
| Validation   | Zod schemas on every mutating endpoint |
| PDFs         | `pdfjs-dist` text extraction (assistant), `pdfkit` marksheet PDF generation |
| AI (local)   | Ollama HTTP API (`qwen2.5:3b` by default) — see [AI features](#ai-features-local-first) |
| Dev tooling  | Docker Compose (PostgreSQL only), concurrently, Vitest + Supertest |

## Features by module

| Module | Route mount | What it does |
|--------|-------------|--------------|
| Auth & accounts | `/api/auth`, `/api/accounts` | Login/logout, `GET /api/auth/me`, credential changes, admin account issuance, audit records |
| Academics | `/api/academics` | CSE BTech program (8 semesters, divisions A/B), subjects & units, student enrollments, teacher allocations |
| Learning materials | `/api/materials` | Teacher PDF uploads (≤ 10 MB, `application/pdf`), student download — scoped by enrollment/allocation |
| Assignments | `/api/assignments` | Teacher-created assignments with PDF attachments, student submissions with attachments, grading |
| Attendance | `/api/attendance` | Teacher-marked sessions (duplicate-safe), student attendance views, correction requests reviewed by HOD |
| Results & marksheets | `/api/results` | Assessments (draft → submit → publish), marks entry, configurable grade schemes/bands, SGPA/CGPA computation, HOD-issued marksheets with PDF download |
| Library | `/api/library` | Book catalogue, copies, loans, reservations, overdue/fine policy |
| Hostel | `/api/hostel` | Rooms, student applications & allocations, fee policy, room-change/other requests with staff review |
| Placements | `/api/placements` | Opportunities with eligibility criteria (CGPA, semester, graduation year, max backlogs), student resume upload (PDF), applications with staff shortlist/select/reject workflow |
| Fees | `/api/fees` | Fee invoices (create/cancel/list) — **tracking only, no payment gateway capture** |
| Academic assistant | `/api/assistant/ask` | Student-only RAG over accessible course PDFs with page-cited sources |
| Portal guide | `/api/guide` | “Ask CampusCore” chat that explains dashboard navigation and deep-links to sections |
| Dashboard | `/api/dashboard` | Role-specific landing content; account count for Super Admin/Management |

Frontend entry points: `/` serves the public Aster site (`PublicSite.tsx`);
`/portal` serves the authenticated app (`main.tsx` → `Dashboard` with one
panel component per module: `Academics`, `ClassManagement`, `Attendance`,
`Materials`, `GradeSchemes`, `Marksheets`, `Results`, `Assignments`,
`Library`, `Hostel`, `Placements`, `Fees`, `Accounts`, plus the floating
`Guide` chat).

## Roles & authorization

Five roles (`Role` enum): `SUPER_ADMIN`, `MANAGEMENT`, `HOD`, `TEACHER`,
`STUDENT`. Authorization is enforced **in backend middleware** — the role
picked in a UI form never grants access by itself (`allow(...roles)` in
`apps/api/src/auth.ts`, plus enrollment/allocation ownership checks inside
each module).

Account provisioning rules (`apps/api/src/app.ts`):

| Creator | Can issue |
|---------|-----------|
| `SUPER_ADMIN` | `MANAGEMENT`, `HOD`, `TEACHER`, `STUDENT` |
| `MANAGEMENT` | `TEACHER`, `STUDENT` |
| everyone else | — |

## Data model

`apps/api/prisma/schema.prisma` — 36 models. Highlights:

- **Identity:** `User` (stable `institutionalId` separate from mutable
  `username`, optional unique `email`, Argon2id `passwordHash`,
  `mustChangePassword`), `Session` (SHA-256 `tokenHash`, expiry), `AuditLog`.
- **Academics:** `AcademicProgram` (`BTECH-CSE`, 8 semesters), `Division`,
  `Subject`, `SubjectUnit`, `Enrollment`, `TeacherAllocation`.
- **LMS:** `LearningMaterial` (PDF stored as `Bytes` with metadata),
  `Assignment`, `AssignmentSubmission`, `AssignmentAttachment`.
- **Attendance:** `AttendanceSession`, `AttendanceRecord`,
  `AttendanceCorrection` (`CorrectionStatus` workflow).
- **Assessment:** `Assessment` (`AssessmentState` draft/review/published),
  `AssessmentRequirement`, `Mark`, `GradeScheme` + `GradeBand`, `Marksheet`
  (computed SGPA/credits, PDF generated on download).
- **Services:** `LibraryBook/Copy/Loan/Reservation/Policy`,
  `HostelRoom/Application/Allocation/FeePolicy/Request`,
  `PlacementOpportunity/Application/Resume`, `FeeInvoice`.

## Security design

Decisions are recorded in [docs/DECISIONS.md](docs/DECISIONS.md); the
essentials:

- **Passwords:** Argon2id (`m=19456 KiB, t=2, p=1`), minimum 12 characters.
  Passwords are never returned by the API or logged. Accounts created with a
  temporary password start with `mustChangePassword = true`.
- **Sessions:** 32 random bytes (base64url) per login; only the SHA-256 hash
  is stored in PostgreSQL. Session lifetime is 7 days. Cookie is
  `HttpOnly`, `Path=/`, name from `SESSION_COOKIE_NAME`.
- **Password-change gate:** while `mustChangePassword` is set, `requireAuth`
  rejects every route except credential change / logout / `GET /auth/me`
  with `403 { code: "PASSWORD_CHANGE_REQUIRED" }`.
- **CSRF:** a `sameOrigin` middleware rejects any request whose `Origin`
  header is present and != `WEB_ORIGIN` (the frontend must be served from
  exactly that origin — see [Deployment](#deployment-notes)).
- **Cookies in production:** with `COOKIE_SECURE=true` the cookie becomes
  `Secure; SameSite=None` (cross-site deployment), otherwise
  `SameSite=Lax` (`apps/api/src/lib.ts`).
- **Auditing:** logins, logouts, credential changes and account creation are
  written to `AuditLog` with actor/target IDs.
- **Input validation:** Zod (`safeParse`) on auth, accounts, guide and
  assistant payloads; JSON body limit 100 KB (PDFs are uploaded as raw
  `application/pdf` bodies, not JSON).

> Not yet implemented (do not expose publicly without adding them): rate
> limiting on login, email delivery/password recovery, malware scanning of
> uploaded PDFs. Treat uploads as trusted-institution content only.

## AI features (local-first)

Both AI endpoints call a **local** Ollama server
(`http://127.0.0.1:11434/api/chat`, model from `OLLAMA_MODEL`, default
`qwen2.5:3b`). Without Ollama running, the guide degrades to its built-in
answer snippets and the assistant returns `503`.

### Academic assistant — `POST /api/assistant/ask` (STUDENT only)

1. Loads only materials the student can access (their enrollments'
   division + academic year). Default: up to 20 most recent PDFs, first 40
   pages each. With `materialId` (the UI's “Teacher PDF” picker): just that
   PDF, all pages.
2. Extracts embedded text with `pdfjs-dist`, chunks ≈1400 chars, ranks by
   keyword overlap (`rankPassages`, top 5). Summary/overview questions
   against a selected PDF instead sample excerpts evenly across the document.
3. Prompts the model to answer **only** from excerpts (60 s timeout) and
   returns `{ answer, sources: [{ number, materialId, title, page }] }`;
   the UI links each source to the PDF download. Scanned/image-only PDFs
   have no embedded text and yield a “no readable text — OCR needed” answer.

### Portal guide — `POST /api/guide` (any authenticated role)

- Client sends the question, up to 4 history turns, and the names of the
  dashboard sections currently rendered (`available`).
- Server ranks 16 built-in help topics (accounts, classes, subjects/units,
  resources, assignments, attendance, marksheets, results, library, hostel,
  placements, fees, sign-out…), merges follow-up context from history, and
  asks the model (temperature 0, ≤320 output tokens, 90 s timeout) to answer
  in short beginner steps using only that context — including exact section
  names so the UI can render “Open … →” deep-links that focus/scroll to the
  heading. `Issued accounts` guidance is only ever offered to
  `SUPER_ADMIN`/`MANAGEMENT`.
- On model failure it falls back to the top-ranked topic's static steps.

## Repository structure

```
apps/
  api/                  Express + Prisma backend
    prisma/             schema.prisma · seed.ts · migrations/ (21)
    src/
      app.ts            app factory: CORS, middleware, route mounts, auth + accounts + dashboard
      server.ts         listens on PORT (default 4000)
      lib.ts            Prisma client, password hashing, session tokens, cookie options
      auth.ts           requireAuth / allow (RBAC) / sameOrigin (CSRF)
      academics.ts      divisions, people, enrollments, allocations, subjects, units
      materials.ts      PDF upload/download
      assignments.ts    assignments, submissions, attachments, grading
      attendance.ts     sessions, reports, corrections
      results.ts        assessments, marks, grade schemes, marksheets
      grading.ts        SGPA/CGPA computation
      library.ts  hostel.ts  placements.ts  fees.ts
      assistant.ts      /api/assistant/ask (PDF RAG + Ollama)
      guide.ts          /api/guide (portal help + Ollama)
      *.test.ts         Vitest suites (unit + DB-backed integration)
  web/                  React + Vite frontend
    src/
      main.tsx          entry: API client, Login, ForcePassword, Dashboard, Accounts
      apiBase.ts        API_BASE resolution (see Configuration)
      PublicSite.tsx    public site at /
      Guide.tsx         floating Ask CampusCore chat (hosts AcademicAssistant for students)
      ChatBoundary.tsx  error boundary for the chat surfaces
      Academics.tsx ClassManagement.tsx Attendance.tsx Materials.tsx
      GradeSchemes.tsx Marksheets.tsx Results.tsx Assignments.tsx
      Library.tsx Hostel.tsx Placements.tsx Fees.tsx AcademicAssistant.tsx
docs/                   DECISIONS.md · ROADMAP.md
docker-compose.yml      PostgreSQL 16 for local development
package.json            root scripts (dev/build/test/db:*)
```

## Quick start

Prerequisites: **Node 20+** and **Docker Desktop** (or any PostgreSQL 16+).

```bash
# 1. Database
docker compose up -d                      # postgres on localhost:5432

# 2. Environment (development defaults are fine locally)
cp apps/api/.env.example apps/api/.env    # adjust DATABASE_URL if needed

# 3. Install + database setup
npm install
npm --prefix apps/api install
npm --prefix apps/web install
npm run db:generate                       # prisma generate
npm run db:migrate                        # prisma migrate dev
npm run db:seed                           # program, divisions A/B × semesters 1-8, 5 accounts

# 4. Run (API on :4000, web on :5173)
npm run dev
```

Open `http://localhost:5173` (public site) or `http://localhost:5173/portal`
(the app). Optional for AI features: install [Ollama](https://ollama.com),
run `ollama pull qwen2.5:3b`, and keep it running on `:11434`.

Seeded development accounts (all with temporary password `ChangeMe!2026`;
every first sign-in forces a password change):

| Institutional ID | Username               | Role          |
|------------------|------------------------|---------------|
| ADM2026001       | admin@aster.local      | SUPER_ADMIN   |
| MGT2026001       | management@aster.local | MANAGEMENT    |
| HOD2026001       | hod@aster.local        | HOD           |
| FAC2026001       | teacher@aster.local    | TEACHER       |
| STU2026001       | student@aster.local    | STUDENT       |

## Configuration

`apps/api/.env` (see `.env.example`):

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | `postgresql://campuscore:campuscore_dev@localhost:5432/campuscore?schema=public` | Prisma datasource |
| `PORT` | `4000` | API listen port |
| `WEB_ORIGIN` | `http://localhost:5173` | CORS origin **and** CSRF origin allow-list (exact match) |
| `SESSION_COOKIE_NAME` | `campuscore_session` | Session cookie name |
| `COOKIE_SECURE` | `false` | `true` → `Secure; SameSite=None` cookies (HTTPS only) |
| `OLLAMA_MODEL` | `qwen2.5:3b` | Local Ollama model for assistant + guide |

Frontend (`apps/web/src/apiBase.ts`): `API_BASE` resolves as
`VITE_API_URL` env override → `http://localhost:4000` in Vite dev →
`https://campuscore-api1.onrender.com` in production builds. All API and
file-download URLs go through it; set `VITE_API_URL` at build time to point
a deployment at a different backend.

## Scripts

Root (`package.json`):

| Command | Effect |
|---------|--------|
| `npm run dev` | API (`tsx watch`) + web (Vite) concurrently |
| `npm run build` | `tsc` API, then `tsc -b && vite build` web |
| `npm test` | Vitest suite in `apps/api` |
| `npm run db:generate / db:migrate / db:seed` | Prisma generate / migrate dev / seed |

API (`apps/api`): `dev`, `build`, `start` (`node dist/server.js`), `test`,
`prisma:generate`, `prisma:migrate`, `prisma:seed`.
Web (`apps/web`): `dev`, `build`, `preview`.

## API reference

All routes except `GET /api/health` and `POST /api/auth/login` require the
session cookie. Representative endpoints (full list in each module file):

| Method & path | Access | Notes |
|---------------|--------|-------|
| `GET /api/health` | public | `{ status: "ok", service: "campuscore-api" }` |
| `POST /api/auth/login` / `logout`, `GET /api/auth/me` | public / session | sets/clears the session cookie |
| `PATCH /api/auth/credentials` | session | change username and/or password (required first) |
| `GET/POST /api/accounts` | SUPER_ADMIN, MANAGEMENT | issue accounts (role rules above) |
| `GET /api/dashboard` | session | role landing payload |
| `GET/POST /api/academics/divisions\|people\|enrollments\|allocations\|subjects`, `POST/PATCH .../subjects/:id/units` | mixed (see module) | academic structure |
| `POST /api/materials`, `GET /api/materials/:id/file` | teacher / enrolled student | raw PDF body, `?fileName=` |
| `GET/POST /api/assignments`, `POST /:id/submissions`, `POST .../attachment`, `PATCH /submissions/:id/grade` | teacher / student | LMS assignments |
| `GET/POST /api/attendance/sessions\|reports\|corrections\|mine` | teaching staff / HOD / student | attendance + correction workflow |
| `GET/POST /api/results/assessments`, `PUT .../marks`, `POST .../submit\|publish` | HOD/teacher | marks lifecycle |
| `GET/POST /api/results/grade-schemes`, `POST /api/results/marksheets`, `GET .../marksheets/:id/pdf` | HOD / student | grading + PDF marksheets |
| `/api/library/*`, `/api/hostel/*`, `/api/placements/*`, `/api/fees/invoices` | per-module RBAC | books/loans · rooms/requests · opportunities/resumes · invoices |
| `POST /api/assistant/ask` | STUDENT | `{ question, materialId? }` → `{ answer, sources[] }` |
| `POST /api/guide` | session | `{ question, available[], history[] }` → `{ answer, links[] }` |

## Testing

```bash
npm test            # 5 Vitest files, 12 tests: grading math, payment-signature
                    # helpers, app/policy unit tests, and a DB-backed integration
                    # suite (auth, provisioning rules, CRUD flows, concurrency guards)
npm run build       # type-checks API + web and produces the Vite bundle
```

Integration tests need the database migrated and seeded (see Quick start).

## Deployment notes

- The production API is deployed at `https://campuscore-api1.onrender.com`
  (the default `API_BASE` for production web builds).
- Set `COOKIE_SECURE=true` behind HTTPS so the session cookie is sent as
  `Secure; SameSite=None`, and set `WEB_ORIGIN` to the **exact** deployed
  frontend origin — both CORS and the CSRF `sameOrigin` check compare
  against it verbatim.
- Point other deployments at a different backend with `VITE_API_URL` set at
  web build time.
- Keep secrets (`apps/api/.env`) out of Git — `.env` is gitignored; only
  `.env.example` is tracked.
- The AI endpoints expect Ollama on the API host's loopback; in hosted
  deployments without it the guide falls back to static steps and the
  assistant returns `503`.

## Known limitations

- **No payment capture:** fee invoices are records only; there is no live
  Razorpay order/webhook flow in the API surface.
- **AI is local-only:** assistant/guide need Ollama on `:11434`; scanned
  (image-only) PDFs are not OCR'd and cannot be searched by the assistant.
- **No rate limiting / email recovery** on auth yet; PDFs are stored in
  PostgreSQL `Bytes` (no object storage or AV scanning); eligibility uses
  stored graduation year/backlog criteria without a full transcript audit.
- Some dashboard copy still references the phased rollout plan — see
  [docs/ROADMAP.md](docs/ROADMAP.md) for what is planned vs. delivered.

## Further documentation

- [docs/DECISIONS.md](docs/DECISIONS.md) — architecture & security decisions
- [docs/ROADMAP.md](docs/ROADMAP.md) — phase plan (identity → academics →
  LMS → attendance/results → services → AI/deployment)

Licence: private project (`"private": true`, no licence file) — all rights
reserved.
