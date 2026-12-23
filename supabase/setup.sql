-- ART FIESTA AT 10 - complete database setup (migrations 0001-0010 combined)
-- Paste this whole file into Supabase SQL Editor and Run.

-- ===== FILE: 0001_schema.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” core schema
-- Run in the Supabase SQL editor, or with `supabase db push`.
-- All money is stored as integer kobo (â‚¦1 = 100 kobo).
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

create extension if not exists pgcrypto;

do $$
begin
  create type app_role as enum ('attendee', 'staff', 'admin');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type event_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type plan_type as enum ('full', 'installment');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type order_status as enum ('pending', 'partially_paid', 'paid', 'cancelled', 'expired', 'refunded');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type payment_status as enum ('pending', 'success', 'failed', 'abandoned', 'refunded');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type installment_status as enum ('pending', 'paid', 'overdue', 'cancelled', 'waived');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type ticket_status as enum ('pending', 'partially_paid', 'paid', 'issued', 'checked_in', 'cancelled', 'refunded');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type seat_status as enum ('available', 'reserved', 'sold', 'blocked');
exception when duplicate_object then null;
end $$;

-- â”€â”€ Profiles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  attendee_id text not null unique default ('AF10-' || upper(substr(md5(random()::text), 1, 6))),
  full_name text not null default '',
  email text not null,
  phone text not null default '',
  role app_role not null default 'attendee',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- â”€â”€ Events â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  event_date timestamptz not null,
  timezone text not null default 'Africa/Lagos',
  venue text,
  address text,
  city text not null default 'Warri, Delta State',
  description text,
  capacity integer not null default 500 check (capacity between 1 and 5000),
  status event_status not null default 'draft',
  installments_enabled boolean not null default true,
  installment_initial_percent numeric(5, 2) not null default 34 check (installment_initial_percent between 1 and 100),
  installment_count integer not null default 3 check (installment_count between 2 and 12),
  installment_interval_days integer not null default 30 check (installment_interval_days between 1 and 365),
  installment_final_due_days_before integer not null default 14 check (installment_final_due_days_before between 0 and 365),
  installment_grace_days integer not null default 7 check (installment_grace_days between 0 and 90),
  reservation_minutes integer not null default 30 check (reservation_minutes between 5 and 1440),
  late_policy text,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- â”€â”€ Ticket categories (created by the administrator, never seeded) â”€â”€â”€â”€â”€
create table if not exists public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  slug text not null,
  price_kobo bigint not null check (price_kobo >= 0),
  capacity integer not null check (capacity > 0),
  description text,
  benefits text[] not null default '{}',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, slug)
);

-- â”€â”€ Orders â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references public.profiles(id) on delete restrict,
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_type_id uuid not null references public.ticket_types(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 8),
  total_amount_kobo bigint not null check (total_amount_kobo >= 0),
  amount_paid_kobo bigint not null default 0 check (amount_paid_kobo >= 0),
  outstanding_balance_kobo bigint generated always as (total_amount_kobo - amount_paid_kobo) stored,
  status order_status not null default 'pending',
  payment_plan plan_type not null,
  reservation_expires_at timestamptz,
  refund_due_kobo bigint not null default 0 check (refund_due_kobo >= 0),
  amount_refunded_kobo bigint not null default 0 check (amount_refunded_kobo >= 0),
  refund_reference text,
  refunded_at timestamptz,
  cancel_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint paid_not_above_total check (amount_paid_kobo <= total_amount_kobo)
);

create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_event_idx on public.orders (event_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_ticket_type_idx on public.orders (ticket_type_id);

-- â”€â”€ Seats â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.seats (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  section text not null default 'Stalls',
  row_label text not null,
  seat_number integer not null,
  code text not null,
  status seat_status not null default 'available',
  order_id uuid references public.orders(id) on delete set null,
  reserved_until timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, code),
  unique (event_id, row_label, seat_number)
);

create index if not exists seats_available_idx on public.seats (event_id, status, row_label, seat_number);
create index if not exists seats_order_idx on public.seats (order_id);

-- â”€â”€ Attendees â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.attendees (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_type_id uuid not null references public.ticket_types(id) on delete restrict,
  full_name text not null,
  email text not null,
  phone text not null default '',
  seat_id uuid not null references public.seats(id) on delete restrict,
  unit_price_kobo bigint not null check (unit_price_kobo >= 0),
  created_at timestamptz not null default now(),
  unique (seat_id)
);

create index if not exists attendees_order_idx on public.attendees (order_id);
create index if not exists attendees_event_idx on public.attendees (event_id);

-- â”€â”€ Installments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.installments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  sequence integer not null check (sequence >= 1),
  amount_due_kobo bigint not null check (amount_due_kobo > 0),
  amount_paid_kobo bigint not null default 0 check (amount_paid_kobo >= 0),
  due_date date not null,
  status installment_status not null default 'pending',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, sequence),
  constraint installment_paid_not_above_due check (amount_paid_kobo <= amount_due_kobo)
);

create index if not exists installments_order_idx on public.installments (order_id, sequence);
create index if not exists installments_due_idx on public.installments (status, due_date);

-- â”€â”€ Payments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  installment_id uuid references public.installments(id) on delete set null,
  reference text not null unique,
  provider text not null default 'paystack',
  provider_transaction_id text,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  channel text,
  payment_method text,
  purpose text not null check (purpose in ('full', 'initial', 'installment', 'balance')),
  status payment_status not null default 'pending',
  authorization_url text,
  access_code text,
  refund_status text,
  refund_reference text,
  refunded_amount_kobo bigint not null default 0 check (refunded_amount_kobo >= 0),
  verified_at timestamptz,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_refunded_not_above_amount check (refunded_amount_kobo <= amount_kobo)
);

create unique index if not exists payments_provider_transaction_idx
  on public.payments (provider, provider_transaction_id)
  where provider_transaction_id is not null;
-- Only one live checkout attempt per order. A second tab reuses it instead of
-- risking two successful charges for the same seat.
create unique index if not exists payments_one_pending_per_order
  on public.payments (order_id)
  where status = 'pending';
create index if not exists payments_order_idx on public.payments (order_id, created_at desc);
create index if not exists payments_status_idx on public.payments (status);

-- â”€â”€ Tickets (issued only when an order is fully paid) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  attendee_id uuid not null unique references public.attendees(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_type_id uuid not null references public.ticket_types(id) on delete restrict,
  seat_id uuid not null unique references public.seats(id) on delete restrict,
  ticket_code text not null unique,
  qr_token text not null unique,
  status ticket_status not null default 'issued',
  issued_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tickets_order_idx on public.tickets (order_id);
create index if not exists tickets_event_idx on public.tickets (event_id);

-- â”€â”€ Check-ins â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  result text not null check (result in ('valid', 'already_checked_in', 'invalid', 'rejected')),
  scanned_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists check_ins_ticket_idx on public.check_ins (ticket_id, created_at desc);

-- â”€â”€ Email log â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  recipient text not null,
  template text not null,
  subject text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists email_logs_order_idx on public.email_logs (order_id, created_at desc);

-- â”€â”€ Webhook inbox (idempotency) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.webhook_events (
  id bigserial primary key,
  provider text not null default 'paystack',
  event_id text not null,
  event_type text,
  payload jsonb,
  status text not null default 'received' check (status in ('received', 'processed', 'failed', 'ignored')),
  error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- â”€â”€ Audit log â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists audit_entity_idx on public.audit_logs (entity, entity_id, created_at desc);

-- â”€â”€ Rate limits (used by server actions / API routes) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.rate_limit_hits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, window_start)
);

-- â”€â”€ Seed event â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- The event exists; ticket categories and prices do not. The administrator
-- creates those in /admin/tickets. Content JSON below is a starter copy.
insert into public.events (
  id, slug, name, event_date, timezone, venue, address, city, description,
  capacity, status, installments_enabled, installment_initial_percent,
  installment_count, installment_interval_days, installment_final_due_days_before,
  installment_grace_days, reservation_minutes, late_policy, content
) values (
  '00000000-0000-0000-0000-000000000010',
  'art-fiesta-at-10',
  'ART FIESTA AT 10',
  '2027-05-22T19:00:00+01:00',
  'Africa/Lagos',
  'FUPRE Auditorium',
  'Federal University of Petroleum Resources, Effurun',
  'Warri, Delta State',
  'One night of art, performance and sound. Ten editions in the making. The main play: OFUGAGA.',
  500,
  'published',
  true,
  34,
  3,
  30,
  14,
  7,
  30,
  'Missed installments receive a grace period. If the plan is not brought up to date, the reservation is cancelled and paid funds are recorded for refund.',
  '{}'::jsonb
)
on conflict (slug) do nothing;


-- ===== FILE: 0002_functions.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” functions, triggers and transactional RPCs
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€ Utility triggers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','events','ticket_types','orders','payments','tickets'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- â”€â”€ Profile bootstrap â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, email, full_name, phone)
select id, coalesce(email, ''), coalesce(raw_user_meta_data ->> 'full_name', ''), coalesce(raw_user_meta_data ->> 'phone', '')
from auth.users
on conflict (id) do nothing;

-- â”€â”€ Roles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = p_user and role = 'admin');
$$;

create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = p_user and role in ('staff', 'admin'));
$$;

