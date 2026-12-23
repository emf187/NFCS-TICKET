# Admin guide

Sign in with an account whose `profiles.role` is `admin`. Staff accounts (ushers) can sign in with a one-time email code and are taken straight to `/scan`; they cannot enter `/admin`.

## Overview

`/admin` shows money collected, refunds due, orders by state, tickets issued, seats sold, overdue installments, failed webhooks and recent email failures. The figures come from `admin_dashboard_metrics()`; apply `0005_admin_metrics.sql` before using the dashboard.

## Settings — date, time, venue and capacity

Open **Admin → Settings** and use section **02 · Time & place**. The seeded event starts at **1:00 pm** on **22 May 2027** in **Warri, Delta State**; the venue and street address ship blank, so the public site says “Venue to be announced” / “Address to be announced” until they are confirmed. Set them here when known.

| Field | Appears on |
| --- | --- |
| Date & start time | Hero, countdown, details strip, tickets, footer, checkout, passes, PDFs, emails |
| City | Hero, site header, details strip, footer, legal pages, passes, metadata |
| Venue | Details strip, footer, tickets, feature panel, passes, PDFs, emails |
| Address | Details strip, footer, passes, PDFs, emails |

Rules:

- All times are entered in **Africa/Lagos** and stored as a timezone-aware timestamp.
- Leave **venue** or **address** blank if it is not confirmed. The public site then says “Venue to be announced” or “Address to be announced” instead of inventing a place.
- The public homepage is revalidated when settings are saved, and also refreshes on a 30-second interval.
- Existing orders keep the schedule they checked out with. Changing the event date does not rewrite historical installment dates.

Capacity is section **03 · The house**. Increasing capacity generates the extra physical seats. Capacity cannot be reduced once seats exist.

Installment rules live in section **04**. A deposit never admits anyone; passes are issued only when the order is fully paid.

Use **Public status** to move the event between draft, published and archived. Publishing does not create categories or prices.

## Categories

**Admin → Categories** creates and edits the ticket categories. Migration `0007` seeds **Regular** and **Premium**, including the exact integer-kobo installment terms.

- Name, full-payment price (₦, stored as kobo), installment total, number of payments, category capacity, description, benefits, sort order and active state.
- Leave the installment fields blank for full-payment-only categories. The editor previews the integer-kobo split; the final installment absorbs any rounding remainder. Example: Premium `₦11,500` over 3 payments becomes `₦3,833.33 + ₦3,833.33 + ₦3,833.34`.
- Category capacity cannot exceed the venue capacity. All categories share the same physical house, so remaining availability is capped by the seats left in the venue.
- Deactivating a category hides it from new checkouts but keeps existing orders valid. A category with zero remaining stays visible as sold out.
- The event-wide installment switch, payment interval, final due cut-off, grace period and reservation expiry are in **Admin → Settings**. Deadlines and reservation rules are applied by the maintenance RPC.

## Site content

**Admin → Site content** edits every public section. Field-level help is shown in the editor.

### Event schedule

**Site content → Event schedule** controls the running order shown in the **Event Schedule** section of the homepage and included in official ticket emails (and resent passes). It ships seeded with ten poster-backed items in order: Poetry Performance, Comedy, First Dance, First Play, Musical from SJBC, Last Dance, Main Play — OFUGAGA, Award Ceremony, Launching / Fundraising and Closing. Each item has a poster, alt text, a short description, a tag and an optional time (blank shows "Time to be announced"). Use the arrows to reorder; up to 20 items.

### Hero slideshow and video

- **Hero → Past-edition slideshow**: an ordered list of previous ART FIESTA posters (up to 8). Each slide needs an image; label and alt text are optional but recommended.
- While at least one slide is present, the posters crossfade behind the hero every 6.5 seconds on desktop and mobile. Motion is disabled for visitors who prefer reduced motion.
- The site ships with four past-edition posters (AWON NA YA, ART FIESTA 24 · PANORAMA, ART FIESTA IX · EVOKE, ART FIESTA IX · ESEWÚ). Swap, reorder or remove them in the editor.
- Remove **every** slide to return to the hero poster and background film.
- **Hero → Hero background film**: upload an MP4/WebM or paste a public URL.
- **Hero → Hero poster image**: the fallback frame when video is missing or blocked.
- Empty video is fine; the poster remains.

### Trailer

- **Trailer → Trailer video**: upload the final cut when ready.
- **Trailer → Trailer poster**: cover image.
- The site ships with a short built-in teaser; replacing it does not require a deploy.

### Ten-year archive

- **Archive → Archive items**: the gallery ships with **111 photographs and 7 archive films** across ART FIESTA 2025, ART FIESTA 24, Moonlight 2025 and Others, bundled under `public/media/archive` (~75 MB total).
- Each item needs a **poster image**, a **year** and a **title**; the caption is optional.
- **Collection** groups items into the public filter bar (for example `ART FIESTA 2025` or `Others`). It falls back to the year when blank. The `Others` collection holds the loose archive films plus the additional undated stage pictures.
- Add a **video clip** (MP4/WebM/MOV) to turn an item into a film; its poster is the image above. Leave it empty for a photograph.
- Photos are compressed to 1600 px on the long edge and keep their natural aspect ratios. Up to 200 items are allowed.
- Reorder with the arrow controls. The archive starts empty only if every item is removed; no stock history or fabricated photographs are inserted.

