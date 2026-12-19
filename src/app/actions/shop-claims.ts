"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { checkRateLimit, requestIp } from "@/lib/rate-limit";
import {
  approveShopClaimAsAdmin,
  rejectShopClaimAsAdmin,
  submitShopClaim,
  verifyShopClaimAsAdmin,
} from "@/lib/shop-passes";
import type { ClaimShopPassResult, ShopClaimAdminResult } from "@/lib/action-types";

async function requireAdminAction(): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
  const session = await getAuthSession().catch(() => null);
  if (!session || session.profile.role !== "admin") {
    return { ok: false, error: "Administrator access required." };
  }
  return { ok: true, userId: session.user.id };
}

/** Public: verify a Paystack Shop reference and issue (or queue) the QR pass. */
export async function claimShopPassAction(input: unknown): Promise<ClaimShopPassResult> {
  const headerList = await headers();
  const ip = requestIp(headerList);
  const allowed = await checkRateLimit(`shop-claim:${ip}`, 10, 60);
  if (!allowed) {
    return { ok: false, error: "Too many attempts. Wait a minute and try again." };
  }
  try {
    return await submitShopClaim(input, { ip });
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "We could not claim that payment. Please try again."),
    };
  }
}

export async function verifyShopClaimAction(claimId: string): Promise<ShopClaimAdminResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;
  if (!claimId || typeof claimId !== "string") return { ok: false, error: "Claim not found." };
  try {
    const result = await verifyShopClaimAsAdmin(claimId, auth.userId);
    if (result.ok) {
      revalidatePath("/admin/claims");
      revalidatePath("/admin");
    }
    return result;
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not verify that claim.") };
  }
}

export async function approveShopClaimAction(claimId: string): Promise<ShopClaimAdminResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;
  if (!claimId || typeof claimId !== "string") return { ok: false, error: "Claim not found." };
  try {
    const result = await approveShopClaimAsAdmin(claimId, auth.userId);
    if (result.ok) {
      revalidatePath("/admin/claims");
      revalidatePath("/admin");
    }
    return result;
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not approve that claim.") };
  }
}

export async function rejectShopClaimAction(
  claimId: string,
  reason: string,
): Promise<ShopClaimAdminResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;
  if (!claimId || typeof claimId !== "string") return { ok: false, error: "Claim not found." };
  try {
    const result = await rejectShopClaimAsAdmin(claimId, auth.userId, typeof reason === "string" ? reason : "");
    if (result.ok) {
      revalidatePath("/admin/claims");
      revalidatePath("/admin");
    }
    return result;
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not decline that claim.") };
  }
}
