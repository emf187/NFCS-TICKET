import type { Metadata } from "next";
import { ContentEditor } from "@/components/content-editor";
import { requireAdmin } from "@/lib/auth";
import { mergeContent } from "@/lib/content";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EventRecord } from "@/lib/types";

export const metadata: Metadata = {
  title: "Site content",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminContentPage() {
  await requireAdmin("/admin/content");
  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        Supabase is not configured. Add the environment keys and run the migrations.
      </div>
    );
  }

  const slug = process.env.NEXT_PUBLIC_EVENT_SLUG || "art-fiesta-at-10";
  const { data: event } = await admin
    .from("events")
    .select("*")
    .eq("slug", slug)
    .maybeSingle<EventRecord>();

  if (!event) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        No event exists with the slug <code className="text-bone">{slug}</code>. Run the migration
        seed or create the event row.
      </div>
    );
  }

  return <ContentEditor initialContent={mergeContent(event.content)} />;
}
