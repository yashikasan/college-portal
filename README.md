# CampusCore — Aster Institute of Technology

CampusCore is a local-first, modular college ERP for the fictional Aster Institute of Technology. This repository delivers **Phase 1** only: PostgreSQL data modeling, session authentication, role authorization, management-created accounts, mandatory initial password changes, and useful role dashboards.

## Implemented now

- React + TypeScript + Vite portal, with a navy, blue and off-white interface.
- Express + TypeScript API, Prisma/PostgreSQL database, Argon2id password hashes, HTTP-only signed cookies, CSRF origin checks and audit records.
- Roles: `SUPER_ADMIN`, `MANAGEMENT`, `HOD`, `TEACHER`, `STUDENT`.
- Management can provision active Student and Teacher accounts. Super Admin can also create Management and HOD accounts.
- A temporary password must be changed before ordinary API access. Users can later change their own username/password.
- Configurable CSE BTech program (eight semesters) and seeded divisions A/B. No public sign-up.
- API tests for access rules and provisioning policy.

## Academic assistant

Students can ask questions against text extracted from their enrolled classes' PDFs. The assistant uses local Ollama (`qwen2.5:3b` by default) and shows page references. It searches up to 20 recent PDFs and 40 pages per PDF using keyword matching. Scanned PDFs without embedded text are not searchable. Install and start Ollama and pull the configured model before using this feature. Set `OLLAMA_MODEL` in `apps/api/.env` to select a different local model.

## Not implemented yet

The project remains incomplete. Online payments are excluded for now. Placement backlog and batch eligibility, scheduled library notifications, advanced LMS features and a comprehensive concurrency review remain unfinished. Existing modules also need full browser and deployment testing. See [docs/ROADMAP.md](docs/ROADMAP.md) for the broader plan.

## Quick start

1. Install Node 20+ and Docker Desktop (or a local PostgreSQL 16+ server).
2. Copy `apps/api/.env.example` to `apps/api/.env` and keep the development values or adjust them.
3. Run `docker compose up -d`.
4. Run `npm install`, then `npm --prefix apps/api install` and `npm --prefix apps/web install`. Next run `npm run db:generate`, `npm run db:migrate`, and `npm run db:seed`.
5. Run `npm run dev`, then open `http://localhost:5173` for the Aster public site or `http://localhost:5173/portal` for CampusCore.

Seeded development login: `admin@aster.local` / `ChangeMe!2026`. The first sign-in deliberately opens password change; choose a new password before continuing.

## Security decisions

See [docs/DECISIONS.md](docs/DECISIONS.md). Development cookies use `secure: false`; turn it on behind HTTPS in production, configure trusted origins, manage secrets outside Git, and add rate limiting and email delivery before public deployment.
