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
