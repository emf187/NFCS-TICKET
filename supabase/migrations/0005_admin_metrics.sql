-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — admin dashboard aggregates
-- One round trip for the figures that matter at the door and in the books.
-- ═══════════════════════════════════════════════════════════════════════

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
