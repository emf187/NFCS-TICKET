-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — Row Level Security
-- All sensitive writes go through the server (service role). These policies
-- are defence in depth for browser sessions and direct API access.
-- ═══════════════════════════════════════════════════════════════════════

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

-- ── Profiles ────────────────────────────────────────────────────────────
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Profile updates happen through a server action so that the role column can
-- never be escalated by a browser session. No update policy is granted here.

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Events ──────────────────────────────────────────────────────────────
drop policy if exists "events_public_read" on public.events;
create policy "events_public_read" on public.events
  for select to anon, authenticated using (status = 'published');

drop policy if exists "events_admin_all" on public.events;
create policy "events_admin_all" on public.events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Ticket categories ───────────────────────────────────────────────────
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

-- ── Orders ──────────────────────────────────────────────────────────────
drop policy if exists "orders_select_own" on public.orders;
create policy "orders_select_own" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select" on public.orders
  for select to authenticated using (public.is_admin());

-- ── Seats (aggregate availability is exposed by the server, not raw rows) ─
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

-- ── Attendees ───────────────────────────────────────────────────────────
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

-- ── Installments ────────────────────────────────────────────────────────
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

-- ── Payments ────────────────────────────────────────────────────────────
drop policy if exists "payments_select_own" on public.payments;
create policy "payments_select_own" on public.payments
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "payments_admin_select" on public.payments;
create policy "payments_admin_select" on public.payments
  for select to authenticated using (public.is_admin());

-- ── Tickets ─────────────────────────────────────────────────────────────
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

-- ── Operational logs (admin only) ──────────────────────────────────────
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
