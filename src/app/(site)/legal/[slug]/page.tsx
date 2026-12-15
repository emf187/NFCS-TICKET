import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { mergeContent } from "@/lib/content";
import { formatEventDay } from "@/lib/dates";
import { getEventRecord } from "@/lib/event";

const LEGAL = {
  terms: { key: "terms", title: "Terms of admission", eyebrow: "Legal / 01" },
  privacy: { key: "privacy", title: "Privacy policy", eyebrow: "Legal / 02" },
  refunds: { key: "refunds", title: "Refunds & cancellations", eyebrow: "Legal / 03" },
} as const;

type LegalSlug = keyof typeof LEGAL;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const entry = LEGAL[slug as LegalSlug];
  if (!entry) return { title: "Legal" };
  const event = await getEventRecord().catch(() => null);
  const city = event?.city?.trim() || "Warri";
  const date = event ? formatEventDay(event.event_date, event.timezone) : "2027";
  return {
    title: entry.title,
    description: `${entry.title} for ART FIESTA AT 10 — ${date}, ${city}.`,
    alternates: { canonical: `/legal/${slug}` },
  };
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const entry = LEGAL[slug as LegalSlug];
  if (!entry) notFound();

  const event = await getEventRecord().catch(() => null);
  const content = mergeContent(event?.content);
  const body = content.legal[entry.key];

  return (
    <article className="min-h-[100svh] bg-ink pb-24 pt-[120px] sm:pt-[150px]">
      <div className="page-shell">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-ash transition-colors hover:text-bone"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to the site
        </Link>

        <header className="mt-7 max-w-3xl border-b border-white/12 pb-8">
          <p className="eyebrow text-blood">{entry.eyebrow}</p>
          <h1 className="display mt-4 text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.9] text-bone">
            {entry.title}
          </h1>
          <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.18em] text-ash">
            {content.legal.updated} · ART FIESTA AT 10 · {event?.city?.trim() || "Warri"}
          </p>
        </header>

        <div className="mt-9 grid gap-12 lg:grid-cols-12">
          <div className="max-w-3xl space-y-5 text-[15px] leading-[1.9] text-bone/65 lg:col-span-8">
            {body.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}

            {process.env.NODE_ENV !== "production" ? (
              <p className="border-l-2 border-blood bg-blood/[0.05] px-4 py-3 text-[12px] leading-relaxed text-ash">
                Internal note: this legal copy is an editable template and must be reviewed by
                qualified Nigerian counsel before launch. It is not legal advice.
              </p>
            ) : null}
          </div>

          <aside className="lg:col-span-4">
            <div className="border border-white/12 bg-coal/30 p-6">
              <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ash">
                Other documents
              </p>
              <ul className="mt-4 space-y-2.5">
                {(Object.keys(LEGAL) as LegalSlug[])
                  .filter((key) => key !== entry.key)
                  .map((key) => (
                    <li key={key}>
                      <Link
                        href={`/legal/${key}`}
                        className="text-sm text-bone/70 transition-colors hover:text-bone"
                      >
                        {LEGAL[key].title}
                      </Link>
                    </li>
                  ))}
              </ul>
              <div className="mt-6 border-t border-white/10 pt-5">
                <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ash">
                  Questions
                </p>
                <a
                  href={`mailto:${content.contact.email}`}
                  className="mt-2 inline-block break-all font-mono text-[10px] text-bone underline decoration-blood decoration-1 underline-offset-4"
                >
                  {content.contact.email}
                </a>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </article>
  );
}
