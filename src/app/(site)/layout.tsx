import { getAuthSession } from "@/lib/auth";
import { fallbackEvent, mergeContent } from "@/lib/content";
import { formatEventDay } from "@/lib/dates";
import { getEventRecord } from "@/lib/event";
import type { EventRecord } from "@/lib/types";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const session = await getAuthSession().catch(() => null);
  const event =
    (await getEventRecord().catch(() => null)) ?? (fallbackEvent as unknown as EventRecord);
  const content = mergeContent(event.content);
  const eventLabel = `${formatEventDay(event.event_date, event.timezone)} · ${
    event.city?.trim() || "Location to be announced"
  }`;

  return (
    <>
      <a
        href="#main"
        className="fixed left-4 top-4 z-[100] -translate-y-24 bg-blood px-4 py-3 font-mono text-[10px] uppercase tracking-[0.2em] text-white transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>
      <SiteHeader
        signedIn={Boolean(session)}
        isAdmin={session?.profile.role === "admin"}
        isStaff={session?.profile.role === "staff"}
        eventLabel={eventLabel}
      />
      <main id="main">{children}</main>
      <SiteFooter content={content} event={event} />
    </>
  );
}