### Media uploads

Uploads use short-lived signed URLs and go directly to the Supabase **media** bucket. Limits: 200 MB per video, 12 MB per image; JPEG, PNG, WebP, AVIF, MP4, WebM and QuickTime. If upload fails, paste a public URL instead. Only admins can mint upload signatures.

### Contact details

**Site content → Contact** edits the email, phone, location line and social links shown in the footer, legal pages, login help and pass-claim flow. The site ships with `nag.fupre@gmail.com` and Instagram `@nfcsartgroup_fupre`; the footer also shows the Instagram handle beneath the label.

### Payment windows

**Site content → Admissions → Payment windows** manages the external Paystack Shop links shown in the public Admissions section. The site ships with:

- **Premium seats** — `https://paystack.shop/pay/97xzeqbuxq`
- **Regular seats** — `https://paystack.shop/pay/uakw7m25ue`

Each window has a label, short description and Paystack link, and can be reordered, replaced or removed. Leave none to hide the payment-window box office. Payment-window passes are one QR pass per confirmed payment; guests claim them at `/claim` using the payment reference from their Paystack receipt.

## Payment claims

**Admin → Payment claims** lists QR pass claims submitted from `/claim`.

- When Paystack is configured and confirms the reference, the QR pass is issued automatically, emailed to the customer and shown at `/pass/<token>`; most claims never need manual work.
- If Paystack cannot confirm immediately (or is not configured), the claim is saved as **Awaiting confirmation** and an optional alert goes to `ADMIN_EMAIL` (or the site contact email).
- **Verify & issue pass** asks Paystack again and issues the pass on success.
- **Approve manually** issues the pass after you have checked the payment in your Paystack dashboard.
- **Decline** closes a pending claim without issuing a pass.

The customer must use the same email address they entered on Paystack. Payment-window passes use open seating (no seat number) and are checked in through `/scan` like any other pass. Installment plans are not available for payment-window passes yet.

## Orders

**Admin → Orders** lists every order with filters. Open an order to:

- See attendees, seats, tickets, installments, payments, email log and audit trail.
- Record a manual payment (bank transfer confirmed outside Paystack). This is audited and uses the same idempotent payment RPC.
- Cancel an unpaid order and release its seats.
- Initiate a refund via the Paystack Refund API (one successful transaction at a time) or record a refund already processed in Paystack. A full refund voids un-scanned passes and releases seats.
- Resend official ticket emails (with QR PNG attachments and PDF links).
- Search by order reference, attendee name or email.
- Export the filtered order list as CSV.

Amounts are always verified server-side. Manual payment amounts cannot exceed the outstanding balance, and no admin action can silently mark an unpaid Paystack transaction as successful.

### Doors, passes and seat numbers

- Seat numbers use `AF10-001` style codes; ticket codes use `AF10-XXXX-XXXX`. They are separate identifiers.
- The door scanner at `/scan` validates the ticket against the backend, shows attendee/seat/category, marks valid tickets checked in, and rejects duplicate or void passes. Manual code lookup is available.

## Ushers (door verification accounts)

**Admin → Ushers** manages up to **8 usher accounts** — the people who scan passes at the gate.

- Add an usher with their full name and Gmail address. The account is created confirmed and given the `staff` role; no password is set or shared.
- The usher opens `/login`, enters that Gmail address, receives an 8-digit one-time code in their inbox, and is taken straight to the door scanner (`/scan`). If they open `/scan` while signed out, they are asked to sign in and then returned to the scanner.
- Ushers see only the door scanner. Orders, revenue, settings, categories and this page stay admin-only.
- **Revoke** removes scanner access immediately (the account stays as a normal attendee account). The 8-account cap is enforced server-side.
- Admins and staff can both scan; admins also keep access to the full control room.

## Door scanner

Open `/scan` on a phone or tablet. Sign in as `staff` or `admin`.

- Scan a QR code with the camera, or type the ticket code. The camera stays live between guests — it pauses briefly after each result and ignores the same pass for a few seconds so the usher can read the outcome.
- A valid first scan admits the ticket, **confirms the seat number** (and category/pass code), and records the staff member and time in `check_ins`, `audit_logs` and the ticket row.
- The **House count** panel at the top of the scanner is read live from the database: **Seats left** (`capacity - admitted`), **Admitted**, and **still on sale**. Every scan returns the refreshed count in the same response, and the panel also refreshes every 20 seconds and when the phone returns to the tab.
- A second scan is rejected as already checked in and shows the seat that is already admitted — never admitted twice.
- Revoked, refunded or unpaid tickets are rejected.
- Scans are accepted at any time (there is no event-day-only window), so the gate team can run dry runs before the event.
- Recent scans stay on screen for quick reconciliation.

The scanner needs camera permission and HTTPS in production.

## Emails

`email_logs` is visible per order. `skipped` means Resend is not configured; `failed` includes the provider error. Resend passes from the order page after fixing the address or configuration.

## Legal copy

Terms, privacy and refunds are editable templates under **Site content → Legal**. They require review by qualified Nigerian counsel before launch. A non-production internal warning is shown on the legal pages; it is hidden in production.
