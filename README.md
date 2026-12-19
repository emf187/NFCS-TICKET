# ART FIESTA AT 10

Cinematic ticketing platform for **ART FIESTA AT 10**, the tenth edition of NFCS Art Group’s art, sound and performance night. One night, a limited house, and the main play **OFUGAGA**.

The site is built as a real box office: admin-created categories and prices, full payment or installments, Paystack verification, seat-numbered QR passes, PDF tickets, attendee accounts, a door scanner, and an operational admin dashboard. It also links the organiser’s external **Paystack Shop payment windows** (Premium seats and Regular seats) and issues a QR pass when a customer claims a confirmed payment at `/claim`. No attendee, payment or ticket category is fabricated in code; the archive gallery uses real photographs and clips selected from past-edition archives.

## Stack

- Next.js 15 App Router, React 19, TypeScript
- Tailwind CSS 4, Framer Motion
- Supabase Postgres, Auth, Storage, RLS
- Paystack (card and bank transfer)
- Resend transactional email
- `qrcode` + `pdf-lib`, `@zxing/browser` scanner
- Vitest for pure logic tests
- Deploy target: Vercel

## Quick start

```bash
npm install
cp .env.example .env.local
npm run dev
```

With no environment values, the public site runs in editorial fallback mode: content and media render, the Paystack payment windows link out, and no fake seats, prices or history are shown. Issuing QR passes requires Supabase (and ideally `PAYSTACK_SECRET_KEY` for automatic payment verification).

For a working box office:

1. Read `docs/ENVIRONMENT.md`.
2. Apply `supabase/migrations/*.sql` in order.
3. Configure Supabase Auth, Paystack and Resend.
4. Sign in once and promote the owner to admin.
5. Create real categories and set the event date, time, venue and address.

Full instructions: `docs/DEPLOYMENT.md`.

## Event details are admin-editable

**Admin → Settings → Time & place** writes the `events` row. Those values drive:

- hero city, date badge and start time
- countdown
- “Where & when” strip (date, time, venue, address, directions)
- site header, footer and legal pages
- feature panel, tickets section and checkout
- admission passes, ticket PDFs and email headers

Blank venue/address render as “to be announced” rather than inventing a location. Saving settings revalidates the public homepage, and the page also revalidates every 30 seconds.

## Contact and payment windows

- **Default contact:** `nag.fupre@gmail.com` · Instagram `@nfcsartgroup_fupre` (editable in Admin → Site content → Contact).
- **Payment windows:** **Premium seats** → `https://paystack.shop/pay/97xzeqbuxq`; **Regular seats** → `https://paystack.shop/pay/uakw7m25ue` (editable in Admin → Site content → Admissions).
- **QR after payment:** the customer pays in the Paystack window, then submits the payment reference at `/claim`. The server verifies it with Paystack, issues one QR pass per confirmed payment (`/pass/<token>` plus PDF and email), or queues a pending claim in **Admin → Payment claims** when confirmation is delayed.
- Installment plans are deferred for the payment windows; the existing on-site category checkout still supports them.

## Seat scarcity

Seat availability comes from physical seat rows and live orders, not a marketing number.

- Hero: “N seats left” / “Only N seats left”.
- Homepage band: seats left, claimed percentage, progress bar and “Almost gone” below 12%.
- Sold out: “HOUSE FULL / Admissions closed”.
- No categories: no scarcity band at all.

## Scripts

```bash
npm run dev        # local development
npm run build      # production build
npm run start      # run the production build
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit tests
npm run check      # typecheck + tests
npm run test:sql   # optional SQL harness
```

## Project structure

```text
src/app/(site)          public site, checkout, account, passes, legal
src/app/(dashboard)     admin and door scanner
src/app/actions         server actions (checkout, admin, profile, auth)
src/app/api             Paystack webhook, cron, check-in, PDF, CSV export
src/components          design-system components and feature UI
src/lib                 domain logic, Supabase, Paystack, email, tickets
supabase/migrations     schema, RPCs, RLS, storage, metrics
tests                   installment, date/time, location and content tests
docs                    environment, Paystack, email, deployment, admin, QA
```

## Money and seats

- All money is integer **kobo**.
- One category per order, 1–8 seats.
- Seat allocation is atomic in Postgres with row locks and `SKIP LOCKED`.
- Holds expire; the maintenance cron releases them.
- Installment schedules are built server-side and validated again in the database.
- Passes are issued only when the order is fully paid.
- QR codes encode the ticket code, never personal data.
- Webhooks verify HMAC signatures and re-fetch transactions from Paystack.
- Payment application is idempotent; duplicate callbacks cannot double-charge or duplicate passes.

## Before launch

- Apply and test every migration on a staging project.
- Set `NEXT_PUBLIC_APP_URL` to the final HTTPS origin.
- Verify the Resend domain and `EMAIL_FROM`.
- Set the Paystack live webhook.
- Review the legal templates with qualified Nigerian counsel.
- Run `docs/ACCEPTANCE_TESTS.md` end to end.
- Enable Supabase backups.

## Documentation

- `docs/ENVIRONMENT.md` — variables and rules
- `docs/DEPLOYMENT.md` — Supabase, Vercel, admin bootstrap, cron
- `docs/PAYSTACK.md` — webhook, callback, verification, refunds
- `docs/EMAIL.md` — Resend and Supabase OTP template
- `docs/ADMIN.md` — settings, categories, content, media, orders, scanner
- `docs/ACCEPTANCE_TESTS.md` — release checklist

## Notes

- Ticket categories and prices are intentionally absent until an administrator creates them.
- The archive ships with 111 real photographs and 7 archive films in `public/media/archive` (~75 MB); filters, lightbox and film playback work with no secrets.
- Legal copy is a template, not legal advice.
- Live Supabase/Paystack/Resend flows require your own credentials and a staging run before production.
