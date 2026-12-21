import type { Metadata } from "next";
import { DoorScanner } from "@/components/door-scanner";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DoorStats } from "@/lib/types";

export const metadata: Metadata = {
  title: "Door scanner",
  robots: { index: false, follow: false, nocache: true },
};

export default async function ScanPage() {
  const session = await requireStaff("/scan");

  let initialStats: DoorStats | null = null;
  const admin = createAdminClient();
  if (admin) {
    const { data } = await admin.rpc("event_door_stats", { p_event_id: null });
    initialStats = (data as DoorStats | null) ?? null;
  }

  return (
    <div>
      <header className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
            Admissions · Door control
          </p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            DOOR SCANNER.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-bone/50">
            Scan the QR code or type the pass code. A valid first scan admits one person and
            confirms their seat number — a repeat scan is flagged, never admitted twice.
          </p>
        </div>
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
          Signed in as {session.profile.full_name || session.profile.email} · {session.profile.role}
        </p>
      </header>

      <div className="mt-7">
        <DoorScanner initialStats={initialStats} />
      </div>
    </div>
  );
}
