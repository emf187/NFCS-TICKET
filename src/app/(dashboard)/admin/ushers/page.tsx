import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { UsherManager } from "@/components/usher-manager";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { USHER_LIMIT, type UsherRow } from "@/lib/ushers";

export const metadata: Metadata = {
  title: "Ushers",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminUshersPage() {
  await requireAdmin("/admin/ushers");
  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        Supabase is not configured. Add the environment keys and run the migrations.
      </div>
    );
  }

  const [{ data: staff }, usersResult] = await Promise.all([
    admin
      .from("profiles")
      .select("id, email, full_name, created_at")
      .eq("role", "staff")
      .order("created_at", { ascending: true })
      .returns<{ id: string; email: string; full_name: string; created_at: string }[]>(),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }).catch(() => null),
  ]);

  const authUsers = new Map(
    (usersResult?.data?.users ?? []).map((user) => [
      user.id,
      {
        lastSignInAt: user.last_sign_in_at ?? null,
        confirmed: Boolean(user.email_confirmed_at || user.confirmed_at),
      },
    ]),
  );

  const ushers: UsherRow[] = (staff ?? []).map((person) => {
    const account = authUsers.get(person.id);
    return {
      id: person.id,
      email: person.email,
      fullName: person.full_name ?? "",
      createdAt: person.created_at,
      lastSignInAt: account?.lastSignInAt ?? null,
      confirmed: account?.confirmed ?? false,
    };
  });

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
            Ushers · Door verification
          </p>
          <h1 className="display mt-3 text-[clamp(2.4rem,5.5vw,4.4rem)] leading-[0.9] text-bone">
            GATE TEAM.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-bone/50">
            Up to {USHER_LIMIT} usher accounts can verify passes and seats left at the door.
            Sign-in uses a one-time code sent to each usher&apos;s Gmail address.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/scan" className="btn-ghost !px-4 !py-3">
            Door scanner <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      <div className="mt-8">
        <UsherManager initialUshers={ushers} limit={USHER_LIMIT} />
      </div>
    </div>
  );
}
