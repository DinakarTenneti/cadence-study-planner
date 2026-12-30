-- Cadence AI Student Study Planner
-- Ready-to-run PostgreSQL schema (Supabase / Neon / Vercel Postgres)
-- Use this when upgrading from local demo JSON storage to persistent cloud DB.

create table if not exists subjects (
  id text primary key,
  name text not null,
  code text not null,
  color text not null default '#0F5C56',
  credits numeric(4,1) not null default 3,
  instructor text,
  created_at timestamptz not null default now()
);

create table if not exists tasks (
  id text primary key,
  title text not null,
  subject_id text not null references subjects(id) on delete cascade,
  type text not null check (type in ('assignment', 'exam', 'project', 'reading', 'lab', 'revision')),
  priority text not null check (priority in ('low', 'medium', 'high', 'critical')),
  status text not null check (status in ('todo', 'in_progress', 'completed')) default 'todo',
  due_date date not null,
  estimated_hours numeric(5,2) not null default 2,
  actual_hours numeric(5,2) not null default 0,
  difficulty int not null check (difficulty between 1 and 5) default 3,
  weight_percent numeric(5,2),
  notes text not null default '',
  subtasks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists study_plans (
  id text primary key,
  engine text not null check (engine in ('gemini', 'local')),
  model text,
  summary text not null,
  warnings jsonb not null default '[]'::jsonb,
  total_planned_hours numeric(5,2) not null default 0,
  days_ahead int not null default 7,
  daily_hours numeric(4,1) not null default 4,
  weekend_hours numeric(4,1) not null default 6,
  start_hour int not null default 9,
  blocks jsonb not null default '[]'::jsonb,
  generated_at timestamptz not null default now()
);

create table if not exists study_sessions (
  id text primary key,
  task_id text references tasks(id) on delete set null,
  subject_id text references subjects(id) on delete set null,
  title text not null,
  duration_minutes int not null,
  mode text not null check (mode in ('focus', 'short_break', 'long_break')) default 'focus',
  notes text,
  completed_at timestamptz not null default now()
);

create table if not exists preferences (
  id text primary key default 'default',
  student_name text not null default 'Student',
  semester text not null default 'Spring 2027',
  daily_study_hours numeric(4,1) not null default 4,
  weekend_study_hours numeric(4,1) not null default 6,
  preferred_start_hour int not null default 9,
  focus_minutes int not null default 25,
  short_break_minutes int not null default 5,
  long_break_minutes int not null default 15,
  break_between_blocks_minutes int not null default 10,
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_due_date on tasks(due_date);
create index if not exists idx_tasks_status on tasks(status);
create index if not exists idx_sessions_completed_at on study_sessions(completed_at desc);
