-- ═══════════════════════════════════════════════════════════════
-- БУРҶИ БОХТАР ERP — Supabase Database Setup
-- 1. Иди в Supabase → SQL Editor → New Query
-- 2. Скопируй весь этот файл → Run
-- ═══════════════════════════════════════════════════════════════

create extension if not exists "uuid-ossp";

-- Helper function: auto-update updated_at
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ── TABLES ──────────────────────────────────────────────────────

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
  apt_id text,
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
  created_at timestamptz default now()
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
  created_at timestamptz default now()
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

-- ── ROW LEVEL SECURITY ──────────────────────────────────────────
do $$ 
declare t text;
begin
  foreach t in array array[
    'projects','apartments','payments','contracts','stock','stock_movements',
    'batches','shipments','finance_tx','employees','salary_payments','invoices',
    'suppliers','tax_records','budget_items','tasks','app_users','settings'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "allow_all" on %I', t);
    execute format('create policy "allow_all" on %I for all using (true) with check (true)', t);
  end loop;
end $$;

-- ── REALTIME ────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'projects','apartments','payments','stock','batches','finance_tx',
    'employees','invoices','tasks'
  ] loop
    execute format('alter publication supabase_realtime add table %I', t);
  end loop;
exception when others then null;
end $$;

-- ── INITIAL ADMIN USER ──────────────────────────────────────────
-- Пароль: admin123  (поменяй после первого входа!)
insert into app_users (id, data) values (
  'admin',
  '{
    "id": "admin",
    "name": "Администратор",
    "initials": "АД",
    "role": "admin",
    "email": "admin@burji.tj",
    "password": "admin123",
    "isActive": true,
    "createdAt": "2026-01-01",
    "access": {
      "crm": "admin",
      "production": "admin",
      "warehouse": "admin",
      "finance": "admin",
      "tasks": "admin",
      "sms": "admin",
      "log": "admin",
      "users": "admin",
      "settings": "admin"
    }
  }'::jsonb
) on conflict (id) do nothing;

select 'Setup complete! Admin: admin@burji.tj / admin123' as result;
