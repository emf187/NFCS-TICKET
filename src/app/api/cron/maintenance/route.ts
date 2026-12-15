import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendInstallmentReminderBatch } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(request: NextRequest): boolean {
  if (!env.cronSecret) return false;
  const header = request.headers.get("authorization");
  return header === `Bearer ${env.cronSecret}`;
}

async function run(request: NextRequest) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { data: maintenance, error } = await admin.rpc("release_expired_reservations");
  if (error) {
    return NextResponse.json({ error: "Maintenance failed" }, { status: 500 });
  }

  let reminders: { sent: number; checked: number } = { sent: 0, checked: 0 };
  try {
    reminders = await sendInstallmentReminderBatch();
  } catch {
    // reporting still succeeds for the maintenance pass
  }

  return NextResponse.json({
    ok: true,
    maintenance,
    reminders,
    ranAt: new Date().toISOString(),
  });
}

export async function GET(request: NextRequest) {
  return run(request);
}

export async function POST(request: NextRequest) {
  return run(request);
}
