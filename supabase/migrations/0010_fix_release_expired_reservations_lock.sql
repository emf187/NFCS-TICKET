-- 0010 — fix release_expired_reservations()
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
