-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — portable ticket random source
-- Supabase installs pgcrypto in the `extensions` schema, so an unqualified
-- gen_random_bytes() call from a function with `search_path = public` fails.
-- Recreate issue_tickets_for_order using Postgres' built-in gen_random_uuid().
-- ═══════════════════════════════════════════════════════════════════════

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
