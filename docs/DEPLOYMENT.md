# Deployment guide

Target: **Vercel** for the Next.js app, **Supabase** for Postgres/Auth/Storage, **Paystack** for payments and **Resend** for email.

## 1. Prerequisites

- Node.js 20.9 or newer
- A Supabase project (free tier is enough to start)
- Paystack account with API keys
- Resend account with a verified sender domain
- Vercel account connected to the repository

## 2. Apply the database migrations

Run the files in `supabase/migrations/` **in numeric order**:

1. `0001_schema.sql` â€” tables, enums, indexes, seed event
2. `0002_functions.sql` â€” seat allocation, orders, payments, refunds, check-in, rate limits
3. `0003_rls.sql` â€” row level security policies
4. `0004_storage.sql` â€” public `media` bucket and admin-only write policies
5. `0005_admin_metrics.sql` â€” admin dashboard aggregate RPC
6. `0006_paystack_shop_passes.sql` â€” legacy payment-window claims, QR passes, door check-in and the organiserâ€™s contact defaults
7. `0007_api_tickets_installments.sql` â€” Regular/Premium categories, fixed kobo installment terms, AF10 seat numbers, API-first checkout cleanup and expanded admin metrics
8. `0008_role_grants.sql` â€” explicit Data API grants for `service_role` (server) and RLS-limited public reads for `anon`/`authenticated`
9. `0009_fix_ticket_random_source.sql` â€” makes ticket code/QR generation independent of where Supabase installs the `pgcrypto` extension schema
10. `0010_fix_release_expired_reservations_lock.sql` â€” fixes the maintenance sweep SQL (`FOR UPDATE` cannot be combined with an aggregate), so expired reservations and past-grace installment plans are actually released
11. `0011_fix_seat_reuse_after_release.sql` - lets seats released by expired, cancelled or fully refunded orders be booked again (removes the legacy unique constraints on attendee/ticket `seat_id`; live tickets stay unique per seat)
12. `0012_door_verification_stats.sql` - opens the door scanner check-in at any time and adds `event_door_stats()` for the live seats-left / admitted house count
13. `0013_event_time_venue.sql` - moves the seeded event to the 1:00 pm start and clears the venue/address
14. `0014_restore_fupre_address.sql` - restores the event address to `FUPRE, Effurun` while the specific venue remains blank

### Option A â€” SQL editor

Open **Supabase â†’ SQL Editor** and either paste `supabase/setup.sql` (all migrations `0001`â€“`0009` combined for a fresh project; currently through `0011`) or paste one migration file at a time in numeric order. Do not skip or reorder files. The schema is written to be re-runnable where practical.

### Option B â€” Supabase CLI

```bash
supabase login
supabase link --project-ref <project-ref>
supabase db push
```

Then verify:

```sql
select slug, event_date, venue, address, city, capacity, status from public.events;
select count(*) from public.seats;
select proname from pg_proc where proname in (
  'create_ticket_order', 'apply_payment', 'issue_tickets_for_order',
  'check_in_ticket', 'check_in_shop_pass', 'release_expired_reservations', 'admin_dashboard_metrics'
);
```

Migration `0007` seeds the two real categories: **Regular** (`â‚¦5,000` full; `â‚¦6,000` across 2 installments of `â‚¦3,000`) and **Premium** (`â‚¦10,000` full; `â‚¦11,500` across `383333 + 383333 + 383334` kobo). All prices, installment totals and payment counts remain editable in **Admin â†’ Categories**. Sales run through the built-in Paystack Transaction API checkout; fixed Paystack Payment Pages are not used.

The site content ships with the organiserâ€™s contact details (`nag.fupre@gmail.com`, Instagram `@nfcsartgroup_fupre`) editable under **Admin â†’ Site content â†’ Contact**. The older `/claim` payment-window flow remains available only if an administrator deliberately adds a legacy external window link.

The seed starts the event at **1:00 pm WAT** at **FUPRE, Effurun** (`address`), with the specific venue left blank — the public site, passes and emails say “Venue to be announced” rather than inventing a hall. Set the venue and start time in **Admin → Settings → Time & place** when confirmed.

## 3. Auth configuration

In **Supabase â†’ Authentication â†’ URL Configuration**:

- Site URL: `https://your-domain.com`
- Redirect URLs:
  - `https://your-domain.com/auth/callback`
  - `http://localhost:3000/auth/callback`

