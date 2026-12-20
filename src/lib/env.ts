import "server-only";

const trim = (value: string | undefined) => (value ?? "").trim();
const trimSlash = (value: string | undefined) =>
  trim(value).replace(/\/+$/, "");

export const env = {
  appUrl: trimSlash(process.env.NEXT_PUBLIC_APP_URL) || "http://localhost:3000",
  siteName: trim(process.env.NEXT_PUBLIC_SITE_NAME) || "ART FIESTA AT 10",
  supabaseUrl: trim(process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: trim(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  supabaseServiceRoleKey: trim(process.env.SUPABASE_SERVICE_ROLE_KEY),
  paystackSecret: trim(process.env.PAYSTACK_SECRET_KEY),
  paystackPublic: trim(process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY),
  paystackWebhookSecret: trim(process.env.PAYSTACK_WEBHOOK_SECRET),
  resendKey: trim(process.env.RESEND_API_KEY),
  emailFrom:
    trim(process.env.EMAIL_FROM) ||
    "ART FIESTA AT 10 <tickets@artfiesta.example>",
  adminEmail: trim(process.env.ADMIN_EMAIL),
  cronSecret: trim(process.env.CRON_SECRET),
  stagingCode: trim(process.env.STAGING_ACCESS_CODE),
  passwordAuthEnabled: trim(process.env.AUTH_PASSWORD_ENABLED).toLowerCase() === "true",
  eventSlug: trim(process.env.NEXT_PUBLIC_EVENT_SLUG) || "art-fiesta-at-10",
};

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl && env.supabaseAnonKey && env.supabaseServiceRoleKey,
);

export const isAuthConfigured = Boolean(
  env.supabaseUrl && env.supabaseAnonKey,
);

export const isPaystackConfigured = Boolean(env.paystackSecret);

export const isEmailConfigured = Boolean(env.resendKey);
