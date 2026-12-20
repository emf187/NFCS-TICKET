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
