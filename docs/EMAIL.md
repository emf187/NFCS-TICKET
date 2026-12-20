# Email setup (Resend + Supabase Auth)

## Resend

1. Create a Resend account and verify your sending domain.
2. Add a sender such as `"ART FIESTA AT 10 <tickets@yourdomain.com>"`.
3. Put the API key and sender in the environment:

```env
RESEND_API_KEY=re_...
EMAIL_FROM="ART FIESTA AT 10 <tickets@yourdomain.com>"
ADMIN_EMAIL=owner@yourdomain.com
```

Without `RESEND_API_KEY`, every message is written to `email_logs` with status `skipped`. Nothing crashes, but attendees receive nothing.

## What the app sends

| Template | Trigger | Recipient |
| --- | --- | --- |
| `order-created` | A seat hold is created | Buyer |
| `payment-receipt:<reference>` | A verified payment is applied | Buyer |
| `tickets-issued` | The order becomes fully paid | Each attendee email |
| `installment-reminder` | Daily maintenance cron, due or overdue | Buyer |
| `tickets-resent` | Admin resend action | Each attendee email |
| `admin-payment:<reference>` | A verified payment is applied | `ADMIN_EMAIL` |

Emails include the event name, date/time and venue where the event is available. The header location is generated from the event record, so admin changes to the venue or date flow into new emails automatically.

## Supabase Auth email (magic link + OTP)

Attendees sign in with a Supabase email link or a one-time code. Configure **Authentication → Email Templates** in Supabase.

The code-entry screen reads the one-time token from the email (Supabase currently issues 8 digits; the form accepts 6–10). Make sure the Magic Link template includes:

```html
<p>Your code is {{ .Token }}</p>
```

and the confirmation link uses `{{ .ConfirmationURL }}`. If the template only contains the link, the code form cannot work — users can still sign in by clicking the link.

Set **Authentication → URL Configuration**:

- Site URL: `https://your-domain.com`
- Redirect URLs: `https://your-domain.com/auth/callback` and `http://localhost:3000/auth/callback`

The app exchanges the Supabase code at `/auth/callback`.

## Temporary password sign-in (while email delivery is limited)

Resend only delivers to the account owner until a sending domain is verified. To let other email addresses try the site in the meantime, set:

```env
AUTH_PASSWORD_ENABLED=true
```

The sign-in page then shows an **Email code / Password** switch and opens on **Password**: testers can create an account with any email and a password, or sign in with it later. The **Email code** tab stays available (with a note that codes are not reaching every inbox yet) for the owner address that Resend can already deliver to.

- This relies on **Confirm email** being off in Supabase (**Authentication → Sign In / Providers → Email → Confirm email**, or `mailer_autoconfirm = true` via the Management API) so new password accounts receive a session immediately.
- Password accounts are created with the public anon key (`supabase.auth.signUp`) and `signInWithPassword`; no service-role key is used in the browser.
- Once the custom sending domain is verified and email codes reach every inbox, set `AUTH_PASSWORD_ENABLED=false` (or remove it), redeploy, and turn **Confirm email** back on so the email-code flow is the only way in.

## Deliverability

- Use a domain you control; do not send from a free mailbox.
- Add SPF and DKIM records shown by Resend.
- Keep `EMAIL_FROM` identical to the verified sender.
- Check `email_logs` in the admin order page when a buyer says nothing arrived.
- Resend’s test domain only delivers to the account owner. Verify a real domain before launch.
