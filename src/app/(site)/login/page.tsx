import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { safeNextPath } from "@/lib/auth";
import { mergeContent } from "@/lib/content";
import { env } from "@/lib/env";
import { getEventRecord } from "@/lib/event";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

const errors: Record<string, string> = {
  "link-expired": "That sign-in link has expired. Request a new one below.",
  "not-configured": "Sign-in is not configured yet. Add your Supabase keys to the environment.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const user = await getSessionUser();
  if (user) redirect(next);
  const event = await getEventRecord().catch(() => null);
  const content = mergeContent(event?.content);

  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-ink pb-20 pt-[120px] sm:pt-[150px]">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage: "url(/media/about-theatre.jpg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "saturate(0.35)",
        }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/80 to-ink" aria-hidden />
      <div className="page-shell relative flex justify-center">
        <LoginForm
          next={next}
          initialError={params.error ? errors[params.error] : undefined}
          contactEmail={content.contact.email}
          passwordEnabled={env.passwordAuthEnabled}
        />
      </div>
    </div>
  );
}
