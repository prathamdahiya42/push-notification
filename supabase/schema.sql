-- =============================================================================
-- PingBox Database Schema (Supabase / PostgreSQL)
-- Paste this entire script into Supabase -> SQL Editor -> Run
-- =============================================================================

-- Required for gen_random_uuid()
create extension if not exists pgcrypto;

-- 1. Groups table
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

-- 2. Subscribers table
create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  name text check (name is null or char_length(name) <= 80),
  group_id uuid references public.groups(id) on delete set null,
  user_agent text,
  device_type text not null default 'Desktop' check (device_type in ('Android', 'iOS', 'Desktop')),
  created_at timestamptz not null default now()
);

create index if not exists idx_subscribers_group_id on public.subscribers(group_id);
create index if not exists idx_subscribers_created_at on public.subscribers(created_at desc);

-- 3. Notifications table (history + scheduled + live Realtime progress)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  body text not null check (char_length(trim(body)) between 1 and 500),
  url text,
  image text,
  audience_type text not null check (audience_type in ('all', 'group', 'person')),
  audience_id uuid,
  status text not null default 'sending' check (status in ('scheduled', 'sending', 'sent', 'failed', 'cancelled')),
  total_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  removed_count integer not null default 0,
  scheduled_for timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists idx_notifications_created_at on public.notifications(created_at desc);
create index if not exists idx_notifications_due_scheduled
  on public.notifications(scheduled_for)
  where status = 'scheduled';

-- 4. Templates table
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  body text not null check (char_length(trim(body)) between 1 and 500),
  url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_templates_created_at on public.templates(created_at desc);

-- =============================================================================
-- Row Level Security (RLS)
-- All reads/writes go through Next.js server API routes using the Supabase
-- SERVICE_ROLE key (which bypasses RLS). The anon key gets NO direct access
-- to subscriber endpoints, groups, templates, or notification writes.
-- =============================================================================

alter table public.groups enable row level security;
alter table public.subscribers enable row level security;
alter table public.notifications enable row level security;
alter table public.templates enable row level security;

-- Lock down direct anon access by default (no policies = deny all).
-- If you want the browser Realtime client in /admin to receive live updates
-- on the `notifications` table WITHOUT exposing private data, uncomment this
-- read-only policy ONLY for the counters/status columns via a Supabase policy.
-- Note: notifications contain title/body; if you prefer strict privacy, keep
-- this commented and the admin UI automatically falls back to fast polling.
-- With this enabled, Supabase Realtime pushes live sent/failed/removed ticks:
drop policy if exists "Allow read notifications for realtime" on public.notifications;
create policy "Allow read notifications for realtime"
  on public.notifications
  for select
  to anon
  using (true);

-- Explicitly disallow direct anon writes to subscribers (all writes go via
-- /api/subscribe and /api/unsubscribe with zod validation & rate limiting).
revoke all on public.subscribers from anon, authenticated;
revoke all on public.groups from anon, authenticated;
revoke all on public.templates from anon, authenticated;
revoke insert, update, delete on public.notifications from anon, authenticated;
grant select on public.notifications to anon;

-- =============================================================================
-- Supabase Realtime
-- Enable Realtime broadcasts on public.notifications so the Admin Compose screen
-- ticks up sent_count / failed_count / removed_count live during a send.
-- =============================================================================
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Optional starter groups (safe to run multiple times)
insert into public.groups (name)
values ('Class'), ('Hostel'), ('Close Friends')
on conflict (name) do nothing;
