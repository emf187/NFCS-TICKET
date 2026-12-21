import "server-only";

import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/supabase/server";
import type { ProfileRecord } from "@/lib/types";

export interface AuthSession {
  user: User;
  profile: ProfileRecord;
}

/**
 * Reload the profile with the service-role client. The public profile row is
 * created by a database trigger; if that trigger was not installed we create
 * it on first sign-in so the attendee never lands on a broken page.
 */
export async function getAuthSession(): Promise<AuthSession | null> {
  const user = await getSessionUser();
  if (!user) return null;

  const admin = createAdminClient();
  if (!admin) return null;

  const { data: existing } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle<ProfileRecord>();

  if (existing) return { user, profile: existing };

  const { data: created } = await admin
    .from("profiles")
    .upsert(
      {
        id: user.id,
        email: user.email ?? "",
        full_name:
          (user.user_metadata?.full_name as string | undefined) ??
          (user.email ? user.email.split("@")[0] : ""),
        phone: (user.user_metadata?.phone as string | undefined) ?? "",
        role: "attendee",
      },
      { onConflict: "id" },
    )
    .select("*")
    .single<ProfileRecord>();

  if (!created) return null;
  return { user, profile: created };
}

export async function requireUser(nextPath = "/account"): Promise<AuthSession> {
  const session = await getAuthSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

export async function requireAdmin(nextPath = "/admin"): Promise<AuthSession> {
  const session = await getAuthSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (session.profile.role !== "admin") redirect("/account?denied=1");
  return session;
}

export async function requireStaff(nextPath = "/scan"): Promise<AuthSession> {
  const session = await getAuthSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (!["staff", "admin"].includes(session.profile.role)) {
    redirect("/account?denied=1");
  }
  return session;
}

/** Prevent open redirects in `?next=` values. */
export function safeNextPath(value: string | null | undefined, fallback = "/account"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

/**
 * Where a signed-in user should land. Admins go straight to the control room
 * and ushers straight to the door scanner after the default sign-in, unless a
 * deeper page was explicitly requested.
 */
export async function postSignInPath(next: string): Promise<string> {
  if (next !== "/account") return next;
  const session = await getAuthSession().catch(() => null);
  if (session?.profile.role === "admin") return "/admin";
  if (session?.profile.role === "staff") return "/scan";
  return next;
}
