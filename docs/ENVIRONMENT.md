# Environment variables

Copy `.env.example` to `.env.local` for local development. On Vercel, add the same values under **Project → Settings → Environment Variables** for Production, Preview and Development.

The public site is designed to build and render with **no secrets at all**. In that state it shows the editorial content, the bundled archive gallery, no ticket categories and an “admissions open soon” state. Payments, email, ticket issuing and admin data require a real Supabase project.

## Required for a working box office

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | browser + server | Canonical origin without a trailing slash. Used in Paystack callbacks, QR links and emails. Must be the real HTTPS domain in production. |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Public anon key, protected by RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Bypasses RLS. Never prefix with `NEXT_PUBLIC_`. Never expose it to the browser. |
| `PAYSTACK_SECRET_KEY` | server only | Used to initialise transactions, verify them and validate webhook signatures. |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | browser | Reserved for Paystack inline use. Current checkout redirects to the hosted Paystack page. |
| `RESEND_API_KEY` | server only | Sends receipts, passes and reminders. Without it, emails are logged as `skipped`. |
| `EMAIL_FROM` | server | Verified Resend sender, e.g. `"ART FIESTA AT 10 <tickets@yourdomain.com>"`. |
| `CRON_SECRET` | server | Long random bearer token for `/api/cron/maintenance`. |

## Optional

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_NAME` | `ART FIESTA AT 10` | Display name. |
| `ADMIN_EMAIL` | empty | Receives operational payment notifications. |
| `PAYSTACK_WEBHOOK_SECRET` | empty | Only set this if you deliberately use a signing secret different from `PAYSTACK_SECRET_KEY`. |
| `STAGING_ACCESS_CODE` | empty | Optional password gate during private testing. Leave empty in production. |
| `NEXT_PUBLIC_EVENT_SLUG` | `art-fiesta-at-10` | Selects the event row. Change it only if you renamed the seeded event. |

## Rules

- Money is always stored as integer **kobo** (`₦1 = 100 kobo`). Never send naira as a float.
- The service role key and Paystack secret must stay server-side. Only server actions, route handlers and server components may read them.
- `NEXT_PUBLIC_APP_URL` must match the deployed origin exactly, or Paystack will redirect to the wrong host.
- Rotate secrets if they are ever committed or shared. `.env.example` contains names only, never values.
