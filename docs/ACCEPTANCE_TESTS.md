# Acceptance tests

Run these against a staging deployment with test Paystack keys and a staging Supabase project. Do not run destructive tests on the live project.

Record the result of each line. The release is not ready until every section passes or has a written, accepted exception.

## A. No-secrets mode

1. Create an empty `.env.local` (no Supabase, Paystack or Resend values).
2. Run `npm run build` and `npm start`.
3. Open `/`.

Expected:

- The homepage renders the editorial content, hero poster/loop and built-in trailer teaser.
- The archive renders the bundled gallery of 111 photographs and 7 films with collection filters, natural aspect ratios and a “Show more” batch. The `Others` filter holds 11 additional photographs plus the 7 archive films.
- No ticket categories appear; admissions show “open soon”.
- No “seats left” counter appears, because no box office is open.
- Header, footer and legal pages render without runtime errors.
- `/admin` and `/account` redirect to sign-in or show a configuration message, not a crash.

## B. Database migrations

1. Apply `0001` through `0005` in order on a fresh project.
2. Run the verification queries in `docs/DEPLOYMENT.md`.

Expected:

- One event row exists at `/art-fiesta-at-10`.
- `venue` and `address` are blank (shown as “Venue to be announced” / “Address to be announced”), `city` is `Warri, Delta State`, and the event starts at 1:00 pm WAT on 22 May 2027.
- `capacity` is 500 and 500 seat rows exist.
- No ticket categories exist.
- All listed RPCs exist.
- Re-running a migration does not destroy data.

## C. Authentication

1. Request a sign-in code for a new email.
2. Submit the one-time code from the email.
3. Repeat with the magic link.

Expected:

- A `profiles` row is created with role `attendee`.
- `/account` opens; `/admin` and `/scan` are refused.
- The code expires and cannot be reused.

## D. Admin-editable date, time and location (critical)

1. Sign in as an admin and open **Settings → Time & place**.
2. Change the date, start time, city and venue. Set the address. Save.
3. Open the public homepage in a normal browser (not the admin tab).
4. Check every surface:

- Hero location, numeric date badge and start time.
- Countdown target.
- “Where & when” strip: long date, time with timezone, venue, address.
- Footer date and address.
- Feature panel date/venue.
- Tickets section date and venue.
- Site header mobile menu (“date · city”).
- Page metadata description.

5. Open a test pass and its PDF. Confirm the new date and venue.
6. Trigger a new transactional email. Confirm the header and pass email show the new details.
7. Clear **venue** and **address** and save.
8. Reload the homepage.

Expected:

- Every public surface updates without a redeploy.
- Blank fields read “Venue to be announced” / “Address to be announced”, never a fabricated place.
- The countdown follows the new timestamp.
- No surface still shows the old hardcoded date or city.

## E. Seat scarcity and availability (critical)

1. In **Categories**, create one category with capacity equal to the venue.
2. Open the homepage.

Expected:

- The scarcity band shows “N seats left in the house”, the claimed percentage and a progress bar.
- The hero shows “N seats left”.
- The tickets header shows “N of 500 seats remain”.

3. Buy one seat and complete payment. Reload the homepage.

Expected:

- The count drops by exactly one.
- The claimed percentage rises.
- The number never goes below zero.

4. In the database, set the remaining available seats low (or create a small test event) so fewer than 12% remain.

Expected:

- The hero says “Only N seats left”.
- The scarcity band shows “Almost gone”, a red bar and “Final seats”.

5. Mark every category sold out or take all seats.

Expected:

- The scarcity band shows “HOUSE FULL” and “Admissions closed”.
- The hero says “House full”.
- Sold-out categories remain visible as sold out; no checkout is possible.

6. Open the site with no categories.

Expected:

- No scarcity band is rendered. No false urgency.

## F. Box office and full payment

Use Paystack test keys.

1. Open a category, choose 1–8 seats, enter real-looking attendee details, accept terms and pay in full.
2. Pay with a Paystack test card/bank transfer.
3. Return to the site via the callback.

Expected:

- The order is `paid`; the callback alone is not trusted.
- A payment row is `success` with the verified amount.
- Seats are `sold`, not merely reserved.
- One pass per attendee is issued.
- The pass page, PDF and QR all load.
- The dashboard count and popularity figures update.

## G. Installments

