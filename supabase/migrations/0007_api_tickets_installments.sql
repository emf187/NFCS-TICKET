-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — API-first ticket categories, fixed installment
-- schedules, AF10 seat numbers and dashboard metrics.
-- Apply after 0006. Everything is stored in integer kobo.
-- ═══════════════════════════════════════════════════════════════════════

-- ── Category-level installment pricing ─────────────────────────────────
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

-- ── Seed the two real categories (idempotent; admin edits are preserved) ─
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

-- ── AF10-001 style seat numbers ────────────────────────────────────────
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

-- ── Atomic order creation with category installment schedule ────────────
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

-- ── Ticket issuance with AF10-XXXX-XXXX codes ───────────────────────────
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

-- ── Dashboard metrics with category and payment-plan breakdown ──────────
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
