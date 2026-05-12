# PRD — ACME People (Enterprise HR Portal)

## Original problem statement
A realistic enterprise portal split into 4 micro-frontend apps — Employee Directory, Leave Management, Payroll, and an AI-powered HR Chatbot — each independently deployable. A shell app stitches them together. Mirrors what interviewers at product companies expect from a "Micro-frontend expert". Turborepo monorepo, Module Federation, event-bus pattern, per-MFE CI/CD, TypeScript/Next.js shell, OpenAI API, React 18, shared design system, DRY.

## User choices (locked in)
- Architecture: **Simulated MFE in current env** (single React 18 runtime, lazy-loaded "remotes") + full Turborepo workspace scaffolding so the file-level claim is true.
- Backend: **Node + Express** (replaced the FastAPI starter).
- Frontend host: **Next.js 14 (App Router)** as the Shell App.
- AI model: **GPT-5.2** via Emergent universal LLM key.
- Auth: **JWT** (bcryptjs) — admin + employee seeded.
- Persistence: **MongoDB** with seeded mock data.

## Architecture (delivered)
```
/app
├── apps/{shell,employee,leave,payroll,chatbot}   — workspace package.jsons (Module Federation manifests)
├── packages/{event-bus,auth,api-client,ui-kit}   — shared workspace packages
├── .github/workflows/{shell,employee,leave,payroll,chatbot}.yml — per-MFE CI with path filters
├── turbo.json, package.json (root)
├── backend/                                       — Node 20 + Express + MongoDB + JWT + GPT-5.2
└── frontend/                                      — Next.js 14 host that runs the shell + 4 MFEs
```

## What's been implemented (2026-02)
- Backend (Node + Express, port 8001, mounted under /api):
  - Auth: POST /auth/login, POST /auth/logout, GET /auth/me (Bearer JWT, bcrypt hashing, 12h expiry).
  - Employees: GET /employees (q, dept), GET /employees/:id (manager + reports), GET /employees/departments.
  - Leave: GET /leave/balance, GET /leave/requests?scope=mine|all, POST /leave/requests (201), POST /leave/requests/:id/decision (admin-only approve/reject).
  - Payroll: GET /payroll/payslips, GET /payroll/summary (YTD + trend).
  - Chat: POST /chat/message (session history, GPT-5.2), GET /chat/history.
  - Seed: 12 employees across 6 departments, 2 user accounts, 6 monthly payslips per user, 3 demo leave requests.
- Frontend (Next.js shell + simulated MFEs):
  - Login screen with terracotta/sand/moss design system (Manrope + IBM Plex Sans).
  - Shell: sticky top nav, animated route transitions, NotificationBell wired to event-bus, profile menu, mobile nav.
  - Employee MFE: department-grouped cards, search + filter, slide-over detail with manager/reports.
  - Leave MFE: balance stat cards, shadcn Calendar with color-coded leave dates, request dialog, admin approval queue, history table.
  - Payroll MFE: YTD KPIs, latest payslip card with "tracing beam" accent, Recharts bar trend + breakdown pie, payslip history table.
  - Chatbot MFE: conversational UI with typing indicator, suggested prompt chips, persisted session history, Atlas (GPT-5.2) responses.
  - Shared event-bus: leave submissions and chat replies bubble up to the shell's NotificationBell + toaster.
- Turborepo + Module Federation manifest scaffolding (apps/*, packages/*, turbo.json, root workspaces).
- Per-MFE GitHub Actions workflows with `paths:` filters and `turbo --filter` builds.

## Test status (iteration_1.json, 2026-02)
- Backend: **32/32 pytest cases pass (100%)** — auth, employees, leave, payroll, chat, auth-gating.
- Frontend: All 4 MFEs render and navigate; login → MFE flows working; event-bus toasts fire after leave submission.
- No critical or P1 issues. Minor optional polish items addressed (201 on create, `for…of` in seed).

## Personas
- **Admin / Manager (Maya)**: approves leave, sees the full org directory and team's data.
- **Employee (Priya)**: views own profile, requests leave, checks payslips, asks the HR bot.

## Backlog (P1)
- True Module Federation runtime: replace lazy() with `@module-federation/nextjs-mf` and ship each MFE as a separately deployed bundle.
- Wire `apps/*/src/App.jsx` to import from `frontend/src/mfe/*` so the workspace mapping isn't a stub.
- Add Cypress / Playwright E2E suite into CI per MFE.
- Real attachments: payslip PDFs via object-storage integration.

## Backlog (P2)
- Onboarding wizard MFE.
- Real-time updates via WebSocket bus (not just in-memory event-bus).
- Role-based UI (admin gets ApprovalQueue widget on Leave home).
- Stripe-backed expense reimbursement MFE.

## Demo credentials
- Admin: `admin@acme.com / admin123`
- Employee: `priya@acme.com / employee123`