1. Create an order on the installment plan.
2. Pay only the deposit.

Expected:

- Order is `partially_paid`.
- A provisional receipt is available.
- **No admission pass exists** and no ticket QR is issued.
- The next amount equals the database schedule, not a browser value.
- Reminder email is scheduled by the cron.

3. Pay the remaining installments one by one.

Expected:

- The balance decreases exactly.
- Passes are issued only when the balance reaches zero.
- Overpaying is rejected.

4. Miss an installment past the grace period and run `/api/cron/maintenance`.

Expected:

- The order is flagged overdue/cancelled according to policy.
- Seats are released by `release_expired_reservations`.
- Amounts already paid are recorded for refund; nothing is confiscated silently.

## H. Webhook idempotency and forgery

1. Send a valid `charge.success` webhook twice.
2. Send a webhook with an invalid signature.
3. Send a webhook with a valid signature but a tampered amount.

Expected:

- The valid duplicate is stored once and applied once.
- Email/pass issuing is not duplicated.
- Invalid signature returns 401.
- Tampered amount is rejected because the transaction is re-fetched from Paystack.
- Failures are visible in `webhook_events`.

## I. Scanner and door control

1. Sign in as staff, open `/scan`, allow camera access.
2. Scan a valid pass.

Expected: green valid result with attendee, seat and category; ticket becomes `checked_in` with staff id and timestamp.

3. Scan the same pass again.

Expected: “already checked in”, no second admission.

4. Scan a refunded/cancelled pass and a random code.

Expected: rejected/invalid result, logged in `check_ins`.

5. Try `/scan` as an attendee.

Expected: refused.

## J. Admin operations

1. Record a manual bank-transfer payment for a pending order.

Expected: amount applied once, audited, receipt/pass logic runs when fully paid.

2. Attempt a manual payment above the outstanding balance.

Expected: refused.

3. Cancel an unpaid order.

Expected: seats released, order `cancelled`, no passes.

4. Refund a paid order.

Expected: refund recorded, pass void, audit entry, correct amount due.

5. Resend passes.

Expected: new email log entries; no duplicate tickets.

6. Export filtered orders as CSV.

Expected: UTF-8 file opens in Excel, one row per attendee, no other role can access the endpoint.

## K. Content and media

1. Upload a new hero video in **Site content → Hero**.
2. Upload a trailer and poster.
3. Add two archive images with collection/year/title/caption and reorder them. Add a film item with both a poster and an MP4 clip.
4. Open the public archive: filter by collection, open a photograph in the lightbox, step through items with the arrow buttons and keyboard, then open a film and confirm it plays and closes cleanly.
5. Remove one archive item, save, and open the homepage.

Expected:

- Uploads succeed through signed URLs; no service key in the browser.
- Hero and trailer play or show the poster fallback.
- Archive order matches the editor; filters and counts match the items.
- Lightbox photos keep their aspect ratio and films play inline with controls.
- Removing every item shows the empty archive state again.
- Oversized or disallowed file types are refused with a readable error.

## L. Security and RLS

1. With an attendee session, query another user’s order id through the REST API.

Expected: no row returned.

2. Try to update `profiles.role` from the browser.

Expected: refused; no update policy exists.

3. Inspect the browser bundle for `SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_SECRET_KEY`, `RESEND_API_KEY`.

Expected: none present.

4. Request admin and export endpoints as an attendee.

Expected: 403/redirect.

5. Submit checkout with a tampered price or total.

Expected: ignored; the server price wins.

## M. Responsive and accessibility

1. Test 360 px, 768 px, 1024 px and 1440 px.
2. Keyboard through the header, event details, scarcity CTA, ticket cards and checkout.

Expected:

- No horizontal scroll.
- Focus is visible.
- The scarcity progress bar exposes `role="progressbar"` and current value.
- Reduced-motion preference stops non-essential animation.
- Text remains readable over the hero media.

## N. Email and failure modes

1. Unset `RESEND_API_KEY` and place an order/payment.

Expected: order still works; `email_logs` shows `skipped`; UI does not claim an email was sent.

2. Use an invalid `EMAIL_FROM` or unverified domain.

Expected: email fails, `email_logs` records `failed`, order/payment remains correct.

3. Simulate a failed webhook.

Expected: Paystack retry can safely reprocess; no double payment or duplicate passes.
