"use server";

import { revalidatePath } from "next/cache";
import { getAuthSession } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { USHER_LIMIT } from "@/lib/ushers";
import type { SimpleActionResult } from "@/lib/action-types";
import { usherSchema } from "@/lib/validation";

async function requireAdmin() {
  const session = await getAuthSession().catch(() => null);
  if (!session) return { session: null, error: "Sign in again." as string };
  if (session.profile.role !== "admin") {
    return { session: null, error: "Administrator access required." as string };
  }
  return { session, error: null };
}

async function staffCount(admin: NonNullable<ReturnType<typeof createAdminClient>>): Promise<number> {
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "staff");
  return count ?? 0;
}

/**
 * Grant door-scanner access to one Gmail/email account. Creates the auth
 * account when it does not exist yet; the usher then signs in with a one-time
 * email code from the normal /login page. Capped at USHER_LIMIT accounts.
 */
export async function addUsherAction(input: {
  fullName: string;
  email: string;
}): Promise<SimpleActionResult> {
  const auth = await requireAdmin();
  if (auth.error || !auth.session) return { ok: false, error: auth.error ?? "Administrator access required." };

  const parsed = usherSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the usher's name and email.",
    };
  }
  const { fullName, email } = parsed.data;

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Ticketing is not configured." };

  const { data: existing, error: existingError } = await admin
    .from("profiles")
    .select("id, role, email")
    .ilike("email", email)
    .maybeSingle<{ id: string; role: string; email: string }>();
  if (existingError) return { ok: false, error: "Could not check existing accounts. Try again." };

  const currentStaff = await staffCount(admin);

  if (existing) {
    if (existing.role === "admin") {
      return { ok: false, error: "That email belongs to an admin account — it already has scanner access." };
    }
    if (existing.role === "staff") {
      return { ok: false, error: "That email already has usher access." };
    }
    if (currentStaff >= USHER_LIMIT) {
      return {
        ok: false,
        error: `All ${USHER_LIMIT} usher accounts are in use. Revoke one before adding another.`,
      };
    }

    const { error: updateError } = await admin
      .from("profiles")
      .update({ role: "staff", full_name: fullName })
      .eq("id", existing.id);
    if (updateError) return { ok: false, error: "Could not grant usher access. Try again." };

    await writeAudit({
      actorId: auth.session.user.id,
      action: "usher.granted",
      entity: "profile",
      entityId: existing.id,
      metadata: { email, existing_account: true },
    });
    revalidatePath("/admin/ushers");
    return {
      ok: true,
      message: `${email} can now sign in as an usher and open the door scanner.`,
    };
  }

  if (currentStaff >= USHER_LIMIT) {
    return {
      ok: false,
      error: `All ${USHER_LIMIT} usher accounts are in use. Revoke one before adding another.`,
    };
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) {
    const message = createError?.message ?? "";
    if (/already|exists|registered/i.test(message)) {
      return {
        ok: false,
        error: "An account with this email already exists. Have them sign in once, then add the email here.",
      };
    }
    return { ok: false, error: "Could not create the usher account. Try again." };
  }

  const { error: roleError } = await admin
    .from("profiles")
    .update({ role: "staff", full_name: fullName })
    .eq("id", created.user.id);
  if (roleError) {
    await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    return { ok: false, error: "Could not grant usher access. Try again." };
  }

  await writeAudit({
    actorId: auth.session.user.id,
    action: "usher.created",
    entity: "profile",
    entityId: created.user.id,
    metadata: { email },
  });
  revalidatePath("/admin/ushers");
  return {
    ok: true,
    message: `Usher account created for ${email}. They sign in with a one-time code sent to that inbox.`,
  };
}

/** Remove door-scanner access. The account stays as a normal attendee account. */
export async function revokeUsherAction(profileId: string): Promise<SimpleActionResult> {
  const auth = await requireAdmin();
  if (auth.error || !auth.session) return { ok: false, error: auth.error ?? "Administrator access required." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Ticketing is not configured." };

  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, role")
    .eq("id", profileId)
    .maybeSingle<{ id: string; email: string; role: string }>();
  if (!profile) return { ok: false, error: "Usher not found." };
  if (profile.role !== "staff") return { ok: false, error: "That account is not an usher." };

  const { error } = await admin.from("profiles").update({ role: "attendee" }).eq("id", profileId);
  if (error) return { ok: false, error: "Could not revoke access. Try again." };

  await writeAudit({
    actorId: auth.session.user.id,
    action: "usher.revoked",
    entity: "profile",
    entityId: profileId,
    metadata: { email: profile.email },
  });
  revalidatePath("/admin/ushers");
  return { ok: true, message: `${profile.email} no longer has scanner access.` };
}
