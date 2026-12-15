import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/** Database-backed fixed-window limiter. Fails open only if the DB is down. */
export async function checkRateLimit(
  bucket: string,
  limit: number,
  windowSeconds = 60,
): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return true;
  try {
    const { data, error } = await admin.rpc("check_rate_limit", {
      p_bucket: bucket.slice(0, 180),
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) return true;
    return Boolean(data);
  } catch {
    return true;
  }
}

export function requestIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}
