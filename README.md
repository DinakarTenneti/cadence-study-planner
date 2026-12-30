# Cadence — Multi-User AI Student Task & Study Planner

Full-stack **Next.js 15 (App Router, TypeScript, Tailwind CSS)** study planner backed by **Neon PostgreSQL (Drizzle ORM)** and **Better Auth** — with strict per-student data isolation, ready for **Vercel**.

## Key Features

- **Accounts & Security (`/login`, `/register`)** — Email/password registration and login via Better Auth (`scrypt` hashing, server-managed DB sessions, `HttpOnly`/`Secure`/`SameSite=Lax` cookies, database-backed rate limiting, protected middleware & API routes).
- **Overview Dashboard (`/`)** — Live workload KPIs, overload & exam alerts, prioritized "Up Next" queue, and today's study blocks.
- **Tasks & Deadlines (`/tasks`)** — Clean 2-line task rows, CRUD modal with subtask checklists, filters, List & Board views, and AI Effort Estimator.
- **AI Study Planner (`/planner`)** — Generates balanced multi-day study schedules (Gemini AI or Smart Local Engine), flags capacity overload, and includes the AI Study Coach.
- **Focus Timer & Analytics (`/focus`)** — Pomodoro timer linked to tasks, automatic session logging, and Recharts analytics (Weekly Hours, Time by Subject, Estimated vs. Actual Effort).
- **Subjects, Settings & Profile (`/subjects`)** — Course management, study caps, Pomodoro defaults, account info/sign-out, and admin-only demo seed reset.

## Architecture

- **Database**: Neon PostgreSQL + Drizzle ORM (`src/db/schema.ts`, lazy `getDb()` in `src/db/index.ts`, migrations in `drizzle/`).
- **Auth**: Better Auth (`src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts`, `src/middleware.ts`, `src/lib/session.ts`).
- **Isolation**: Every table (`subjects`, `tasks`, `study_plans`, `study_sessions`, `preferences`) carries a `user_id` foreign key and every API query verifies `session.user.id` server-side.
- **Admin Reset**: `POST /api/reset` is disabled unless the authenticated user's email is listed in `ADMIN_EMAILS`.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL=http://localhost:3000`.
3. Generate and apply database migrations (non-destructive):
   ```bash
   npm run db:generate
   npm run db:migrate
   ```
4. Start the app:
   ```bash
   npm run dev
   ```
5. Register your student account at `http://localhost:3000/register`.
6. *(Optional)* Import existing `data/db.json` safely into your account (never modifies `data/db.json`):
   ```bash
   npm run db:import-demo -- --email you@example.com
   ```

## Deploy to Vercel

1. Push the repository to GitHub (`.env.local` and `data/db.json` are git-ignored).
2. Import the repo at [vercel.com/new](https://vercel.com/new).
3. Add Environment Variables: `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (Production only — leave unset for Previews), plus optional `GEMINI_API_KEY`, `GEMINI_MODEL`, and `ADMIN_EMAILS`.
4. Run `npm run db:migrate` against your production Neon database if not already applied.
5. Verify `GET /api/health` returns `{ "ok": true, "databaseConfigured": true }`.
