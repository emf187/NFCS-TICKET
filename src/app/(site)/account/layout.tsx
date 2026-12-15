import type { Metadata } from "next";
import { AccountNav } from "@/components/account-nav";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser();

  return (
    <div className="min-h-[100svh] bg-ink pb-24 pt-[104px] sm:pt-[124px]">
      <div className="page-shell">
        <header className="flex flex-col justify-between gap-6 pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow text-blood">The attendee file</p>
            <h1 className="display mt-3 text-[clamp(2.4rem,5.5vw,4.2rem)] leading-[0.9] text-bone">
              {session.profile.full_name?.trim() || "YOUR ACCOUNT"}
            </h1>
          </div>
          <div className="sm:text-right">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
              {session.profile.attendee_id}
            </p>
            <p className="mt-1.5 text-[12px] text-bone/60">{session.profile.email}</p>
          </div>
        </header>

        <AccountNav isAdmin={session.profile.role === "admin"} />

        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
