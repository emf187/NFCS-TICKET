-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — Paystack payment-window passes
-- Apply after 0005. Supports customers who pay through the external
-- Paystack Shop payment windows and claim a QR admission pass by payment
-- reference. Payments are verified server-side before a pass is issued.
-- ═══════════════════════════════════════════════════════════════════════

-- ── Payment claims (one per Paystack transaction reference) ────────────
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

-- ── QR passes issued for verified claims ───────────────────────────────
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

-- ── Door scans for payment-window passes ───────────────────────────────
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

-- ── Row Level Security ─────────────────────────────────────────────────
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

-- ── Door check-in for payment-window passes ────────────────────────────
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

-- ── Backfill existing events with the organiser's contact + payment links ─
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
