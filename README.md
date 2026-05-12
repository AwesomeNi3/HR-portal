# ACME People — Enterprise HR Portal

A Turborepo monorepo with a Next.js **Shell App** that lazy-loads **4 independently-deployable Micro-Frontends** (Employee Directory, Leave Management, Payroll, AI HR Chatbot), plus a Node.js + Express backend.

## Architecture

```
/app
├── apps/
│   ├── shell/        @acme/shell    — Next.js host (Module Federation consumer)
│   ├── employee/     @acme/employee — Directory MFE  (exposes ./App)
│   ├── leave/        @acme/leave    — Leave Mgmt MFE (exposes ./App)
│   ├── payroll/      @acme/payroll  — Payroll MFE    (exposes ./App)
│   └── chatbot/      @acme/chatbot  — HR Chatbot MFE (exposes ./App)
├── packages/
│   ├── event-bus/    @acme/event-bus  — pub/sub singleton (cross-MFE comms)
│   ├── auth/         @acme/auth       — shared AuthContext + JWT
│   ├── api-client/   @acme/api-client — shared axios wrapper
│   └── ui-kit/       @acme/ui-kit     — shared design system primitives
├── backend/          Node + Express + MongoDB + GPT-5.2 chat
└── frontend/         Runtime host (the shell ships here in this preview env)
```

## Cross-MFE communication — the event-bus pattern

Every MFE imports `@acme/event-bus`. None of them import each other. Flows:

- Leave MFE submits a request → `bus.emit('leave:submitted', …)` → Shell shows a toast and bumps the notification badge.
- Auth state changes → `bus.emit('auth:login' | 'auth:logout')` → every MFE refreshes its own data.

## CI/CD per MFE

GitHub Actions in `.github/workflows/<mfe>.yml` use path filters so a push to `apps/leave/**` only triggers the leave workflow. Turborepo's `--filter` flag caches everything else.

## Tech stack

| Layer        | Tech                                                             |
|--------------|------------------------------------------------------------------|
| Monorepo     | Turborepo + Yarn workspaces (`workspace:*`)                      |
| Shell        | Next.js 14 (App Router)                                          |
| MFEs         | React 18 + Module Federation (`exposes: { './App' }`)            |
| State        | React Context + Event Bus (pub/sub)                              |
| Design system| Tailwind + shadcn/ui + Framer Motion + Recharts                  |
| Backend      | Node.js + Express + MongoDB + JWT + bcryptjs                     |
| LLM          | GPT-5.2 (OpenAI) via Emergent universal-key gateway              |

## Demo credentials

| Role     | Email             | Password     |
|----------|-------------------|--------------|
| Admin    | admin@acme.com    | admin123     |
| Employee | priya@acme.com    | employee123  |
