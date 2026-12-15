-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — core schema
-- Run in the Supabase SQL editor, or with `supabase db push`.
-- All money is stored as integer kobo (₦1 = 100 kobo).
-- ═══════════════════════════════════════════════════════════════════════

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

-- ── Profiles ────────────────────────────────────────────────────────────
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

-- ── Events ──────────────────────────────────────────────────────────────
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

-- ── Ticket categories (created by the administrator, never seeded) ─────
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

-- ── Orders ──────────────────────────────────────────────────────────────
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

-- ── Seats ───────────────────────────────────────────────────────────────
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

-- ── Attendees ───────────────────────────────────────────────────────────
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

-- ── Installments ────────────────────────────────────────────────────────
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

-- ── Payments ────────────────────────────────────────────────────────────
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

-- ── Tickets (issued only when an order is fully paid) ──────────────────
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

-- ── Check-ins ───────────────────────────────────────────────────────────
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  result text not null check (result in ('valid', 'already_checked_in', 'invalid', 'rejected')),
  scanned_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists check_ins_ticket_idx on public.check_ins (ticket_id, created_at desc);

-- ── Email log ───────────────────────────────────────────────────────────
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

-- ── Webhook inbox (idempotency) ─────────────────────────────────────────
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

-- ── Audit log ───────────────────────────────────────────────────────────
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

-- ── Rate limits (used by server actions / API routes) ──────────────────
create table if not exists public.rate_limit_hits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, window_start)
);

-- ── Seed event ──────────────────────────────────────────────────────────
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
