-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — functions, triggers and transactional RPCs
-- ═══════════════════════════════════════════════════════════════════════

-- ── Utility triggers ────────────────────────────────────────────────────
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

-- ── Profile bootstrap ───────────────────────────────────────────────────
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

-- ── Roles ───────────────────────────────────────────────────────────────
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

-- ── Seat generation ─────────────────────────────────────────────────────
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

-- ── Atomic order creation + seat allocation ─────────────────────────────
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

-- ── Ticket issuance (only reached when total has been paid) ─────────────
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

-- ── Apply a verified payment (idempotent) ───────────────────────────────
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
        cancel_reason = coalesce(cancel_reason, 'Payment received after order closed — refund required')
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

-- ── Refunds and cancellations ───────────────────────────────────────────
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

-- ── Maintenance: expiry, overdue plans, pending payments ───────────────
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

-- ── Door check-in ───────────────────────────────────────────────────────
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

-- ── Rate limiting ───────────────────────────────────────────────────────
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

-- ── Permissions ─────────────────────────────────────────────────────────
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