-- â”€â”€ Seat generation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.generate_event_seats(p_event_id uuid, p_capacity integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row integer;
  v_seat integer;
  v_count integer := 0;
  v_row_label text;
begin
  if p_capacity < 1 or p_capacity > 650 then
    raise exception 'CAPACITY_OUT_OF_RANGE';
  end if;

  for v_row in 1..ceil(p_capacity / 25.0)::integer loop
    v_row_label := chr(64 + v_row);
    for v_seat in 1..25 loop
      exit when v_count >= p_capacity;
      insert into public.seats (event_id, row_label, seat_number, code)
      values (p_event_id, v_row_label, v_seat, v_row_label || lpad(v_seat::text, 2, '0'))
      on conflict (event_id, row_label, seat_number) do nothing;
      v_count := v_count + 1;
    end loop;
    exit when v_count >= p_capacity;
  end loop;

  return v_count;
end;
$$;

create or replace function public.events_seat_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.generate_event_seats(new.id, new.capacity);
  return new;
end;
$$;

drop trigger if exists on_event_created_seats on public.events;
create trigger on_event_created_seats
  after insert on public.events
  for each row execute function public.events_seat_sync();

select public.generate_event_seats('00000000-0000-0000-0000-000000000010', 500);

-- â”€â”€ Atomic order creation + seat allocation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.create_ticket_order(
  p_user_id uuid,
  p_event_id uuid,
  p_ticket_type_id uuid,
  p_quantity integer,
  p_plan public.plan_type,
  p_attendees jsonb,
  p_installments jsonb,
  p_reference text,
  p_reservation_minutes integer default 30
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_type public.ticket_types%rowtype;
  v_order public.orders%rowtype;
  v_total bigint;
  v_expiry timestamptz;
  v_seat_ids uuid[];
  v_attendee jsonb;
  v_inst jsonb;
  v_count integer;
  v_sum bigint;
  v_due date;
  v_max_due date;
  v_i integer;
  v_qty_booked bigint;
  v_available integer;
begin
  if p_quantity < 1 or p_quantity > 8 then
    raise exception 'ORDER_QUANTITY';
  end if;
  if jsonb_typeof(p_attendees) <> 'array' or jsonb_array_length(p_attendees) <> p_quantity then
    raise exception 'ATTENDEE_COUNT';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if v_event.status <> 'published' then raise exception 'EVENT_NOT_ON_SALE'; end if;
  if p_plan = 'installment' and not v_event.installments_enabled then
    raise exception 'INSTALLMENTS_DISABLED';
  end if;

  select * into v_type
  from public.ticket_types
  where id = p_ticket_type_id and event_id = p_event_id
  for update;
  if not found then raise exception 'TICKET_TYPE_NOT_FOUND'; end if;
  if not v_type.is_active then raise exception 'TICKET_TYPE_INACTIVE'; end if;

  v_total := v_type.price_kobo * p_quantity;
  if v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select coalesce(sum(quantity), 0) into v_qty_booked
  from public.orders
  where ticket_type_id = p_ticket_type_id
    and status in ('pending', 'partially_paid', 'paid');
  if v_qty_booked + p_quantity > v_type.capacity or v_qty_booked + p_quantity > v_event.capacity then
    raise exception 'SOLD_OUT';
  end if;

  select count(*) into v_available
  from public.seats
  where event_id = p_event_id and status = 'available';
  if v_available < p_quantity then raise exception 'SEATS_UNAVAILABLE'; end if;

  v_expiry := now() + make_interval(mins => greatest(5, coalesce(p_reservation_minutes, v_event.reservation_minutes)));

  insert into public.orders (
    reference, user_id, event_id, ticket_type_id, quantity, total_amount_kobo,
    status, payment_plan, reservation_expires_at
  ) values (
    p_reference, p_user_id, p_event_id, p_ticket_type_id, p_quantity, v_total,
    'pending', p_plan, v_expiry
  ) returning * into v_order;

  select array_agg(id order by row_label, seat_number) into v_seat_ids
  from (
    select id, row_label, seat_number
    from public.seats
    where event_id = p_event_id and status = 'available'
    order by row_label, seat_number
    limit p_quantity
    for update skip locked
  ) locked_seats;

  if coalesce(array_length(v_seat_ids, 1), 0) <> p_quantity then
    raise exception 'SEATS_UNAVAILABLE';
  end if;

  for v_i in 1..p_quantity loop
    v_attendee := p_attendees -> (v_i - 1);
    if coalesce(trim(v_attendee ->> 'full_name'), '') = ''
       or coalesce(trim(v_attendee ->> 'email'), '') = '' then
      raise exception 'ATTENDEE_DETAILS';
    end if;
    insert into public.attendees (
      order_id, event_id, ticket_type_id, full_name, email, phone, seat_id, unit_price_kobo
    ) values (
      v_order.id, p_event_id, p_ticket_type_id,
      trim(v_attendee ->> 'full_name'),
      lower(trim(v_attendee ->> 'email')),
      coalesce(trim(v_attendee ->> 'phone'), ''),
      v_seat_ids[v_i],
      v_type.price_kobo
    );
  end loop;

  update public.seats
  set status = 'reserved', order_id = v_order.id, reserved_until = v_expiry
  where id = any(v_seat_ids);

  if p_plan = 'installment' then
    if p_installments is null or jsonb_typeof(p_installments) <> 'array' then
      raise exception 'INSTALLMENTS_REQUIRED';
    end if;
    select count(*) into v_count from jsonb_array_elements(p_installments);
    if v_count <> v_event.installment_count then
      raise exception 'INSTALLMENT_COUNT';
    end if;

    select sum((value ->> 'amount_due_kobo')::bigint) into v_sum
    from jsonb_array_elements(p_installments);
    if v_sum is distinct from v_total then raise exception 'INSTALLMENT_TOTAL'; end if;

    v_max_due := (v_event.event_date - make_interval(days => v_event.installment_final_due_days_before))::date;

    for v_inst in select value from jsonb_array_elements(p_installments) loop
      v_i := coalesce((v_inst ->> 'sequence')::integer, 0);
      v_sum := (v_inst ->> 'amount_due_kobo')::bigint;
      v_due := (v_inst ->> 'due_date')::date;
      if v_i < 1 or v_sum <= 0 then raise exception 'INSTALLMENT_INVALID'; end if;
      if v_due < current_date then raise exception 'INSTALLMENT_PAST_DUE'; end if;
      if v_due > v_max_due then raise exception 'INSTALLMENT_DUE_AFTER_CUTOFF'; end if;
      insert into public.installments (order_id, sequence, amount_due_kobo, due_date)
      values (v_order.id, v_i, v_sum, v_due);
    end loop;
  elsif p_installments is not null and jsonb_array_length(p_installments) > 0 then
    raise exception 'UNEXPECTED_INSTALLMENTS';
  end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (
    p_user_id, 'order.created', 'order', v_order.id::text,
    jsonb_build_object('ticket_type_id', p_ticket_type_id, 'quantity', p_quantity, 'plan', p_plan, 'total_kobo', v_total)
  );

  return v_order;
end;
$$;

-- â”€â”€ Ticket issuance (only reached when total has been paid) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.issue_tickets_for_order(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_attendee public.attendees%rowtype;
  v_code text;
  v_token text;
  v_issued integer := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status in ('cancelled', 'expired', 'refunded') then
    raise exception 'ORDER_CLOSED';
  end if;
  if v_order.amount_paid_kobo < v_order.total_amount_kobo then
    raise exception 'ORDER_NOT_FULLY_PAID';
  end if;

  update public.orders
  set status = 'paid', paid_at = coalesce(paid_at, now()), reservation_expires_at = null
  where id = p_order_id;

  for v_attendee in
    select a.* from public.attendees a
    where a.order_id = p_order_id
      and not exists (select 1 from public.tickets t where t.attendee_id = a.id)
  loop
    loop
      v_code := 'AF10-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));
      exit when not exists (select 1 from public.tickets where ticket_code = v_code);
    end loop;
    v_token := encode(gen_random_bytes(32), 'hex');

    insert into public.tickets (
      attendee_id, order_id, event_id, ticket_type_id, seat_id,
      ticket_code, qr_token, status, issued_at
    ) values (
      v_attendee.id, p_order_id, v_order.event_id, v_attendee.ticket_type_id,
      v_attendee.seat_id, v_code, v_token, 'issued', now()
    );

    update public.seats
    set status = 'sold', reserved_until = null
    where id = v_attendee.seat_id;

    v_issued := v_issued + 1;
  end loop;

  return v_issued;
end;
$$;

-- â”€â”€ Apply a verified payment (idempotent) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.apply_payment(
  p_reference text,
  p_provider_transaction_id text,
  p_amount_kobo bigint,
  p_channel text default null,
  p_currency text default 'NGN',
  p_paid_at timestamptz default now(),
  p_provider_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_new_paid bigint;
  v_tickets integer := 0;
  v_status public.order_status;
begin
  select * into v_payment from public.payments where reference = p_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;

  if v_payment.status = 'success' then
    select * into v_order from public.orders where id = v_payment.order_id;
    return jsonb_build_object(
      'status', 'already_applied',
      'order_reference', v_order.reference,
      'order_status', v_order.status,
      'amount_paid_kobo', v_order.amount_paid_kobo,
      'outstanding_kobo', v_order.total_amount_kobo - v_order.amount_paid_kobo
    );
  end if;
  if v_payment.status in ('refunded', 'failed', 'abandoned') then
    raise exception 'PAYMENT_NOT_PENDING';
  end if;
  if coalesce(p_currency, 'NGN') <> 'NGN' then raise exception 'PAYMENT_CURRENCY'; end if;
  if p_amount_kobo <> v_payment.amount_kobo then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  if v_order.status in ('cancelled', 'expired', 'refunded') then
    update public.payments
    set status = 'success', verified_at = now(), channel = p_channel,
        provider_transaction_id = p_provider_transaction_id,
        provider_payload = p_provider_payload
    where id = v_payment.id;
    update public.orders
    set refund_due_kobo = refund_due_kobo + p_amount_kobo,
        cancel_reason = coalesce(cancel_reason, 'Payment received after order closed â€” refund required')
    where id = v_order.id;
    insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
    values (v_order.user_id, 'payment.refund_required', 'order', v_order.id::text,
            jsonb_build_object('reference', p_reference, 'amount_kobo', p_amount_kobo));
    return jsonb_build_object('status', 'refund_required', 'order_reference', v_order.reference);
  end if;

  if v_order.amount_paid_kobo + p_amount_kobo > v_order.total_amount_kobo then
    raise exception 'PAYMENT_OVERPAY';
  end if;

  update public.payments
  set status = 'success', verified_at = coalesce(p_paid_at, now()), channel = p_channel,
      provider_transaction_id = p_provider_transaction_id,
      provider_payload = p_provider_payload
  where id = v_payment.id;

  v_new_paid := v_order.amount_paid_kobo + p_amount_kobo;

  update public.orders
  set amount_paid_kobo = v_new_paid,
      status = (case when v_new_paid >= total_amount_kobo then 'paid' else 'partially_paid' end)::public.order_status,
      paid_at = case when v_new_paid >= total_amount_kobo then coalesce(paid_at, now()) else paid_at end,
      reservation_expires_at = case when v_new_paid >= total_amount_kobo then null else reservation_expires_at end
  where id = v_order.id;

  if v_payment.installment_id is not null then
    update public.installments
    set amount_paid_kobo = least(amount_due_kobo, amount_paid_kobo + p_amount_kobo),
        status = (case when amount_paid_kobo + p_amount_kobo >= amount_due_kobo then 'paid' else 'pending' end)::public.installment_status,
        paid_at = case when amount_paid_kobo + p_amount_kobo >= amount_due_kobo then now() else paid_at end
    where id = v_payment.installment_id;
  end if;

  if v_new_paid < v_order.total_amount_kobo and v_order.payment_plan = 'installment' then
    -- A plan that has started keeps its seats; tickets are still withheld.
    update public.seats set reserved_until = null
    where order_id = v_order.id and status = 'reserved';
  end if;

  if v_new_paid >= v_order.total_amount_kobo then
    update public.installments
    set amount_paid_kobo = amount_due_kobo,
        status = 'paid',
        paid_at = coalesce(paid_at, now())
    where order_id = v_order.id and status in ('pending', 'overdue');

    v_tickets := public.issue_tickets_for_order(v_order.id);
  end if;

  select status into v_status from public.orders where id = v_order.id;

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (v_order.user_id, 'payment.applied', 'order', v_order.id::text,
          jsonb_build_object('reference', p_reference, 'amount_kobo', p_amount_kobo, 'tickets_issued', v_tickets));

  return jsonb_build_object(
    'status', 'applied',
    'order_reference', v_order.reference,
    'order_status', v_status,
    'amount_paid_kobo', v_new_paid,
    'outstanding_kobo', v_order.total_amount_kobo - v_new_paid,
    'tickets_issued', v_tickets
  );
end;
$$;

-- â”€â”€ Refunds and cancellations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.record_refund(
  p_order_id uuid,
  p_actor_id uuid,
  p_amount_kobo bigint,
  p_refund_reference text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_remaining bigint;
  v_total_refunded bigint;
begin
  if p_amount_kobo <= 0 then raise exception 'REFUND_AMOUNT'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  v_remaining := v_order.amount_paid_kobo - v_order.amount_refunded_kobo;
  if p_amount_kobo > v_remaining then raise exception 'REFUND_EXCEEDS_PAID'; end if;
  v_total_refunded := v_order.amount_refunded_kobo + p_amount_kobo;

  update public.orders
  set amount_refunded_kobo = v_total_refunded,
      refund_due_kobo = greatest(0, refund_due_kobo - p_amount_kobo),
      refund_reference = p_refund_reference,
      refunded_at = now(),
      status = (case when v_total_refunded >= amount_paid_kobo then 'refunded' else status end)::public.order_status,
      cancel_reason = coalesce(p_note, cancel_reason)
  where id = v_order.id;

  if v_total_refunded >= v_order.amount_paid_kobo then
    update public.tickets set status = 'refunded' where order_id = v_order.id and status <> 'checked_in';
    update public.seats set status = 'available', order_id = null, reserved_until = null
    where order_id = v_order.id and status in ('reserved', 'sold');
  end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (p_actor_id, 'order.refunded', 'order', v_order.id::text,
          jsonb_build_object('amount_kobo', p_amount_kobo, 'reference', p_refund_reference));

  return jsonb_build_object('status', 'recorded', 'refunded_kobo', v_total_refunded);
end;
$$;

create or replace function public.cancel_order(
  p_order_id uuid,
  p_actor_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status in ('cancelled', 'expired', 'refunded') then
    return jsonb_build_object('status', 'already_closed');
  end if;
  if v_order.status = 'paid' then
    raise exception 'PAID_ORDER_REQUIRES_REFUND';
  end if;

  update public.orders
  set status = 'cancelled', cancel_reason = p_reason,
      refund_due_kobo = v_order.amount_paid_kobo,
      reservation_expires_at = null
  where id = v_order.id;

  update public.installments set status = 'cancelled'
  where order_id = v_order.id and status in ('pending', 'overdue');
  update public.seats set status = 'available', order_id = null, reserved_until = null
  where order_id = v_order.id and status = 'reserved';
  update public.payments set status = 'abandoned'
  where order_id = v_order.id and status = 'pending';

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (p_actor_id, 'order.cancelled', 'order', v_order.id::text,
          jsonb_build_object('reason', p_reason, 'refund_due_kobo', v_order.amount_paid_kobo));

  return jsonb_build_object('status', 'cancelled', 'refund_due_kobo', v_order.amount_paid_kobo);
end;
$$;

-- â”€â”€ Maintenance: expiry, overdue plans, pending payments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.release_expired_reservations()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_final date;
  v_expired integer := 0;
  v_cancelled integer := 0;
  v_overdue integer := 0;
begin
  -- Orders that never completed the first payment within the reservation window.
  for v_order in
    select * from public.orders
    where status = 'pending'
      and reservation_expires_at is not null
      and reservation_expires_at < now()
    for update skip locked
  loop
    update public.orders
    set status = 'expired',
        cancel_reason = coalesce(cancel_reason, 'Reservation expired before payment'),
        refund_due_kobo = amount_paid_kobo,
        reservation_expires_at = null
    where id = v_order.id;
    update public.seats
    set status = 'available', order_id = null, reserved_until = null
    where order_id = v_order.id and status = 'reserved';
    update public.installments set status = 'cancelled'
    where order_id = v_order.id and status in ('pending', 'overdue');
    update public.payments set status = 'abandoned'
    where order_id = v_order.id and status = 'pending';
    v_expired := v_expired + 1;
  end loop;

  -- Mark missed installments as overdue.
  update public.installments i
  set status = 'overdue'
  from public.orders o
  where i.order_id = o.id
    and i.status = 'pending'
    and i.due_date < current_date
    and o.status in ('pending', 'partially_paid');
  get diagnostics v_overdue = row_count;

  -- Plans past their final due date plus grace are cancelled. Money already
  -- paid is preserved in refund_due_kobo for the organiser to return.
  for v_order in
    select o.*
    from public.orders o
    join public.events e on e.id = o.event_id
    join lateral (
      select max(due_date) as final_due from public.installments where order_id = o.id
    ) schedule on true
    where o.status in ('pending', 'partially_paid')
      and o.payment_plan = 'installment'
      and o.amount_paid_kobo < o.total_amount_kobo
      and schedule.final_due is not null
      and schedule.final_due + e.installment_grace_days < current_date
    for update skip locked
  loop
    update public.orders
    set status = 'cancelled',
        cancel_reason = coalesce(cancel_reason, 'Installment plan past final due date and grace period'),
        refund_due_kobo = amount_paid_kobo,
        reservation_expires_at = null
    where id = v_order.id;
    update public.seats
    set status = 'available', order_id = null, reserved_until = null
    where order_id = v_order.id and status = 'reserved';
    update public.installments set status = 'cancelled'
    where order_id = v_order.id and status in ('pending', 'overdue');
    update public.payments set status = 'abandoned'
    where order_id = v_order.id and status = 'pending';
    insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
    values (null, 'order.plan_cancelled', 'order', v_order.id::text,
            jsonb_build_object('paid_kobo', v_order.amount_paid_kobo));
    v_cancelled := v_cancelled + 1;
  end loop;

  -- Housekeeping
  update public.payments set status = 'abandoned'
  where status = 'pending' and created_at < now() - interval '24 hours';
  delete from public.rate_limit_hits where window_start < now() - interval '2 days';

  return jsonb_build_object(
    'expired_orders', v_expired,
    'cancelled_plans', v_cancelled,
    'overdue_installments', v_overdue
  );
end;
$$;

-- â”€â”€ Door check-in â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.check_in_ticket(
  p_code text,
  p_staff_id uuid,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.tickets%rowtype;
  v_attendee public.attendees%rowtype;
  v_seat public.seats%rowtype;
  v_type public.ticket_types%rowtype;
  v_event public.events%rowtype;
  v_checked_by public.profiles%rowtype;
  v_code text;
  v_reason text;
begin
  v_code := trim(p_code);

  select * into v_ticket from public.tickets
  where ticket_code = upper(v_code) or qr_token = lower(v_code)
  limit 1;

  if not found then
    return jsonb_build_object('result', 'invalid', 'reason', 'No ticket matches that code.');
  end if;

  select * into v_attendee from public.attendees where id = v_ticket.attendee_id;
  select * into v_seat from public.seats where id = v_ticket.seat_id;
  select * into v_type from public.ticket_types where id = v_ticket.ticket_type_id;
  select * into v_event from public.events where id = v_ticket.event_id;
  select * into v_checked_by from public.profiles where id = p_staff_id;

  if v_ticket.status = 'checked_in' then
    insert into public.check_ins (ticket_id, result, scanned_by, note)
    values (v_ticket.id, 'already_checked_in', p_staff_id, 'Repeat scan');
    return jsonb_build_object(
      'result', 'already_checked_in',
      'attendeeName', v_attendee.full_name,
      'seatNumber', v_seat.code,
      'ticketCategory', v_type.name,
      'ticketCode', v_ticket.ticket_code,
      'ticketStatus', v_ticket.status,
      'checkedInAt', v_ticket.checked_in_at,
      'checkedInBy', (select full_name from public.profiles where id = v_ticket.checked_in_by),
      'eventName', v_event.name,
      'eventDate', v_event.event_date
    );
  end if;

  if v_ticket.status <> 'issued' then
    insert into public.check_ins (ticket_id, result, scanned_by, note)
    values (v_ticket.id, 'rejected', p_staff_id, 'Ticket status: ' || v_ticket.status::text);
    return jsonb_build_object(
      'result', 'rejected',
      'reason', 'This ticket is ' || replace(v_ticket.status::text, '_', ' ') || ' and cannot be admitted.',
      'attendeeName', v_attendee.full_name,
      'ticketCode', v_ticket.ticket_code
    );
  end if;

  if not p_force and (
    now() < v_event.event_date - interval '6 hours'
    or now() > v_event.event_date + interval '6 hours'
  ) then
    v_reason := 'Outside the check-in window for this event.';
    insert into public.check_ins (ticket_id, result, scanned_by, note)
    values (v_ticket.id, 'rejected', p_staff_id, v_reason);
    return jsonb_build_object(
      'result', 'rejected',
      'reason', v_reason,
      'attendeeName', v_attendee.full_name,
      'ticketCode', v_ticket.ticket_code
    );
  end if;

  update public.tickets
  set status = 'checked_in', checked_in_at = now(), checked_in_by = p_staff_id
  where id = v_ticket.id and status = 'issued';

  if not found then
    return jsonb_build_object('result', 'already_checked_in', 'reason', 'Ticket was checked in by another scanner.');
  end if;

  insert into public.check_ins (ticket_id, result, scanned_by, note)
  values (v_ticket.id, 'valid', p_staff_id, 'Admitted');

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (p_staff_id, 'ticket.checked_in', 'ticket', v_ticket.id::text,
          jsonb_build_object('code', v_ticket.ticket_code));

  return jsonb_build_object(
    'result', 'valid',
    'attendeeName', v_attendee.full_name,
    'seatNumber', v_seat.code,
    'ticketCategory', v_type.name,
    'ticketCode', v_ticket.ticket_code,
    'ticketStatus', 'checked_in',
    'checkedInAt', now(),
    'checkedInBy', v_checked_by.full_name,
    'eventName', v_event.name,
    'eventDate', v_event.event_date
  );
end;
$$;

-- â”€â”€ Rate limiting â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.check_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limit_hits (bucket, window_start, hits)
  values (p_bucket, v_window, 1)
  on conflict (bucket, window_start)
  do update set hits = public.rate_limit_hits.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

-- â”€â”€ Permissions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
revoke all on function public.generate_event_seats(uuid, integer) from public, anon, authenticated;
revoke all on function public.create_ticket_order(uuid, uuid, uuid, integer, public.plan_type, jsonb, jsonb, text, integer) from public, anon, authenticated;
revoke all on function public.issue_tickets_for_order(uuid) from public, anon, authenticated;
revoke all on function public.apply_payment(text, text, bigint, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.record_refund(uuid, uuid, bigint, text, text) from public, anon, authenticated;
revoke all on function public.cancel_order(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.release_expired_reservations() from public, anon, authenticated;
revoke all on function public.check_in_ticket(text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;

grant execute on function public.generate_event_seats(uuid, integer) to service_role;
grant execute on function public.create_ticket_order(uuid, uuid, uuid, integer, public.plan_type, jsonb, jsonb, text, integer) to service_role;
grant execute on function public.issue_tickets_for_order(uuid) to service_role;
grant execute on function public.apply_payment(text, text, bigint, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.record_refund(uuid, uuid, bigint, text, text) to service_role;
grant execute on function public.cancel_order(uuid, uuid, text) to service_role;
grant execute on function public.release_expired_reservations() to service_role;
grant execute on function public.check_in_ticket(text, uuid, boolean) to service_role;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
grant execute on function public.is_admin(uuid) to authenticated, anon;
grant execute on function public.is_staff(uuid) to authenticated, anon;


-- ===== FILE: 0003_rls.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” Row Level Security
-- All sensitive writes go through the server (service role). These policies
-- are defence in depth for browser sessions and direct API access.
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.ticket_types enable row level security;
alter table public.orders enable row level security;
alter table public.seats enable row level security;
alter table public.attendees enable row level security;
alter table public.installments enable row level security;
alter table public.payments enable row level security;
alter table public.tickets enable row level security;
alter table public.check_ins enable row level security;
alter table public.email_logs enable row level security;
alter table public.webhook_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limit_hits enable row level security;

-- â”€â”€ Profiles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Profile updates happen through a server action so that the role column can
-- never be escalated by a browser session. No update policy is granted here.

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- â”€â”€ Events â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "events_public_read" on public.events;
create policy "events_public_read" on public.events
  for select to anon, authenticated using (status = 'published');

drop policy if exists "events_admin_all" on public.events;
create policy "events_admin_all" on public.events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- â”€â”€ Ticket categories â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "ticket_types_public_read" on public.ticket_types;
create policy "ticket_types_public_read" on public.ticket_types
  for select to anon, authenticated
  using (
    is_active
    and exists (
      select 1 from public.events e
      where e.id = event_id and e.status = 'published'
    )
  );

drop policy if exists "ticket_types_admin_all" on public.ticket_types;
create policy "ticket_types_admin_all" on public.ticket_types
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- â”€â”€ Orders â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "orders_select_own" on public.orders;
create policy "orders_select_own" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select" on public.orders
  for select to authenticated using (public.is_admin());

-- â”€â”€ Seats (aggregate availability is exposed by the server, not raw rows) â”€
drop policy if exists "seats_select_own" on public.seats;
create policy "seats_select_own" on public.seats
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "seats_admin_all" on public.seats;
create policy "seats_admin_all" on public.seats
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- â”€â”€ Attendees â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "attendees_select_own" on public.attendees;
create policy "attendees_select_own" on public.attendees
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "attendees_admin_select" on public.attendees;
create policy "attendees_admin_select" on public.attendees
  for select to authenticated using (public.is_admin());

-- â”€â”€ Installments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "installments_select_own" on public.installments;
create policy "installments_select_own" on public.installments
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "installments_admin_select" on public.installments;
create policy "installments_admin_select" on public.installments
  for select to authenticated using (public.is_admin());

-- â”€â”€ Payments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "payments_select_own" on public.payments;
create policy "payments_select_own" on public.payments
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "payments_admin_select" on public.payments;
create policy "payments_admin_select" on public.payments
  for select to authenticated using (public.is_admin());

-- â”€â”€ Tickets â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "tickets_select_own" on public.tickets;
create policy "tickets_select_own" on public.tickets
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "tickets_staff_select" on public.tickets;
create policy "tickets_staff_select" on public.tickets
  for select to authenticated using (public.is_staff());

drop policy if exists "tickets_admin_select" on public.tickets;
create policy "tickets_admin_select" on public.tickets
  for select to authenticated using (public.is_admin());

-- â”€â”€ Operational logs (admin only) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
drop policy if exists "check_ins_admin_select" on public.check_ins;
create policy "check_ins_admin_select" on public.check_ins
  for select to authenticated using (public.is_admin());

drop policy if exists "email_logs_admin_select" on public.email_logs;
create policy "email_logs_admin_select" on public.email_logs
  for select to authenticated using (public.is_admin());

drop policy if exists "webhook_events_admin_select" on public.webhook_events;
create policy "webhook_events_admin_select" on public.webhook_events
  for select to authenticated using (public.is_admin());

drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select" on public.audit_logs
  for select to authenticated using (public.is_admin());

-- rate_limit_hits intentionally has no policy: service role only.


-- ===== FILE: 0004_storage.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” public media bucket for hero/trailer video and archive
-- Uploads are signed server-side; only admins can mint those signatures.
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  262144000, -- 250 MB
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/avif',
    'video/mp4', 'video/webm', 'video/quicktime'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media_public_read" on storage.objects;
create policy "media_public_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'media');

drop policy if exists "media_admin_insert" on storage.objects;
create policy "media_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "media_admin_update" on storage.objects;
create policy "media_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "media_admin_delete" on storage.objects;
create policy "media_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());


-- ===== FILE: 0005_admin_metrics.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” admin dashboard aggregates
-- One round trip for the figures that matter at the door and in the books.
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

create or replace function public.admin_dashboard_metrics()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'gross_paid_kobo', coalesce(sum(amount_paid_kobo), 0),
    'refunded_kobo', coalesce(sum(amount_refunded_kobo), 0),
    'outstanding_kobo', coalesce(sum(
      case when status in ('pending', 'partially_paid')
        then greatest(0, total_amount_kobo - amount_paid_kobo) else 0 end
    ), 0),
    'refund_due_kobo', coalesce(sum(refund_due_kobo), 0),
    'orders_total', count(*),
    'orders_pending', count(*) filter (where status = 'pending'),
    'orders_partially_paid', count(*) filter (where status = 'partially_paid'),
    'orders_paid', count(*) filter (where status = 'paid'),
    'orders_closed', count(*) filter (where status in ('cancelled', 'expired')),
    'orders_refunded', count(*) filter (where status = 'refunded'),
    'tickets_issued', (select count(*) from public.tickets where status in ('issued', 'checked_in')),
    'tickets_checked_in', (select count(*) from public.tickets where status = 'checked_in'),
    'seats_sold', (select count(*) from public.seats where status = 'sold'),
    'seats_available', (select count(*) from public.seats where status = 'available'),
    'seats_reserved', (select count(*) from public.seats where status = 'reserved'),
    'installments_overdue', (select count(*) from public.installments where status = 'overdue'),
    'webhook_failures', (select count(*) from public.webhook_events where status = 'failed'),
    'email_failures', (select count(*) from public.email_logs
      where status = 'failed' and created_at > now() - interval '7 days')
  )
  from public.orders;
$$;

revoke all on function public.admin_dashboard_metrics() from public, anon, authenticated;
grant execute on function public.admin_dashboard_metrics() to service_role;


-- ===== FILE: 0006_paystack_shop_passes.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” Paystack payment-window passes
-- Apply after 0005. Supports customers who pay through the external
-- Paystack Shop payment windows and claim a QR admission pass by payment
-- reference. Payments are verified server-side before a pass is issued.
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€ Payment claims (one per Paystack transaction reference) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.shop_claims (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  provider_transaction_id text,
  window_id text not null,
  window_label text not null,
  full_name text not null,
  email text not null,
  phone text not null default '',
  amount_kobo bigint check (amount_kobo is null or amount_kobo > 0),
  currency text not null default 'NGN',
  channel text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  verification_source text,
  verified_at timestamptz,
  verified_by uuid references public.profiles(id) on delete set null,
  rejection_reason text,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists shop_claims_provider_txn_idx
  on public.shop_claims (provider_transaction_id)
  where provider_transaction_id is not null;
create index if not exists shop_claims_status_idx
  on public.shop_claims (status, created_at desc);
create index if not exists shop_claims_email_idx
  on public.shop_claims (lower(email));

-- â”€â”€ QR passes issued for verified claims â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.shop_passes (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.shop_claims(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_code text not null unique,
  qr_token text not null unique,
  attendee_name text not null,
  email text not null,
  phone text not null default '',
  category_label text not null,
  status text not null default 'issued' check (status in ('issued', 'checked_in', 'cancelled', 'refunded')),
  issued_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shop_passes_event_idx
  on public.shop_passes (event_id, created_at desc);
create index if not exists shop_passes_email_idx
  on public.shop_passes (lower(email));

-- â”€â”€ Door scans for payment-window passes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create table if not exists public.shop_pass_check_ins (
  id uuid primary key default gen_random_uuid(),
  pass_id uuid not null references public.shop_passes(id) on delete cascade,
  result text not null check (result in ('valid', 'already_checked_in', 'invalid', 'rejected')),
  scanned_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists shop_pass_check_ins_pass_idx
  on public.shop_pass_check_ins (pass_id, created_at desc);

drop trigger if exists set_updated_at on public.shop_claims;
create trigger set_updated_at before update on public.shop_claims
  for each row execute function public.touch_updated_at();
drop trigger if exists set_updated_at on public.shop_passes;
create trigger set_updated_at before update on public.shop_passes
  for each row execute function public.touch_updated_at();

-- â”€â”€ Row Level Security â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
alter table public.shop_claims enable row level security;
alter table public.shop_passes enable row level security;
alter table public.shop_pass_check_ins enable row level security;

drop policy if exists "shop_claims_admin_all" on public.shop_claims;
create policy "shop_claims_admin_all" on public.shop_claims
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "shop_passes_staff_select" on public.shop_passes;
create policy "shop_passes_staff_select" on public.shop_passes
  for select to authenticated using (public.is_staff());

drop policy if exists "shop_passes_admin_all" on public.shop_passes;
create policy "shop_passes_admin_all" on public.shop_passes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "shop_pass_check_ins_admin_select" on public.shop_pass_check_ins;
create policy "shop_pass_check_ins_admin_select" on public.shop_pass_check_ins
  for select to authenticated using (public.is_admin());

-- â”€â”€ Door check-in for payment-window passes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.check_in_shop_pass(
  p_code text,
  p_staff_id uuid,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pass public.shop_passes%rowtype;
  v_event public.events%rowtype;
  v_checked_by public.profiles%rowtype;
  v_code text;
  v_reason text;
begin
  v_code := trim(p_code);

  select * into v_pass from public.shop_passes
  where ticket_code = upper(v_code) or qr_token = lower(v_code)
  limit 1;

  if not found then
    return jsonb_build_object('result', 'invalid', 'reason', 'No ticket matches that code.');
  end if;

  select * into v_event from public.events where id = v_pass.event_id;
  select * into v_checked_by from public.profiles where id = p_staff_id;

  if v_pass.status = 'checked_in' then
    insert into public.shop_pass_check_ins (pass_id, result, scanned_by, note)
    values (v_pass.id, 'already_checked_in', p_staff_id, 'Repeat scan');
    return jsonb_build_object(
      'result', 'already_checked_in',
      'attendeeName', v_pass.attendee_name,
      'seatNumber', 'Open seating',
      'ticketCategory', v_pass.category_label,
      'ticketCode', v_pass.ticket_code,
      'ticketStatus', v_pass.status,
      'checkedInAt', v_pass.checked_in_at,
      'checkedInBy', (select full_name from public.profiles where id = v_pass.checked_in_by),
      'eventName', v_event.name,
      'eventDate', v_event.event_date
    );
  end if;

  if v_pass.status <> 'issued' then
    insert into public.shop_pass_check_ins (pass_id, result, scanned_by, note)
    values (v_pass.id, 'rejected', p_staff_id, 'Pass status: ' || v_pass.status::text);
    return jsonb_build_object(
      'result', 'rejected',
      'reason', 'This pass is ' || replace(v_pass.status::text, '_', ' ') || ' and cannot be admitted.',
      'attendeeName', v_pass.attendee_name,
      'ticketCode', v_pass.ticket_code
    );
  end if;

  if not p_force and (
    now() < v_event.event_date - interval '6 hours'
    or now() > v_event.event_date + interval '6 hours'
  ) then
    v_reason := 'Outside the check-in window for this event.';
    insert into public.shop_pass_check_ins (pass_id, result, scanned_by, note)
    values (v_pass.id, 'rejected', p_staff_id, v_reason);
    return jsonb_build_object(
      'result', 'rejected',
      'reason', v_reason,
      'attendeeName', v_pass.attendee_name,
      'ticketCode', v_pass.ticket_code
    );
  end if;

  update public.shop_passes
  set status = 'checked_in', checked_in_at = now(), checked_in_by = p_staff_id
  where id = v_pass.id and status = 'issued';

  if not found then
    return jsonb_build_object('result', 'already_checked_in', 'reason', 'Pass was checked in by another scanner.');
  end if;

  insert into public.shop_pass_check_ins (pass_id, result, scanned_by, note)
  values (v_pass.id, 'valid', p_staff_id, 'Admitted');

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (p_staff_id, 'shop_pass.checked_in', 'shop_pass', v_pass.id::text,
          jsonb_build_object('code', v_pass.ticket_code));

  return jsonb_build_object(
    'result', 'valid',
    'attendeeName', v_pass.attendee_name,
    'seatNumber', 'Open seating',
    'ticketCategory', v_pass.category_label,
    'ticketCode', v_pass.ticket_code,
    'ticketStatus', 'checked_in',
    'checkedInAt', now(),
    'checkedInBy', v_checked_by.full_name,
    'eventName', v_event.name,
    'eventDate', v_event.event_date
  );
end;
$$;

revoke all on function public.check_in_shop_pass(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.check_in_shop_pass(text, uuid, boolean) to service_role;

-- â”€â”€ Backfill existing events with the organiser's contact + payment links â”€
-- Only fills missing, empty or legacy starter values; admin edits are kept.
do $$
declare
  r record;
  v_content jsonb;
  v_contact jsonb;
  v_tickets jsonb;
  v_socials jsonb := '[{"label":"Instagram","url":"https://instagram.com/nfcsartgroup_fupre"}]'::jsonb;
  v_windows jsonb := '[
    {"id":"premium-seats","label":"Premium seats","description":"Pay for Premium seats in the secure Paystack payment window, then claim your QR pass.","url":"https://paystack.shop/pay/97xzeqbuxq"},
    {"id":"regular-seats","label":"Regular seats","description":"Pay for Regular seats in the secure Paystack payment window, then claim your QR pass.","url":"https://paystack.shop/pay/uakw7m25ue"}
  ]'::jsonb;
begin
  for r in select id, content from public.events loop
    v_content := case when jsonb_typeof(r.content) = 'object' then r.content else '{}'::jsonb end;

    v_contact := case when jsonb_typeof(v_content->'contact') = 'object' then v_content->'contact' else '{}'::jsonb end;
    if coalesce(v_contact->>'email', '') in ('', 'hello@artfiesta.example') then
      v_contact := jsonb_set(v_contact, '{email}', to_jsonb('nag.fupre@gmail.com'::text), true);
    end if;
    if v_contact->'socials' is null
       or jsonb_typeof(v_contact->'socials') <> 'array'
       or jsonb_array_length(v_contact->'socials') = 0 then
      v_contact := jsonb_set(v_contact, '{socials}', v_socials, true);
    end if;
    v_content := jsonb_set(v_content, '{contact}', v_contact, true);

    v_tickets := case when jsonb_typeof(v_content->'tickets') = 'object' then v_content->'tickets' else '{}'::jsonb end;
    if v_tickets->'paymentWindows' is null
       or jsonb_typeof(v_tickets->'paymentWindows') <> 'array'
       or jsonb_array_length(v_tickets->'paymentWindows') = 0 then
      v_tickets := jsonb_set(v_tickets, '{paymentWindows}', v_windows, true);
    end if;
    v_content := jsonb_set(v_content, '{tickets}', v_tickets, true);

    if v_content is distinct from r.content then
      update public.events set content = v_content where id = r.id;
    end if;
  end loop;
end $$;


-- ===== FILE: 0007_api_tickets_installments.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” API-first ticket categories, fixed installment
-- schedules, AF10 seat numbers and dashboard metrics.
-- Apply after 0006. Everything is stored in integer kobo.
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€ Category-level installment pricing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- `price_kobo` remains the full-payment price. When installment_total_kobo
-- and installment_count are set, the schedule is split evenly in integer
-- kobo with the rounding remainder placed in the final installment.
alter table public.ticket_types
  add column if not exists installment_total_kobo bigint,
  add column if not exists installment_count integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ticket_types_installment_total_check'
      and conrelid = 'public.ticket_types'::regclass
  ) then
    alter table public.ticket_types
      add constraint ticket_types_installment_total_check
      check (installment_total_kobo is null or installment_total_kobo > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'ticket_types_installment_pair_check'
      and conrelid = 'public.ticket_types'::regclass
  ) then
    alter table public.ticket_types
      add constraint ticket_types_installment_pair_check
      check (
        (installment_total_kobo is null and installment_count is null)
        or (
          installment_total_kobo is not null
          and installment_count between 2 and 12
        )
      );
  end if;
end $$;

-- â”€â”€ Seed the two real categories (idempotent; admin edits are preserved) â”€
insert into public.ticket_types (
  event_id, name, slug, price_kobo, installment_total_kobo, installment_count,
  capacity, description, benefits, is_active, sort_order
)
select
  e.id,
  v.name,
  v.slug,
  v.price_kobo,
  v.installment_total_kobo,
  v.installment_count,
  least(e.capacity, 500),
  v.description,
  v.benefits,
  true,
  v.sort_order
from public.events e
cross join (
  values
    (
      'Regular',
      'regular',
      500000::bigint,
      600000::bigint,
      2,
      'General admission with a reserved seat, personal QR pass and printable PDF ticket.',
      array['Reserved seat', 'Personal QR pass', 'Printable PDF ticket']::text[],
      10
    ),
    (
      'Premium',
      'premium',
      1000000::bigint,
      1150000::bigint,
      3,
      'Premium admission with a reserved seat, personal QR pass and printable PDF ticket.',
      array['Premium seating', 'Reserved seat', 'Personal QR pass', 'Printable PDF ticket']::text[],
      20
    )
) as v(
  name, slug, price_kobo, installment_total_kobo, installment_count,
  description, benefits, sort_order
)
where e.slug = 'art-fiesta-at-10'
on conflict (event_id, slug) do nothing;

-- The public box office now sells through the built-in Paystack API checkout,
-- so retire the legacy external payment-window links from stored content.
update public.events
set content = jsonb_set(content, '{tickets,paymentWindows}', '[]'::jsonb, true)
where jsonb_typeof(content->'tickets') = 'object'
  and jsonb_typeof(content->'tickets'->'paymentWindows') = 'array'
  and jsonb_array_length(content->'tickets'->'paymentWindows') > 0;

-- â”€â”€ AF10-001 style seat numbers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.generate_event_seats(p_event_id uuid, p_capacity integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row integer;
  v_seat integer;
  v_count integer := 0;
  v_row_label text;
  v_code text;
begin
  if p_capacity < 1 or p_capacity > 650 then
    raise exception 'CAPACITY_OUT_OF_RANGE';
  end if;

  for v_row in 1..ceil(p_capacity / 25.0)::integer loop
    v_row_label := chr(64 + v_row);
    for v_seat in 1..25 loop
      exit when v_count >= p_capacity;
      v_code := 'AF10-' || lpad((((v_row - 1) * 25) + v_seat)::text, 3, '0');
      insert into public.seats (event_id, row_label, seat_number, code)
      values (p_event_id, v_row_label, v_seat, v_code)
      on conflict (event_id, row_label, seat_number) do nothing;
      v_count := v_count + 1;
    end loop;
    exit when v_count >= p_capacity;
  end loop;

  return v_count;
end;
$$;

with numbered as (
  select
    id,
    'AF10-' || lpad((((ascii(upper(row_label)) - 64) - 1) * 25 + seat_number)::text, 3, '0') as new_code
  from public.seats
  where row_label ~ '^[A-Za-z]$'
    and seat_number between 1 and 25
    and code !~ '^AF10-[0-9]{3}$'
)
update public.seats s
set code = n.new_code
from numbered n
where s.id = n.id;

-- â”€â”€ Atomic order creation with category installment schedule â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.create_ticket_order(
  p_user_id uuid,
  p_event_id uuid,
  p_ticket_type_id uuid,
  p_quantity integer,
  p_plan public.plan_type,
  p_attendees jsonb,
  p_installments jsonb,
  p_reference text,
  p_reservation_minutes integer default 30
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_type public.ticket_types%rowtype;
  v_order public.orders%rowtype;
  v_total bigint;
  v_unit_price bigint;
  v_expiry timestamptz;
  v_seat_ids uuid[];
  v_attendee jsonb;
  v_inst jsonb;
  v_count integer;
  v_seq_count integer;
  v_sum bigint;
  v_due date;
  v_max_due date;
  v_i integer;
  v_qty_booked bigint;
  v_available integer;
  v_inst_count integer;
  v_inst_base bigint;
  v_inst_last bigint;
  v_inst_expected bigint;
begin
  if p_quantity < 1 or p_quantity > 8 then
    raise exception 'ORDER_QUANTITY';
  end if;
  if jsonb_typeof(p_attendees) <> 'array' or jsonb_array_length(p_attendees) <> p_quantity then
    raise exception 'ATTENDEE_COUNT';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if v_event.status <> 'published' then raise exception 'EVENT_NOT_ON_SALE'; end if;

  select * into v_type
  from public.ticket_types
  where id = p_ticket_type_id and event_id = p_event_id
  for update;
  if not found then raise exception 'TICKET_TYPE_NOT_FOUND'; end if;
  if not v_type.is_active then raise exception 'TICKET_TYPE_INACTIVE'; end if;

  if p_plan = 'installment' then
    if not v_event.installments_enabled then
      raise exception 'INSTALLMENTS_DISABLED';
    end if;
    if v_type.installment_total_kobo is null
       or v_type.installment_count is null
       or v_type.installment_count < 2
       or v_type.installment_count > 12 then
      raise exception 'INSTALLMENTS_UNAVAILABLE';
    end if;
    v_unit_price := v_type.installment_total_kobo;
    v_inst_count := v_type.installment_count;
  else
    v_unit_price := v_type.price_kobo;
    v_inst_count := 0;
  end if;

  v_total := v_unit_price * p_quantity;
  if v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select coalesce(sum(quantity), 0) into v_qty_booked
  from public.orders
  where ticket_type_id = p_ticket_type_id
    and status in ('pending', 'partially_paid', 'paid');
  if v_qty_booked + p_quantity > v_type.capacity or v_qty_booked + p_quantity > v_event.capacity then
    raise exception 'SOLD_OUT';
  end if;

  select count(*) into v_available
  from public.seats
  where event_id = p_event_id and status = 'available';
  if v_available < p_quantity then raise exception 'SEATS_UNAVAILABLE'; end if;

  v_expiry := now() + make_interval(mins => greatest(5, coalesce(p_reservation_minutes, v_event.reservation_minutes)));

  insert into public.orders (
    reference, user_id, event_id, ticket_type_id, quantity, total_amount_kobo,
    status, payment_plan, reservation_expires_at
  ) values (
    p_reference, p_user_id, p_event_id, p_ticket_type_id, p_quantity, v_total,
    'pending', p_plan, v_expiry
  ) returning * into v_order;

  select array_agg(id order by row_label, seat_number) into v_seat_ids
  from (
    select id, row_label, seat_number
    from public.seats
    where event_id = p_event_id and status = 'available'
    order by row_label, seat_number
    limit p_quantity
    for update skip locked
  ) locked_seats;

  if coalesce(array_length(v_seat_ids, 1), 0) <> p_quantity then
    raise exception 'SEATS_UNAVAILABLE';
  end if;

  for v_i in 1..p_quantity loop
    v_attendee := p_attendees -> (v_i - 1);
    if coalesce(trim(v_attendee ->> 'full_name'), '') = ''
       or coalesce(trim(v_attendee ->> 'email'), '') = '' then
      raise exception 'ATTENDEE_DETAILS';
    end if;
    insert into public.attendees (
      order_id, event_id, ticket_type_id, full_name, email, phone, seat_id, unit_price_kobo
    ) values (
      v_order.id, p_event_id, p_ticket_type_id,
      trim(v_attendee ->> 'full_name'),
      lower(trim(v_attendee ->> 'email')),
      coalesce(trim(v_attendee ->> 'phone'), ''),
      v_seat_ids[v_i],
      v_unit_price
    );
  end loop;

  update public.seats
  set status = 'reserved', order_id = v_order.id, reserved_until = v_expiry
  where id = any(v_seat_ids);

  if p_plan = 'installment' then
    if p_installments is null or jsonb_typeof(p_installments) <> 'array' then
      raise exception 'INSTALLMENTS_REQUIRED';
    end if;

    select
      count(*),
      count(distinct (value ->> 'sequence')::integer)
    into v_count, v_seq_count
    from jsonb_array_elements(p_installments);

    if v_count <> v_inst_count or v_seq_count <> v_inst_count then
      raise exception 'INSTALLMENT_COUNT';
    end if;

    select sum((value ->> 'amount_due_kobo')::bigint) into v_sum
    from jsonb_array_elements(p_installments);
    if v_sum is distinct from v_total then raise exception 'INSTALLMENT_TOTAL'; end if;

    v_inst_base := v_total / v_inst_count;
    v_inst_last := v_total - v_inst_base * (v_inst_count - 1);
    if v_inst_base <= 0 then raise exception 'INSTALLMENT_INVALID'; end if;

    v_max_due := (v_event.event_date - make_interval(days => v_event.installment_final_due_days_before))::date;

    for v_inst in select value from jsonb_array_elements(p_installments) loop
      v_i := coalesce((v_inst ->> 'sequence')::integer, 0);
      v_sum := (v_inst ->> 'amount_due_kobo')::bigint;
      v_due := (v_inst ->> 'due_date')::date;
      if v_i < 1 or v_i > v_inst_count or v_sum <= 0 then
        raise exception 'INSTALLMENT_INVALID';
      end if;
      v_inst_expected := case when v_i = v_inst_count then v_inst_last else v_inst_base end;
      if v_sum <> v_inst_expected then
        raise exception 'INSTALLMENT_AMOUNT_INVALID';
      end if;
      if v_due < current_date then raise exception 'INSTALLMENT_PAST_DUE'; end if;
      if v_due > v_max_due then raise exception 'INSTALLMENT_DUE_AFTER_CUTOFF'; end if;
      insert into public.installments (order_id, sequence, amount_due_kobo, due_date)
      values (v_order.id, v_i, v_sum, v_due);
    end loop;
  elsif p_installments is not null and jsonb_array_length(p_installments) > 0 then
    raise exception 'UNEXPECTED_INSTALLMENTS';
  end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (
    p_user_id, 'order.created', 'order', v_order.id::text,
    jsonb_build_object(
      'ticket_type_id', p_ticket_type_id,
      'quantity', p_quantity,
      'plan', p_plan,
      'total_kobo', v_total
    )
  );

  return v_order;
end;
$$;

-- â”€â”€ Ticket issuance with AF10-XXXX-XXXX codes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.issue_tickets_for_order(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_attendee public.attendees%rowtype;
  v_code text;
  v_hex text;
  v_token text;
  v_issued integer := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status in ('cancelled', 'expired', 'refunded') then
    raise exception 'ORDER_CLOSED';
  end if;
  if v_order.amount_paid_kobo < v_order.total_amount_kobo then
    raise exception 'ORDER_NOT_FULLY_PAID';
  end if;

  update public.orders
  set status = 'paid', paid_at = coalesce(paid_at, now()), reservation_expires_at = null
  where id = p_order_id;

  for v_attendee in
    select a.* from public.attendees a
    where a.order_id = p_order_id
      and not exists (select 1 from public.tickets t where t.attendee_id = a.id)
  loop
    loop
      -- gen_random_uuid() is built into Postgres 13+ and needs no extension schema.
      v_hex := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      v_code := 'AF10-' || substr(v_hex, 1, 4) || '-' || substr(v_hex, 5, 4);
      exit when not exists (select 1 from public.tickets where ticket_code = v_code);
    end loop;
    v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

    insert into public.tickets (
      attendee_id, order_id, event_id, ticket_type_id, seat_id,
      ticket_code, qr_token, status, issued_at
    ) values (
      v_attendee.id, p_order_id, v_order.event_id, v_attendee.ticket_type_id,
      v_attendee.seat_id, v_code, v_token, 'issued', now()
    );

    update public.seats
    set status = 'sold', reserved_until = null
    where id = v_attendee.seat_id;

    v_issued := v_issued + 1;
  end loop;

  return v_issued;
end;
$$;

-- â”€â”€ Dashboard metrics with category and payment-plan breakdown â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create or replace function public.admin_dashboard_metrics()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'gross_paid_kobo', coalesce(sum(amount_paid_kobo), 0),
    'refunded_kobo', coalesce(sum(amount_refunded_kobo), 0),
    'outstanding_kobo', coalesce(sum(
      case when status in ('pending', 'partially_paid')
        then greatest(0, total_amount_kobo - amount_paid_kobo) else 0 end
    ), 0),
    'refund_due_kobo', coalesce(sum(refund_due_kobo), 0),
    'orders_total', count(*),
    'orders_pending', count(*) filter (where status = 'pending'),
    'orders_partially_paid', count(*) filter (where status = 'partially_paid'),
    'orders_paid', count(*) filter (where status = 'paid'),
    'orders_closed', count(*) filter (where status in ('cancelled', 'expired')),
    'orders_refunded', count(*) filter (where status = 'refunded'),
    'full_payments', (select count(*) from public.orders where payment_plan = 'full' and status = 'paid'),
    'partial_payments', (select count(*) from public.orders where status = 'partially_paid'),
    'tickets_issued', (select count(*) from public.tickets where status in ('issued', 'checked_in')),
    'tickets_sold', (select count(*) from public.tickets where status in ('issued', 'checked_in')),
    'tickets_checked_in', (select count(*) from public.tickets where status = 'checked_in'),
    'regular_tickets_sold', (
      select count(*) from public.tickets t
      join public.ticket_types tt on tt.id = t.ticket_type_id
      where tt.slug = 'regular' and t.status in ('issued', 'checked_in')
    ),
    'premium_tickets_sold', (
      select count(*) from public.tickets t
      join public.ticket_types tt on tt.id = t.ticket_type_id
      where tt.slug = 'premium' and t.status in ('issued', 'checked_in')
    ),
    'registered_attendees', (select count(*) from public.profiles),
    'failed_payments', (select count(*) from public.payments where status = 'failed'),
    'pending_payments', (select count(*) from public.payments where status = 'pending'),
    'seats_sold', (select count(*) from public.seats where status = 'sold'),
    'seats_available', (select count(*) from public.seats where status = 'available'),
    'seats_reserved', (select count(*) from public.seats where status = 'reserved'),
    'installments_overdue', (select count(*) from public.installments where status = 'overdue'),
    'webhook_failures', (select count(*) from public.webhook_events where status = 'failed'),
    'email_failures', (select count(*) from public.email_logs
      where status = 'failed' and created_at > now() - interval '7 days')
  )
  from public.orders;
$$;

revoke all on function public.admin_dashboard_metrics() from public, anon, authenticated;
grant execute on function public.admin_dashboard_metrics() to service_role;


-- ===== FILE: 0008_role_grants.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” explicit Data API role grants
-- Some Supabase projects no longer inherit broad default table grants in
-- `public`. RLS still enforces row access; these grants let PostgREST reach
-- the tables for the service role (server) and the anon/authenticated roles
-- (public reads only, as permitted by the RLS policies in 0003/0006).
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

grant usage on schema public to anon, authenticated, service_role;

-- Server-side role: full access to tables, sequences and functions in public.
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Browser roles: read access through RLS only. No browser write grants.
grant select on all tables in schema public to anon, authenticated;

-- Future tables/functions created by this role inherit the same setup.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
alter default privileges in schema public grant select on tables to anon, authenticated;


-- ===== FILE: 0009_fix_ticket_random_source.sql =====
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ART FIESTA AT 10 â€” portable ticket random source
-- Supabase installs pgcrypto in the `extensions` schema, so an unqualified
-- gen_random_bytes() call from a function with `search_path = public` fails.
-- Recreate issue_tickets_for_order using Postgres' built-in gen_random_uuid().
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

create or replace function public.issue_tickets_for_order(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_attendee public.attendees%rowtype;
  v_code text;
  v_hex text;
  v_token text;
  v_issued integer := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status in ('cancelled', 'expired', 'refunded') then
    raise exception 'ORDER_CLOSED';
  end if;
  if v_order.amount_paid_kobo < v_order.total_amount_kobo then
    raise exception 'ORDER_NOT_FULLY_PAID';
  end if;

  update public.orders
  set status = 'paid', paid_at = coalesce(paid_at, now()), reservation_expires_at = null
  where id = p_order_id;

  for v_attendee in
    select a.* from public.attendees a
    where a.order_id = p_order_id
      and not exists (select 1 from public.tickets t where t.attendee_id = a.id)
  loop
    loop
      v_hex := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      v_code := 'AF10-' || substr(v_hex, 1, 4) || '-' || substr(v_hex, 5, 4);
      exit when not exists (select 1 from public.tickets where ticket_code = v_code);
    end loop;
    v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

    insert into public.tickets (
      attendee_id, order_id, event_id, ticket_type_id, seat_id,
      ticket_code, qr_token, status, issued_at
    ) values (
      v_attendee.id, p_order_id, v_order.event_id, v_attendee.ticket_type_id,
      v_attendee.seat_id, v_code, v_token, 'issued', now()
    );

    update public.seats
    set status = 'sold', reserved_until = null
    where id = v_attendee.seat_id;

    v_issued := v_issued + 1;
  end loop;

  return v_issued;
end;
$$;

grant execute on function public.issue_tickets_for_order(uuid) to service_role;


-- ===== FILE: 0010_fix_release_expired_reservations_lock.sql =====
-- 0010 â€” fix release_expired_reservations()
--
-- PostgreSQL rejects SELECT ... FOR UPDATE when the query contains an aggregate.
-- The plan-cancellation loop joined a max(due_date) lateral while locking orders,
-- so every maintenance run failed with:
--   "FOR UPDATE is not allowed with aggregate functions"
-- Lock the candidate orders first, then inspect each schedule row by row.
-- Same signature, same return shape, same grants.

create or replace function public.release_expired_reservations()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_final date;
  v_grace integer;
  v_expired integer := 0;
  v_cancelled integer := 0;
  v_overdue integer := 0;
begin
  -- Orders that never completed the first payment within the reservation window.
  for v_order in
    select * from public.orders
    where status = 'pending'
      and reservation_expires_at is not null
      and reservation_expires_at < now()
    for update skip locked
  loop
    update public.orders
    set status = 'expired',
        cancel_reason = coalesce(cancel_reason, 'Reservation expired before payment'),
        refund_due_kobo = amount_paid_kobo,
        reservation_expires_at = null
    where id = v_order.id;
    update public.seats
    set status = 'available', order_id = null, reserved_until = null
    where order_id = v_order.id and status = 'reserved';
    update public.installments set status = 'cancelled'
    where order_id = v_order.id and status in ('pending', 'overdue');
    update public.payments set status = 'abandoned'
    where order_id = v_order.id and status = 'pending';
    v_expired := v_expired + 1;
  end loop;

  -- Mark missed installments as overdue.
  update public.installments i
  set status = 'overdue'
  from public.orders o
  where i.order_id = o.id
    and i.status = 'pending'
    and i.due_date < current_date
    and o.status in ('pending', 'partially_paid');
  get diagnostics v_overdue = row_count;

  -- Plans past their final due date plus grace are cancelled. Money already
  -- paid is preserved in refund_due_kobo for the organiser to return.
  for v_order in
    select *
    from public.orders
    where status in ('pending', 'partially_paid')
      and payment_plan = 'installment'
      and amount_paid_kobo < total_amount_kobo
    order by created_at
    for update skip locked
  loop
    select max(due_date) into v_final
    from public.installments
    where order_id = v_order.id;

    select installment_grace_days into v_grace
    from public.events
    where id = v_order.event_id;

    continue when v_final is null
      or (v_final + coalesce(v_grace, 0)) >= current_date;

    update public.orders
    set status = 'cancelled',
        cancel_reason = coalesce(cancel_reason, 'Installment plan past final due date and grace period'),
        refund_due_kobo = amount_paid_kobo,
        reservation_expires_at = null
    where id = v_order.id;
    update public.seats
    set status = 'available', order_id = null, reserved_until = null
    where order_id = v_order.id and status = 'reserved';
    update public.installments set status = 'cancelled'
    where order_id = v_order.id and status in ('pending', 'overdue');
    update public.payments set status = 'abandoned'
    where order_id = v_order.id and status = 'pending';
    insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
    values (null, 'order.plan_cancelled', 'order', v_order.id::text,
            jsonb_build_object('paid_kobo', v_order.amount_paid_kobo));
    v_cancelled := v_cancelled + 1;
  end loop;

  -- Housekeeping
  update public.payments set status = 'abandoned'
  where status = 'pending' and created_at < now() - interval '24 hours';
  delete from public.rate_limit_hits where window_start < now() - interval '2 days';

  return jsonb_build_object(
    'expired_orders', v_expired,
    'cancelled_plans', v_cancelled,
    'overdue_installments', v_overdue
  );
end;
$$;

-- ===== FILE: 0011_fix_seat_reuse_after_release.sql =====
-- 0011 — let released seats be booked again
--
-- attendees.seat_id and tickets.seat_id were UNIQUE. Expired, cancelled and
-- fully refunded orders keep their attendee/ticket rows for history while the
-- sweep or cancel_order() releases the seat row back to 'available'. The next
-- create_ticket_order() then tried to reuse that seat and failed with:
--   duplicate key value violates unique constraint "attendees_seat_id_key"
-- which blocked checkout as soon as the lowest-numbered seat had ever been
-- released. A rebooked refunded seat later failed at ticket issuance on
-- tickets_seat_id_key.
--
-- Seat exclusivity is already enforced by the seat row itself:
--   * create_ticket_order() only allocates seats with status = 'available'
--     under FOR UPDATE, then marks them 'reserved';
--   * issue_tickets_for_order() marks a paid seat 'sold'.
-- Keep a plain index on attendees(seat_id) for lookups, and keep tickets unique
-- per seat only while a ticket is live (issued / checked_in).

alter table public.attendees drop constraint if exists attendees_seat_id_key;
create index if not exists attendees_seat_idx on public.attendees (seat_id);

alter table public.tickets drop constraint if exists tickets_seat_id_key;
create unique index if not exists tickets_live_seat_idx
  on public.tickets (seat_id)
  where status in ('issued', 'checked_in');

-- ===== FILE: 0012_door_verification_stats.sql =====
-- 0012 — door verification: open check-in and live house stats
--
-- 1) check_in_ticket(): remove the "-6h/+6h around event_date" gate so ushers
--    can verify passes at the door at any time (including dry runs and the
--    early queue). Duplicate scans, invalid codes and non-live tickets are
--    still rejected and recorded in check_ins.
-- 2) event_door_stats(): live house count for the scanner and dashboard:
--    admitted passes, seats left (capacity - admitted) and seat inventory.

create or replace function public.check_in_ticket(
  p_code text,
  p_staff_id uuid,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.tickets%rowtype;
  v_attendee public.attendees%rowtype;
  v_seat public.seats%rowtype;
  v_type public.ticket_types%rowtype;
  v_event public.events%rowtype;
  v_checked_by public.profiles%rowtype;
  v_code text;
begin
  v_code := trim(p_code);

  select * into v_ticket from public.tickets
  where ticket_code = upper(v_code) or qr_token = lower(v_code)
  limit 1;

  if not found then
    return jsonb_build_object('result', 'invalid', 'reason', 'No ticket matches that code.');
  end if;

  select * into v_attendee from public.attendees where id = v_ticket.attendee_id;
  select * into v_seat from public.seats where id = v_ticket.seat_id;
  select * into v_type from public.ticket_types where id = v_ticket.ticket_type_id;
  select * into v_event from public.events where id = v_ticket.event_id;
  select * into v_checked_by from public.profiles where id = p_staff_id;

  if v_ticket.status = 'checked_in' then
    insert into public.check_ins (ticket_id, result, scanned_by, note)
    values (v_ticket.id, 'already_checked_in', p_staff_id, 'Repeat scan');
    return jsonb_build_object(
      'result', 'already_checked_in',
      'reason', 'This pass was already scanned. Seat ' || coalesce(v_seat.code, '—') || ' is already admitted.',
      'attendeeName', v_attendee.full_name,
      'seatNumber', v_seat.code,
      'ticketCategory', v_type.name,
      'ticketCode', v_ticket.ticket_code,
      'ticketStatus', v_ticket.status,
      'checkedInAt', v_ticket.checked_in_at,
      'checkedInBy', (select full_name from public.profiles where id = v_ticket.checked_in_by),
      'eventName', v_event.name,
      'eventDate', v_event.event_date
    );
  end if;

  if v_ticket.status <> 'issued' then
    insert into public.check_ins (ticket_id, result, scanned_by, note)
    values (v_ticket.id, 'rejected', p_staff_id, 'Ticket status: ' || v_ticket.status::text);
    return jsonb_build_object(
      'result', 'rejected',
      'reason', 'This ticket is ' || replace(v_ticket.status::text, '_', ' ') || ' and cannot be admitted.',
      'attendeeName', v_attendee.full_name,
      'seatNumber', v_seat.code,
      'ticketCategory', v_type.name,
      'ticketCode', v_ticket.ticket_code
    );
  end if;

  update public.tickets
  set status = 'checked_in', checked_in_at = now(), checked_in_by = p_staff_id
  where id = v_ticket.id and status = 'issued';

  if not found then
    return jsonb_build_object('result', 'already_checked_in', 'reason', 'Ticket was checked in by another scanner.');
  end if;

  insert into public.check_ins (ticket_id, result, scanned_by, note)
  values (v_ticket.id, 'valid', p_staff_id, 'Admitted');

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (p_staff_id, 'ticket.checked_in', 'ticket', v_ticket.id::text,
          jsonb_build_object('code', v_ticket.ticket_code));

  return jsonb_build_object(
    'result', 'valid',
    'attendeeName', v_attendee.full_name,
    'seatNumber', v_seat.code,
    'ticketCategory', v_type.name,
    'ticketCode', v_ticket.ticket_code,
    'ticketStatus', 'checked_in',
    'checkedInAt', now(),
    'checkedInBy', v_checked_by.full_name,
    'eventName', v_event.name,
    'eventDate', v_event.event_date
  );
end;
$$;

-- Live door stats: admitted count and seats left for the event. Pass null to
-- use the active published event, or an explicit event id.
create or replace function public.event_door_stats(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with ev as (
    select id, name, capacity
    from public.events
    where (p_event_id is not null and id = p_event_id)
       or (p_event_id is null and status = 'published')
    order by (p_event_id is not null) desc, event_date
    limit 1
  ),
  counts as (
    select
      ev.id,
      ev.name,
      ev.capacity,
      (select count(*) from public.tickets t where t.event_id = ev.id and t.status = 'checked_in')::int as tickets_admitted,
      (select count(*) from public.shop_passes sp where sp.event_id = ev.id and sp.status = 'checked_in')::int as passes_admitted,
      (select count(*) from public.tickets t where t.event_id = ev.id and t.status in ('issued', 'checked_in'))::int as tickets_issued,
      (select count(*) from public.seats s where s.event_id = ev.id and s.status = 'available')::int as seats_available,
      (select count(*) from public.seats s where s.event_id = ev.id and s.status = 'sold')::int as seats_sold,
      (select count(*) from public.seats s where s.event_id = ev.id and s.status = 'reserved')::int as seats_reserved
    from ev
  )
  select jsonb_build_object(
    'eventId', id,
    'eventName', name,
    'capacity', capacity,
    'admitted', tickets_admitted + passes_admitted,
    'ticketsAdmitted', tickets_admitted,
    'passesAdmitted', passes_admitted,
    'ticketsIssued', tickets_issued,
    'seatsLeft', greatest(capacity - (tickets_admitted + passes_admitted), 0),
    'seatsAvailable', seats_available,
    'seatsSold', seats_sold,
    'seatsReserved', seats_reserved
  )
  from counts;
$$;

revoke all on function public.event_door_stats(uuid) from public, anon, authenticated;
grant execute on function public.event_door_stats(uuid) to service_role;

-- ===== FILE: 0013_event_time_venue.sql =====
-- 0013 — event starts at 1:00 pm; venue and address left unannounced
--
-- The tenth edition begins at 1:00 pm WAT (13:00). The venue and street
-- address are not confirmed yet, so the seed row is cleared — the public site,
-- passes, PDFs and emails show "Venue to be announced" / "Address to be
-- announced" instead of inventing a location.

update public.events
set event_date = '2027-05-22T13:00:00+01:00',
    venue = '',
    address = ''
where slug = 'art-fiesta-at-10';

-- ===== FILE: 0014_restore_fupre_address.sql =====
-- 0014 — restore the FUPRE address
--
-- The event address is FUPRE, Effurun. The specific venue stays blank until it
-- is confirmed, so the site announces "Venue to be announced" but shows the
-- FUPRE address, footer line, passes, PDFs, emails and directions again.

update public.events
set address = 'FUPRE, Effurun'
where slug = 'art-fiesta-at-10';
