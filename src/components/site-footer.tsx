import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { EventRecord, SiteContent } from "@/lib/types";
import { formatEventDate } from "@/lib/dates";
import { addressLabel } from "@/lib/event-display";

/** Show the handle under Instagram links, e.g. "Instagram" + "@nfcsartgroup_fupre". */
function socialHandle(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!/(^|\.)instagram\.com$/i.test(parsed.hostname)) return null;
    const handle = parsed.pathname.split("/").filter(Boolean)[0];
    return handle ? `@${handle.replace(/^@/, "")}` : null;
  } catch {
    return null;
  }
}

export function SiteFooter({
  content,
  event,
}: {
  content: SiteContent;
  event: EventRecord;
}) {
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-ink">
      <div className="page-shell">
        <div className="flex flex-col gap-8 border-b border-white/10 py-12 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow text-blood">The tenth edition</p>
            <p className="mt-4 max-w-xl font-serif text-[clamp(1.6rem,3vw,2.4rem)] leading-[1.1] text-bone">
              One stage. Five hundred seats. A decade of work in the room.
            </p>
          </div>
          <Link href="/#tickets" className="btn-primary shrink-0">
            Claim your ticket <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        <div className="py-14">
          <div className="flex items-end justify-between gap-6">
            <p className="display text-[clamp(3.5rem,12vw,10rem)] leading-[0.82] text-bone">
              ART FIESTA
            </p>
            <span className="brand-x display shrink-0 pb-1 text-[clamp(3rem,10vw,8rem)] leading-none">
              X
            </span>
          </div>
        </div>

        <div className="grid gap-10 border-t border-white/10 py-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-ash">The date</p>
            <p className="mt-3 font-serif text-2xl leading-tight text-bone">{formatEventDate(event.event_date)}</p>
            <p className="mt-2 text-sm text-ash">
              {addressLabel(event)}
              {content.contact.phone ? ` · ${content.contact.phone}` : ""}
            </p>
            <a
              href={`mailto:${content.contact.email}`}
              className="mt-5 inline-flex font-mono text-[10px] uppercase tracking-[0.18em] text-bone underline decoration-blood decoration-1 underline-offset-8 transition-colors hover:text-blood"
            >
              {content.contact.email}
            </a>
          </div>

          <nav aria-label="Footer" className="md:col-span-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-ash">Explore</p>
            <ul className="mt-4 space-y-2.5">
              {([
                ["The invitation", "/#invitation"],
                ["Where & when", "/#details"],
                ["OFUGAGA", "/#ofugaga"],
                ["The night", "/#night"],
                ["Event schedule", "/#schedule"],
                ["The archive", "/#archive"],
                ["First look", "/#trailer"],
                ["Tickets", "/#tickets"],
              ] as const).map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-sm text-bone/70 transition-colors hover:text-bone"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:col-span-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-ash">Legal</p>
            <ul className="mt-4 space-y-2.5">
              {([
                ["Terms", "/legal/terms"],
                ["Privacy", "/legal/privacy"],
                ["Refunds", "/legal/refunds"],
              ] as const).map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-sm text-bone/70 transition-colors hover:text-bone"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-ash">Follow</p>
            {content.contact.socials.length ? (
              <ul className="mt-4 space-y-2.5">
                {content.contact.socials.map((social) => {
                  const handle = socialHandle(social.url);
                  return (
                    <li key={`${social.label}-${social.url}`}>
                      <a
                        href={social.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="block text-sm text-bone/70 transition-colors hover:text-bone"
                      >
                        {social.label}
                        {handle ? (
                          <span className="mt-0.5 block font-mono text-[9px] tracking-[0.08em] text-ash">
                            {handle}
                          </span>
                        ) : null}
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-ash">
                Social channels will be listed here.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-white/10 py-6 font-mono text-[9px] uppercase tracking-[0.16em] text-ash sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} NFCS Art Group. All rights reserved.</p>
          <p>{content.legal.updated}</p>
          <a href="#main" className="transition-colors hover:text-bone">
            Back to top ↑
          </a>
        </div>
      </div>
    </footer>
  );
}
