-- ═══════════════════════════════════════════════════════════
-- Бурҷи Бохтар ERP — Supabase Setup
-- Run this entire script in Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════

-- Create tables
create table if not exists projects (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists apartments (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists payments (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists contracts (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists stock (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists stock_movements (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists batches (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists shipments (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists finance_tx (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists employees (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists salary_payments (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists invoices (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists suppliers (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists tax_records (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists budget_items (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists tasks (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists app_users (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists settings (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists logs (
  id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);

-- ── Fix existing tables: add missing updated_at columns ────
alter table finance_tx     add column if not exists updated_at timestamptz default now();
alter table stock_movements add column if not exists updated_at timestamptz default now();

-- ── DISABLE Row Level Security on all tables ───────────────
-- (Required so the app can read/write without auth policies)
alter table projects        disable row level security;
alter table apartments      disable row level security;
alter table payments        disable row level security;
alter table contracts       disable row level security;
alter table stock           disable row level security;
alter table stock_movements disable row level security;
alter table batches         disable row level security;
alter table shipments       disable row level security;
alter table finance_tx      disable row level security;
alter table employees       disable row level security;
alter table salary_payments disable row level security;
alter table invoices        disable row level security;
alter table suppliers       disable row level security;
alter table tax_records     disable row level security;
alter table budget_items    disable row level security;
alter table tasks           disable row level security;
alter table app_users       disable row level security;
alter table settings        disable row level security;
alter table logs            disable row level security;

-- ── Enable Realtime ────────────────────────────────────────
drop publication if exists supabase_realtime;
create publication supabase_realtime for table
  projects, apartments, payments, contracts,
  stock, stock_movements, batches, finance_tx,
  employees, tasks, app_users;

-- ── Verify setup ──────────────────────────────────────────
select
  t.table_name,
  t.row_security,
  count(c.column_name) as columns
from information_schema.tables t
join information_schema.columns c
  on t.table_name = c.table_name
  and t.table_schema = c.table_schema
where t.table_schema = 'public'
  and t.table_type = 'BASE TABLE'
group by t.table_name, t.row_security
order by t.table_name;

-- Expected: all tables with row_security = NO
-- If you see YES - re-run the disable commands above

select 'Setup complete!' as status;