In **Authentication â†’ Email Templates â†’ Magic Link**, include the one-time token:

```html
<p>Your sign-in code is <strong>{{ .Token }}</strong></p>
<p><a href="{{ .ConfirmationURL }}">Open the site</a></p>
```

Without `{{ .Token }}`, the code-entry screen cannot work. See `docs/EMAIL.md`.

## 4. Create the first administrator

1. Sign in to the deployed site once with the owner email (magic link or code). This creates a `profiles` row.
2. In the Supabase SQL editor:

```sql
update public.profiles
set role = 'admin'
where email = 'owner@yourdomain.com';

select email, role from public.profiles order by created_at;
```

3. Sign out and back in. `/admin` becomes available.

For door staff who only need the scanner:

```sql
update public.profiles
set role = 'staff'
where email = 'scanner@yourdomain.com';
```

Never expose a role selector to the browser. Role changes are SQL-only by design.

## 5. Configure the app

Copy `.env.example` to `.env.local` locally, and add every value in Vercel under **Settings â†’ Environment Variables**.

Minimum for a working box office:

```env
NEXT_PUBLIC_APP_URL=https://your-domain.com
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
PAYSTACK_SECRET_KEY=sk_live_...
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_live_...
RESEND_API_KEY=re_...
EMAIL_FROM="ART FIESTA AT 10 <tickets@yourdomain.com>"
ADMIN_EMAIL=owner@yourdomain.com
CRON_SECRET=<long-random-string>
```

`NEXT_PUBLIC_APP_URL` must be the final HTTPS origin with no trailing slash. If you change the domain, update it and redeploy.

## 6. Deploy

```bash
npm install
npm run check     # typecheck + unit tests
npm run build
```

Push to the connected Git branch. Vercel builds automatically. Set the production domain in **Settings â†’ Domains**, then redeploy so `metadataBase` and emails use the final URL.

## 7. Scheduled maintenance

`/api/cron/maintenance` releases expired seat holds and sends installment reminders. Protect it with `CRON_SECRET`. A `vercel.json` cron is included:

```json
{
  "crons": [{ "path": "/api/cron/maintenance", "schedule": "0 6 * * *" }]
}
```

Vercel automatically sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set. If you use another scheduler:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain.com/api/cron/maintenance
```

The endpoint is safe to call repeatedly. It releases expired reservations and sends at most one reminder per order every 20 hours.

## 8. Paystack and Resend

- Paystack webhook: `https://your-domain.com/api/paystack/webhook`
- Paystack callback: handled by the app at `/checkout/callback`
- Resend: verify the sender domain and set `EMAIL_FROM` to that exact sender

Full setup: `docs/PAYSTACK.md` and `docs/EMAIL.md`.

## 9. Admin content and media

After deployment:

1. **Settings** â€” set date, start time, venue, address, city, capacity, installments.
2. **Categories** â€” create the real ticket categories, prices and capacities.
3. **Content** â€” upload the hero video, trailer, poster, and archive images or films.
4. **Orders** â€” verify the first test order end to end.

Uploads go directly to the Supabase `media` bucket using short-lived signed URLs. The browser never receives the service role key.

## 10. Post-deploy checklist

- [ ] `https://your-domain.com` loads with the real date, time and venue.
- [ ] A change in **Admin â†’ Settings** appears on the homepage within 30 seconds or immediately after refresh.
- [ ] Ticket categories show real prices created by the admin.
- [ ] Paystack test payment succeeds and the order turns `paid`.
- [ ] Webhook row shows `processed` in `webhook_events`.
- [ ] Pass page, PDF and QR work.
- [ ] Scanner check-in works and blocks a second scan.
- [ ] Emails arrive from the verified domain.
- [ ] Scanner and `/admin` are unreachable for attendee accounts.
- [ ] Backups are enabled in Supabase.
- [ ] Legal copy has been reviewed.

## 11. Operations

- Supabase â†’ **Database â†’ Backups**: enable scheduled backups before sales open.
- Watch `webhook_events` for `failed`, `email_logs` for `failed`, and the admin overview for overdue installments.
- Rotate `CRON_SECRET`, Paystack and Resend keys if exposed.
- Never run destructive SQL on the production project. Test migrations on a staging project first.
