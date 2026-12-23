"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Trash2,
  Undo2,
} from "lucide-react";
import { MediaField } from "@/components/media-field";
import { saveContentAction } from "@/app/actions/admin";
import type { ArchiveItem, ExperienceItem, HeroSlide, ScheduleItem, SiteContent } from "@/lib/types";

const TABS = [
  { key: "hero", label: "Hero", preview: "/" },
  { key: "feature", label: "Main play", preview: "/#ofugaga" },
  { key: "about", label: "The invitation", preview: "/#invitation" },
  { key: "experience", label: "The night", preview: "/#night" },
  { key: "schedule", label: "Event schedule", preview: "/#schedule" },
  { key: "archive", label: "Archive", preview: "/#archive" },
  { key: "trailer", label: "Trailer", preview: "/#trailer" },
  { key: "tickets", label: "Admissions", preview: "/#tickets" },
  { key: "contact", label: "Contact", preview: "/#contact" },
  { key: "legal", label: "Legal", preview: "/legal/terms" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
  maxLength,
  rows,
  mono,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
  rows?: number;
  mono?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {rows ? (
        <textarea
          id={id}
          rows={rows}
          value={value}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={`field resize-y ${mono ? "font-mono text-[12px]" : ""}`}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={`field ${mono ? "font-mono text-[12px]" : ""}`}
        />
      )}
      {hint ? <p className="mt-1.5 text-[10px] leading-relaxed text-ash">{hint}</p> : null}
    </div>
  );
}

function Paragraphs({
  label,
  values,
  onChange,
  max = 8,
  hint,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  max?: number;
  hint?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="field-label !mb-0">{label}</span>
        <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
          {values.length} / {max}
        </span>
      </div>
      {hint ? <p className="mt-1.5 text-[10px] leading-relaxed text-ash">{hint}</p> : null}
      <div className="mt-2 space-y-2">
        {values.map((paragraph, index) => (
          <div key={index} className="flex gap-2">
            <textarea
              rows={3}
              value={paragraph}
              maxLength={1500}
              onChange={(event) =>
                onChange(values.map((item, i) => (i === index ? event.target.value : item)))
              }
              className="field resize-y text-[13px]"
              aria-label={`${label} paragraph ${index + 1}`}
            />
            <button
              type="button"
              onClick={() => onChange(values.filter((_, i) => i !== index))}
              className="inline-flex w-10 shrink-0 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-blood"
              aria-label={`Remove paragraph ${index + 1}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        ))}
      </div>
      {values.length < max ? (
        <button
          type="button"
          onClick={() => onChange([...values, ""])}
          className="mt-2 inline-flex items-center gap-1.5 border border-white/15 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
        >
          <Plus className="h-3 w-3" aria-hidden /> Add paragraph
        </button>
      ) : null}
    </div>
  );
}

function Card({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-white/12 bg-coal/25 p-5 sm:p-6">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">{title}</h2>
      {hint ? <p className="mt-2 max-w-2xl text-[11px] leading-relaxed text-ash">{hint}</p> : null}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

export function ContentEditor({ initialContent }: { initialContent: SiteContent }) {
  const router = useRouter();
  const [content, setContent] = useState<SiteContent>(initialContent);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initialContent));
  const [tab, setTab] = useState<TabKey>("hero");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const dirty = useMemo(() => JSON.stringify(content) !== baseline, [content, baseline]);
  const activeTab = TABS.find((entry) => entry.key === tab) ?? TABS[0];

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function patch<K extends keyof SiteContent>(key: K, value: Partial<SiteContent[K]>) {
    setContent((current) => ({ ...current, [key]: { ...current[key], ...value } }));
  }

  function setTabSafe(next: TabKey) {
    setTab(next);
    setError("");
    setNotice("");
  }

  function updateArchive(id: string, value: Partial<ArchiveItem>) {
    setContent((current) => ({
      ...current,
      archive: {
        ...current.archive,
        items: current.archive.items.map((item) =>
          item.id === id ? { ...item, ...value } : item,
        ),
      },
    }));
  }

  function addArchiveItem() {
    setContent((current) => ({
      ...current,
      archive: {
        ...current.archive,
        items: [
          ...current.archive.items,
          {
            id: typeof crypto !== "undefined" ? crypto.randomUUID() : `item-${Date.now()}`,
            imageUrl: "",
            year: "",
            title: "",
            caption: "",
          },
        ],
      },
    }));
  }

  function moveArchive(index: number, direction: -1 | 1) {
    setContent((current) => {
      const items = [...current.archive.items];
      const target = index + direction;
      if (target < 0 || target >= items.length) return current;
      const moving = items[index];
      const displaced = items[target];
      if (!moving || !displaced) return current;
      items[index] = displaced;
      items[target] = moving;
      return { ...current, archive: { ...current.archive, items } };
    });
  }

  function movePaymentWindow(index: number, direction: -1 | 1) {
    setContent((current) => {
      const items = [...current.tickets.paymentWindows];
      const target = index + direction;
      if (target < 0 || target >= items.length) return current;
      const moving = items[index];
      const displaced = items[target];
      if (!moving || !displaced) return current;
      items[index] = displaced;
      items[target] = moving;
      return { ...current, tickets: { ...current.tickets, paymentWindows: items } };
    });
  }

  function updateHeroSlide(id: string, value: Partial<HeroSlide>) {
    setContent((current) => ({
      ...current,
      hero: {
        ...current.hero,
        slides: current.hero.slides.map((slide) =>
          slide.id === id ? { ...slide, ...value } : slide,
        ),
      },
    }));
  }

  function addHeroSlide() {
    setContent((current) => ({
      ...current,
      hero: {
        ...current.hero,
        slides: [
          ...current.hero.slides,
          {
            id: typeof crypto !== "undefined" ? crypto.randomUUID() : `slide-${Date.now()}`,
            imageUrl: "",
            label: "",
            alt: "",
          },
        ],
      },
    }));
  }

  function moveHeroSlide(index: number, direction: -1 | 1) {
    setContent((current) => {
      const slides = [...current.hero.slides];
      const target = index + direction;
      if (target < 0 || target >= slides.length) return current;
      const moving = slides[index];
      const displaced = slides[target];
      if (!moving || !displaced) return current;
      slides[index] = displaced;
      slides[target] = moving;
      return { ...current, hero: { ...current.hero, slides } };
    });
  }

  function updateExperience(id: string, value: Partial<ExperienceItem>) {
    setContent((current) => ({
      ...current,
      experience: {
        ...current.experience,
        items: current.experience.items.map((item) =>
          item.id === id ? { ...item, ...value } : item,
        ),
      },
    }));
  }

  function addExperienceItem() {
    setContent((current) => ({
      ...current,
      experience: {
        ...current.experience,
        items: [
          ...current.experience.items,
          {
            id: typeof crypto !== "undefined" ? crypto.randomUUID() : `act-${Date.now()}`,
            act: `Act ${current.experience.items.length + 1}`,
            title: "",
            description: "",
            imageUrl: "",
            imageAlt: "",
          },
        ],
      },
    }));
  }

  function updateScheduleItem(id: string, value: Partial<ScheduleItem>) {
    setContent((current) => ({
      ...current,
      schedule: {
        ...current.schedule,
        items: current.schedule.items.map((item) =>
          item.id === id ? { ...item, ...value } : item,
        ),
      },
    }));
  }

  function addScheduleItem() {
    setContent((current) => ({
      ...current,
      schedule: {
        ...current.schedule,
        items: [
          ...current.schedule.items,
          {
            id: typeof crypto !== "undefined" ? crypto.randomUUID() : `schedule-${Date.now()}`,
            time: "",
            title: "",
            tag: "",
            description: "",
            posterUrl: "",
            posterAlt: "",
          },
        ],
      },
    }));
  }

  function moveScheduleItem(index: number, direction: -1 | 1) {
    setContent((current) => {
      const items = [...current.schedule.items];
      const target = index + direction;
      if (target < 0 || target >= items.length) return current;
      const moving = items[index];
      const displaced = items[target];
      if (!moving || !displaced) return current;
      items[index] = displaced;
      items[target] = moving;
      return { ...current, schedule: { ...current.schedule, items } };
    });
  }

  async function save() {
    setError("");
    setNotice("");

    if (content.feature.name.trim().length < 1) {
      setTab("feature");
      setError("The main play needs a name.");
      return;
    }
    const badExperience = content.experience.items.findIndex(
      (item) => !item.act.trim() || !item.title.trim() || !item.imageUrl.trim(),
    );
    if (badExperience !== -1) {
      setTab("experience");
      setError(`Complete act ${badExperience + 1}: it needs an act label, a title and an image.`);
      return;
    }
    const badSchedule = content.schedule.items.findIndex(
      (item) => !item.title.trim() || !item.posterUrl.trim(),
    );
    if (badSchedule !== -1) {
      setTab("schedule");
      setError(
        `Complete schedule item ${badSchedule + 1}: it needs a title and a poster image.`,
      );
      return;
    }
    const badSlide = content.hero.slides.findIndex((slide) => !slide.imageUrl.trim());
    if (badSlide !== -1) {
      setTab("hero");
      setError(`Hero slide ${badSlide + 1} needs an image. Upload one or remove the slide.`);
      return;
    }
    const badArchive = content.archive.items.findIndex(
      (item) => !item.imageUrl.trim() || !item.year.trim() || !item.title.trim(),
    );
    if (badArchive !== -1) {
      setTab("archive");
      setError(
        `Archive item ${badArchive + 1} needs a poster image, a year and a title. Fill it in or remove it.`,
      );
      return;
    }
    const badWindow = content.tickets.paymentWindows.findIndex(
      (item) => !item.label.trim() || !/^https?:\/\/[^\s]+$/i.test(item.url.trim()),
    );
    if (badWindow !== -1) {
      setTab("tickets");
      setError(
        `Payment window ${badWindow + 1} needs a label and a full http(s) Paystack link. Fill it in or remove it.`,
      );
      return;
    }

    setSaving(true);
    try {
      const result = await saveContentAction(content);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBaseline(JSON.stringify(content));
      setNotice(result.message ?? "Site content published.");
      router.refresh();
    } catch {
      setError("Could not publish the content. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    setContent(JSON.parse(baseline) as SiteContent);
    setError("");
    setNotice("Unsaved changes discarded.");
  }

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">Site content</p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            THE EDITING ROOM.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-bone/50">
            The hero film and past-edition slideshow, the main-play poster, the trailer and the
            ten-year archive all live here. Uploads go straight to Supabase Storage. Empty fields
            fall back to the built-in editorial copy.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={activeTab.preview}
            target="_blank"
            className="btn-ghost !px-4 !py-3"
          >
            Preview <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="btn-primary !px-4 !py-3 disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Publishing
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden /> Publish content
              </>
            )}
          </button>
        </div>
      </header>

      {notice ? (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-3 border border-emerald-500/30 bg-emerald-500/[0.05] px-4 py-2.5"
        >
          <p className="text-[12px] text-bone/80">{notice}</p>
          <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-4 border-l-2 border-blood bg-blood/10 px-4 py-3 text-[12px] leading-relaxed text-bone/85"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <nav aria-label="Content sections" className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {TABS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTabSafe(entry.key)}
              aria-current={tab === entry.key ? "true" : undefined}
              className={`shrink-0 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] transition-colors ${
                tab === entry.key
                  ? "bg-bone text-ink"
                  : "text-ash hover:bg-white/5 hover:text-bone"
              }`}
            >
              {entry.label}
            </button>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {dirty ? (
            <span className="border border-blood/50 px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.14em] text-blood">
              Unsaved
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.14em] text-emerald-300">
              <Check className="h-3 w-3" aria-hidden /> Saved
            </span>
          )}
          {dirty ? (
            <button
              type="button"
              onClick={discard}
              className="inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.12em] text-ash transition-colors hover:text-bone"
            >
              <Undo2 className="h-3 w-3" aria-hidden /> Discard
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {tab === "hero" ? (
          <>
            <Card
              title="The opening frame"
              hint="The headline accepts line breaks. The accent phrase must appear exactly inside the headline to be set in red serif type."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="hero-eyebrow"
                  label="Eyebrow"
                  value={content.hero.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("hero", { eyebrow: value })}
                />
                <Field
                  id="hero-accent"
                  label="Accent phrase"
                  value={content.hero.accent}
                  maxLength={80}
                  onChange={(value) => patch("hero", { accent: value })}
                  hint="A word or phrase already present in the headline."
                />
                <div className="sm:col-span-2">
                  <Field
                    id="hero-headline"
                    label="Headline"
                    value={content.hero.headline}
                    rows={3}
                    maxLength={200}
                    onChange={(value) => patch("hero", { headline: value })}
                    hint="Use line breaks to control the stack. Example: THE NIGHT↵WILL REMEMBER."
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="hero-support"
                    label="Supporting line"
                    value={content.hero.support}
                    rows={3}
                    maxLength={400}
                    onChange={(value) => patch("hero", { support: value })}
                  />
                </div>
              </div>
            </Card>

            <Card
              title="Hero film & poster"
              hint="The film autoplays muted, looping behind the poster. Keep it short and compressed; phones should not download more than they must."
            >
              <MediaField
                id="hero-poster"
                label="Hero poster image"
                kind="image"
                value={content.hero.posterUrl}
                onChange={(value) => patch("hero", { posterUrl: value })}
                hint="The first frame. Also used as the video poster and social fallback."
              />
              <MediaField
                id="hero-video"
                label="Hero background film"
                kind="video"
                value={content.hero.videoUrl}
                onChange={(value) => patch("hero", { videoUrl: value })}
                hint="Silent, under 15 seconds is ideal. If this is empty, the poster remains."
              />
            </Card>

            <Card
              title="Past-edition slideshow"
              hint="Posters from previous ART FIESTA editions crossfade behind the hero every few seconds. While at least one slide has an image, the slideshow replaces the poster and film above. Remove every slide to return to the film."
            >
              {content.hero.slides.length === 0 ? (
                <p className="border border-dashed border-white/15 p-5 text-[12px] leading-relaxed text-ash">
                  No slides right now. The hero is using the poster and film above. Add a slide to
                  start the past-edition crossfade.
                </p>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                {content.hero.slides.map((slide, index) => (
                  <article key={slide.id} className="border border-white/12 bg-coal/25 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-blood">
                        Slide {String(index + 1).padStart(2, "0")}
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveHeroSlide(index, -1)}
                          disabled={index === 0}
                          aria-label="Move slide earlier"
                          className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveHeroSlide(index, 1)}
                          disabled={index === content.hero.slides.length - 1}
                          aria-label="Move slide later"
                          className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patch("hero", {
                              slides: content.hero.slides.filter((entry) => entry.id !== slide.id),
                            })
                          }
                          aria-label="Remove hero slide"
                          className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-blood"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3">
                      <MediaField
                        id={`hero-slide-image-${slide.id}`}
                        label="Poster image"
                        kind="image"
                        value={slide.imageUrl}
                        onChange={(value) => updateHeroSlide(slide.id, { imageUrl: value })}
                      />
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field
                        id={`hero-slide-label-${slide.id}`}
                        label="Label"
                        value={slide.label}
                        maxLength={120}
                        onChange={(value) => updateHeroSlide(slide.id, { label: value })}
                        placeholder="ART FIESTA IX · EVOKE"
                      />
                      <Field
                        id={`hero-slide-alt-${slide.id}`}
                        label="Alt text"
                        value={slide.alt}
                        maxLength={300}
                        onChange={(value) => updateHeroSlide(slide.id, { alt: value })}
                        placeholder="Describe the poster for screen readers."
                      />
                    </div>
                  </article>
                ))}
              </div>

              {content.hero.slides.length < 8 ? (
                <button
                  type="button"
                  onClick={addHeroSlide}
                  className="inline-flex items-center gap-2 border border-dashed border-white/20 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden /> Add a slide
                </button>
              ) : null}
            </Card>
          </>
        ) : null}

        {tab === "feature" ? (
          <>
            <Card
              title="The main play"
              hint="OFUGAGA is the centre of the night. This block drives the feature section and the poster shown across the site."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="feature-eyebrow"
                  label="Eyebrow"
                  value={content.feature.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("feature", { eyebrow: value })}
                />
                <Field
                  id="feature-label"
                  label="Label"
                  value={content.feature.label}
                  maxLength={80}
                  onChange={(value) => patch("feature", { label: value })}
                />
                <Field
                  id="feature-name"
                  label="Play name"
                  value={content.feature.name}
                  maxLength={80}
                  onChange={(value) => patch("feature", { name: value })}
                />
                <Field
                  id="feature-presented"
                  label="Presented by"
                  value={content.feature.presentedBy}
                  maxLength={160}
                  onChange={(value) => patch("feature", { presentedBy: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="feature-logline"
                    label="Logline"
                    value={content.feature.logline}
                    maxLength={300}
                    onChange={(value) => patch("feature", { logline: value })}
                  />
                </div>
              </div>

              <Paragraphs
                label="Body copy"
                values={content.feature.body}
                max={6}
                onChange={(body) => patch("feature", { body })}
              />
            </Card>

            <Card title="Artwork">
              <MediaField
                id="feature-poster"
                label="Main poster (portrait)"
                kind="image"
                value={content.feature.posterUrl}
                onChange={(value) => patch("feature", { posterUrl: value })}
                hint="Use the finished poster art. Portrait crops work best."
              />
              <Field
                id="feature-poster-alt"
                label="Poster description (alt text)"
                value={content.feature.posterAlt}
                maxLength={300}
                onChange={(value) => patch("feature", { posterAlt: value })}
                hint="Describe the image for screen readers and search engines."
              />
              <MediaField
                id="feature-backdrop"
                label="Backdrop image (landscape)"
                kind="image"
                value={content.feature.backdropUrl}
                onChange={(value) => patch("feature", { backdropUrl: value })}
                hint="A wider atmospheric still behind the play copy."
              />
            </Card>

            <Card title="Play details & call to action">
              <div className="space-y-2">
                {content.feature.details.map((detail, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.6fr_auto]">
                    <input
                      type="text"
                      value={detail.label}
                      maxLength={80}
                      aria-label={`Detail ${index + 1} label`}
                      placeholder="Label"
                      onChange={(event) =>
                        patch("feature", {
                          details: content.feature.details.map((item, i) =>
                            i === index ? { ...item, label: event.target.value } : item,
                          ),
                        })
                      }
                      className="field text-[12px]"
                    />
                    <input
                      type="text"
                      value={detail.value}
                      maxLength={160}
                      aria-label={`Detail ${index + 1} value`}
                      placeholder="Value"
                      onChange={(event) =>
                        patch("feature", {
                          details: content.feature.details.map((item, i) =>
                            i === index ? { ...item, value: event.target.value } : item,
                          ),
                        })
                      }
                      className="field text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patch("feature", {
                          details: content.feature.details.filter((_, i) => i !== index),
                        })
                      }
                      className="inline-flex h-[44px] w-[44px] items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-blood"
                      aria-label={`Remove detail ${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
              {content.feature.details.length < 8 ? (
                <button
                  type="button"
                  onClick={() =>
                    patch("feature", {
                      details: [...content.feature.details, { label: "", value: "" }],
                    })
                  }
                  className="inline-flex items-center gap-1.5 border border-white/15 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                >
                  <Plus className="h-3 w-3" aria-hidden /> Add detail
                </button>
              ) : null}
              <p className="mt-2 text-[10px] leading-relaxed text-ash">
                Date and venue are appended automatically from Settings. Add only extra details
                here, such as format or presented by.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="feature-cta-label"
                  label="Button label"
                  value={content.feature.ctaLabel}
                  maxLength={80}
                  onChange={(value) => patch("feature", { ctaLabel: value })}
                />
                <Field
                  id="feature-cta-href"
                  label="Button link"
                  value={content.feature.ctaHref}
                  maxLength={300}
                  onChange={(value) => patch("feature", { ctaHref: value })}
                  hint="Use #tickets or a full https:// URL."
                />
              </div>
            </Card>
          </>
        ) : null}

        {tab === "about" ? (
          <>
            <Card title="The invitation">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="about-eyebrow"
                  label="Eyebrow"
                  value={content.about.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("about", { eyebrow: value })}
                />
                <Field
                  id="about-accent"
                  label="Accent phrase"
                  value={content.about.accent}
                  maxLength={80}
                  onChange={(value) => patch("about", { accent: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="about-title"
                    label="Title"
                    value={content.about.title}
                    rows={3}
                    maxLength={200}
                    onChange={(value) => patch("about", { title: value })}
                    hint="Line breaks stack the heading. The accent phrase is set in red serif."
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="about-quote"
                    label="Pull quote"
                    value={content.about.quote}
                    maxLength={300}
                    onChange={(value) => patch("about", { quote: value })}
                  />
                </div>
              </div>
              <Paragraphs
                label="Body copy"
                values={content.about.body}
                max={8}
                onChange={(body) => patch("about", { body })}
              />
            </Card>

            <Card title="The room">
              <MediaField
                id="about-image"
                label="Invitation image"
                kind="image"
                value={content.about.imageUrl}
                onChange={(value) => patch("about", { imageUrl: value })}
                hint="A wide, atmospheric frame. The theatre photograph is the default."
              />
              <Field
                id="about-image-alt"
                label="Image description (alt text)"
                value={content.about.imageAlt}
                maxLength={300}
                onChange={(value) => patch("about", { imageAlt: value })}
              />
            </Card>
          </>
        ) : null}

        {tab === "experience" ? (
          <>
            <Card
              title="The night, in acts"
              hint="Each act gets an image and a short description. Keep three to five acts for rhythm."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="exp-eyebrow"
                  label="Eyebrow"
                  value={content.experience.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("experience", { eyebrow: value })}
                />
                <Field
                  id="exp-accent"
                  label="Accent phrase"
                  value={content.experience.accent}
                  maxLength={80}
                  onChange={(value) => patch("experience", { accent: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="exp-title"
                    label="Title"
                    value={content.experience.title}
                    rows={3}
                    maxLength={200}
                    onChange={(value) => patch("experience", { title: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="exp-intro"
                    label="Introduction"
                    value={content.experience.intro}
                    rows={3}
                    maxLength={500}
                    onChange={(value) => patch("experience", { intro: value })}
                  />
                </div>
              </div>
            </Card>

            {content.experience.items.map((item, index) => (
              <section key={item.id} className="border border-white/12 bg-coal/25 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">
                    Act {String(index + 1).padStart(2, "0")}
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      patch("experience", {
                        items: content.experience.items.filter((entry) => entry.id !== item.id),
                      })
                    }
                    className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash transition-colors hover:text-blood"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden /> Remove
                  </button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    id={`exp-act-${item.id}`}
                    label="Act label"
                    value={item.act}
                    maxLength={40}
                    onChange={(value) => updateExperience(item.id, { act: value })}
                  />
                  <Field
                    id={`exp-title-${item.id}`}
                    label="Title"
                    value={item.title}
                    maxLength={80}
                    onChange={(value) => updateExperience(item.id, { title: value })}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      id={`exp-desc-${item.id}`}
                      label="Description"
                      value={item.description}
                      rows={3}
                      maxLength={600}
                      onChange={(value) => updateExperience(item.id, { description: value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <MediaField
                      id={`exp-image-${item.id}`}
                      label="Image"
                      kind="image"
                      value={item.imageUrl}
                      onChange={(value) => updateExperience(item.id, { imageUrl: value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Field
                      id={`exp-alt-${item.id}`}
                      label="Image description (alt text)"
                      value={item.imageAlt}
                      maxLength={300}
                      onChange={(value) => updateExperience(item.id, { imageAlt: value })}
                    />
                  </div>
                </div>
              </section>
            ))}

            {content.experience.items.length < 6 ? (
              <button
                type="button"
                onClick={addExperienceItem}
                className="inline-flex items-center gap-2 border border-dashed border-white/20 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add an act
              </button>
            ) : null}
          </>
        ) : null}

        {tab === "schedule" ? (
          <>
            <Card
              title="Event schedule"
              hint="This running order appears in the Event Schedule section of the homepage and in every official ticket email, in this order. Add an optional time once confirmed; blank times show as 'Time to be announced'."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="schedule-eyebrow"
                  label="Eyebrow"
                  value={content.schedule.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("schedule", { eyebrow: value })}
                />
                <Field
                  id="schedule-accent"
                  label="Accent phrase"
                  value={content.schedule.accent}
                  maxLength={80}
                  onChange={(value) => patch("schedule", { accent: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="schedule-title"
                    label="Title"
                    value={content.schedule.title}
                    rows={3}
                    maxLength={200}
                    onChange={(value) => patch("schedule", { title: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="schedule-intro"
                    label="Introduction"
                    value={content.schedule.intro}
                    rows={3}
                    maxLength={500}
                    onChange={(value) => patch("schedule", { intro: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="schedule-note"
                    label="Note"
                    value={content.schedule.note}
                    rows={2}
                    maxLength={400}
                    hint="Shown under the intro on the homepage and at the bottom of the email schedule."
                    onChange={(value) => patch("schedule", { note: value })}
                  />
                </div>
              </div>
            </Card>

            {content.schedule.items.map((item, index) => (
              <section key={item.id} className="border border-white/12 bg-coal/25 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">
                    Item {String(index + 1).padStart(2, "0")}
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveScheduleItem(index, -1)}
                      disabled={index === 0}
                      aria-label="Move earlier"
                      className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveScheduleItem(index, 1)}
                      disabled={index === content.schedule.items.length - 1}
                      aria-label="Move later"
                      className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patch("schedule", {
                          items: content.schedule.items.filter((entry) => entry.id !== item.id),
                        })
                      }
                      aria-label="Remove schedule item"
                      className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-blood"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden />
                    </button>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Field
                      id={`schedule-item-title-${item.id}`}
                      label="Title"
                      value={item.title}
                      maxLength={100}
                      placeholder="Poetry Performance"
                      onChange={(value) => updateScheduleItem(item.id, { title: value })}
                    />
                  </div>
                  <Field
                    id={`schedule-item-tag-${item.id}`}
                    label="Tag"
                    value={item.tag}
                    maxLength={60}
                    placeholder="Dance"
                    onChange={(value) => updateScheduleItem(item.id, { tag: value })}
                  />
                  <Field
                    id={`schedule-item-time-${item.id}`}
                    label="Time"
                    value={item.time}
                    maxLength={40}
                    placeholder="1:00 pm"
                    hint="Leave blank to show 'Time to be announced'."
                    onChange={(value) => updateScheduleItem(item.id, { time: value })}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      id={`schedule-item-desc-${item.id}`}
                      label="Description"
                      value={item.description}
                      rows={2}
                      maxLength={500}
                      onChange={(value) => updateScheduleItem(item.id, { description: value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <MediaField
                      id={`schedule-item-poster-${item.id}`}
                      label="Poster"
                      kind="image"
                      value={item.posterUrl}
                      onChange={(value) => updateScheduleItem(item.id, { posterUrl: value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Field
                      id={`schedule-item-alt-${item.id}`}
                      label="Poster description (alt text)"
                      value={item.posterAlt}
                      maxLength={300}
                      onChange={(value) => updateScheduleItem(item.id, { posterAlt: value })}
                    />
                  </div>
                </div>
              </section>
            ))}

            {content.schedule.items.length < 20 ? (
              <button
                type="button"
                onClick={addScheduleItem}
                className="inline-flex items-center gap-2 border border-dashed border-white/20 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add a schedule item
              </button>
            ) : null}
          </>
        ) : null}

        {tab === "archive" ? (
          <>
            <Card
              title="A decade in frame"
              hint="This is the ten-year retrospective gallery. It ships with 111 photographs and seven archive films across four collections. Each item carries a collection, a year, a title and an optional caption. Upload a poster and an MP4/WebM clip to add or replace a film; use the arrows to reorder."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="archive-eyebrow"
                  label="Eyebrow"
                  value={content.archive.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("archive", { eyebrow: value })}
                />
                <Field
                  id="archive-accent"
                  label="Accent phrase"
                  value={content.archive.accent}
                  maxLength={80}
                  onChange={(value) => patch("archive", { accent: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="archive-title"
                    label="Title"
                    value={content.archive.title}
                    rows={3}
                    maxLength={200}
                    onChange={(value) => patch("archive", { title: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="archive-intro"
                    label="Introduction"
                    value={content.archive.intro}
                    rows={3}
                    maxLength={500}
                    onChange={(value) => patch("archive", { intro: value })}
                  />
                </div>
              </div>
            </Card>

            {content.archive.items.length === 0 ? (
              <div className="border border-dashed border-white/15 p-8 text-center">
                <p className="display text-2xl text-bone">THE ARCHIVE IS EMPTY.</p>
                <p className="mx-auto mt-3 max-w-md text-[12px] leading-relaxed text-ash">
                  Add the first real photograph or film. Each item can carry a collection, the
                  year, a title and a caption. Do not invent editions or images.
                </p>
                <button
                  type="button"
                  onClick={addArchiveItem}
                  className="btn-primary mt-5 !px-4 !py-3"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden /> Add first item
                </button>
              </div>
            ) : null}

            <div className="grid gap-5 lg:grid-cols-2">
              {content.archive.items.map((item, index) => (
                <article key={item.id} className="border border-white/12 bg-coal/25 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-blood">
                      Item {String(index + 1).padStart(2, "0")}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveArchive(index, -1)}
                        disabled={index === 0}
                        aria-label="Move earlier"
                        className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveArchive(index, 1)}
                        disabled={index === content.archive.items.length - 1}
                        aria-label="Move later"
                        className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patch("archive", {
                            items: content.archive.items.filter((entry) => entry.id !== item.id),
                          })
                        }
                        aria-label="Remove archive item"
                        className="inline-flex h-7 w-7 items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-blood"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <MediaField
                      id={`archive-image-${item.id}`}
                      label="Photograph / video poster"
                      kind="image"
                      value={item.imageUrl}
                      onChange={(value) => updateArchive(item.id, { imageUrl: value })}
                    />
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field
                      id={`archive-collection-${item.id}`}
                      label="Collection"
                      value={item.collection ?? ""}
                      maxLength={60}
                      onChange={(value) => updateArchive(item.id, { collection: value })}
                      placeholder="ART FIESTA 2025"
                    />
                    <Field
                      id={`archive-year-${item.id}`}
                      label="Year"
                      value={item.year}
                      maxLength={20}
                      onChange={(value) => updateArchive(item.id, { year: value })}
                      placeholder="2026"
                    />
                  </div>
                  <div className="mt-3">
                    <Field
                      id={`archive-title-${item.id}`}
                      label="Title"
                      value={item.title}
                      maxLength={120}
                      onChange={(value) => updateArchive(item.id, { title: value })}
                      placeholder="Edition name or milestone"
                    />
                  </div>
                  <div className="mt-3">
                    <MediaField
                      id={`archive-video-${item.id}`}
                      label="Video clip (optional)"
                      kind="video"
                      value={item.videoUrl ?? ""}
                      onChange={(value) => updateArchive(item.id, { videoUrl: value })}
                      hint="Leave empty for a still photograph. A film needs both a poster image above and a clip here."
                    />
                  </div>
                  <div className="mt-3">
                    <Field
                      id={`archive-caption-${item.id}`}
                      label="Caption"
                      value={item.caption}
                      rows={2}
                      maxLength={400}
                      onChange={(value) => updateArchive(item.id, { caption: value })}
                      placeholder="Optional context: venue, cast, a memory."
                    />
                  </div>
                </article>
              ))}
            </div>

            {content.archive.items.length > 0 && content.archive.items.length < 200 ? (
              <button
                type="button"
                onClick={addArchiveItem}
                className="inline-flex items-center gap-2 border border-dashed border-white/20 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add another item
              </button>
            ) : null}
          </>
        ) : null}

        {tab === "trailer" ? (
          <>
            <Card
              title="The first look"
              hint="The trailer opens in a full-screen player on the homepage. Upload the final cut here when it is ready — the site already works with the built-in teaser."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="trailer-eyebrow"
                  label="Eyebrow"
                  value={content.trailer.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("trailer", { eyebrow: value })}
                />
                <Field
                  id="trailer-duration"
                  label="Duration label"
                  value={content.trailer.duration}
                  maxLength={20}
                  onChange={(value) => patch("trailer", { duration: value })}
                  placeholder="00:20"
                />
                <div className="sm:col-span-2">
                  <Field
                    id="trailer-title"
                    label="Title"
                    value={content.trailer.title}
                    maxLength={200}
                    onChange={(value) => patch("trailer", { title: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="trailer-description"
                    label="Description"
                    value={content.trailer.description}
                    rows={3}
                    maxLength={500}
                    onChange={(value) => patch("trailer", { description: value })}
                  />
                </div>
              </div>
            </Card>

            <Card title="Video & poster">
              <MediaField
                id="trailer-video"
                label="Trailer video"
                kind="video"
                value={content.trailer.videoUrl}
                onChange={(value) => patch("trailer", { videoUrl: value })}
                hint="MP4 with H.264 is the safest format. Keep it under 200 MB."
              />
              <MediaField
                id="trailer-poster"
                label="Trailer poster"
                kind="image"
                value={content.trailer.posterUrl}
                onChange={(value) => patch("trailer", { posterUrl: value })}
                hint="Shown before playback and while the trailer loads."
              />
            </Card>
          </>
        ) : null}

        {tab === "tickets" ? (
          <>
            <Card
              title="Admissions copy"
              hint="This is only the wording around the box office. Categories, prices and capacity are managed under Categories and Settings — never here."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="tickets-eyebrow"
                  label="Eyebrow"
                  value={content.tickets.eyebrow}
                  maxLength={120}
                  onChange={(value) => patch("tickets", { eyebrow: value })}
                />
                <Field
                  id="tickets-accent"
                  label="Accent phrase"
                  value={content.tickets.accent}
                  maxLength={80}
                  onChange={(value) => patch("tickets", { accent: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="tickets-title"
                    label="Title"
                    value={content.tickets.title}
                    rows={3}
                    maxLength={200}
                    onChange={(value) => patch("tickets", { title: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="tickets-note"
                    label="Note"
                    value={content.tickets.note}
                    rows={3}
                    maxLength={500}
                    onChange={(value) => patch("tickets", { note: value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Field
                    id="tickets-soldout"
                    label="Sold-out message"
                    value={content.tickets.soldOut}
                    rows={2}
                    maxLength={500}
                    onChange={(value) => patch("tickets", { soldOut: value })}
                  />
                </div>
              </div>
            </Card>

            <Card
              title="Legacy payment links"
              hint="Optional external links, kept only for legacy claims. The built-in Paystack API checkout sells Regular and Premium tickets and should normally be used instead. Leave this list empty to hide it from Admissions."
            >
              {content.tickets.paymentWindows.length === 0 ? (
                <p className="text-[11px] leading-relaxed text-ash">
                  No payment windows yet. Add one when you have a live Paystack link.
                </p>
              ) : null}
              <div className="space-y-3">
                {content.tickets.paymentWindows.map((window, index) => (
                  <div key={window.id} className="border border-white/10 bg-ink/40 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                        Window {String(index + 1).padStart(2, "0")}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => movePaymentWindow(index, -1)}
                          disabled={index === 0}
                          className="inline-flex h-8 w-8 items-center justify-center border border-white/10 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                          aria-label={`Move payment window ${index + 1} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePaymentWindow(index, 1)}
                          disabled={index === content.tickets.paymentWindows.length - 1}
                          className="inline-flex h-8 w-8 items-center justify-center border border-white/10 text-ash transition-colors hover:border-blood hover:text-bone disabled:opacity-30"
                          aria-label={`Move payment window ${index + 1} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patch("tickets", {
                              paymentWindows: content.tickets.paymentWindows.filter(
                                (entry) => entry.id !== window.id,
                              ),
                            })
                          }
                          className="inline-flex h-8 w-8 items-center justify-center border border-white/10 text-ash transition-colors hover:border-blood hover:text-bone"
                          aria-label={`Remove payment window ${index + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field
                        id={`payment-window-label-${window.id}`}
                        label="Label"
                        value={window.label}
                        maxLength={80}
                        placeholder="Premium seats"
                        onChange={(value) =>
                          patch("tickets", {
                            paymentWindows: content.tickets.paymentWindows.map((entry) =>
                              entry.id === window.id ? { ...entry, label: value } : entry,
                            ),
                          })
                        }
                      />
                      <Field
                        id={`payment-window-url-${window.id}`}
                        label="Paystack link"
                        value={window.url}
                        maxLength={600}
                        mono
                        placeholder="https://paystack.shop/pay/…"
                        onChange={(value) =>
                          patch("tickets", {
                            paymentWindows: content.tickets.paymentWindows.map((entry) =>
                              entry.id === window.id ? { ...entry, url: value } : entry,
                            ),
                          })
                        }
                      />
                      <div className="sm:col-span-2">
                        <Field
                          id={`payment-window-description-${window.id}`}
                          label="Short description"
                          value={window.description}
                          rows={2}
                          maxLength={300}
                          onChange={(value) =>
                            patch("tickets", {
                              paymentWindows: content.tickets.paymentWindows.map((entry) =>
                                entry.id === window.id ? { ...entry, description: value } : entry,
                              ),
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {content.tickets.paymentWindows.length < 8 ? (
                <button
                  type="button"
                  onClick={() =>
                    patch("tickets", {
                      paymentWindows: [
                        ...content.tickets.paymentWindows,
                        {
                          id:
                            typeof crypto !== "undefined"
                              ? crypto.randomUUID()
                              : `payment-window-${Date.now()}`,
                          label: "",
                          description: "",
                          url: "",
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1.5 border border-white/15 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                >
                  <Plus className="h-3 w-3" aria-hidden /> Add payment window
                </button>
              ) : null}
            </Card>
          </>
        ) : null}

        {tab === "contact" ? (
          <>
            <Card title="Contact">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="contact-email"
                  label="Email"
                  value={content.contact.email}
                  maxLength={200}
                  onChange={(value) => patch("contact", { email: value })}
                />
                <Field
                  id="contact-phone"
                  label="Phone"
                  value={content.contact.phone}
                  maxLength={60}
                  onChange={(value) => patch("contact", { phone: value })}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="contact-location"
                    label="Location line"
                    value={content.contact.location}
                    maxLength={160}
                    onChange={(value) => patch("contact", { location: value })}
                  />
                </div>
              </div>
            </Card>

            <Card title="Social links">
              {content.contact.socials.length === 0 ? (
                <p className="text-[11px] leading-relaxed text-ash">
                  No social links yet. Add only accounts that are actually live.
                </p>
              ) : null}
              <div className="space-y-2">
                {content.contact.socials.map((social, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                    <input
                      type="text"
                      value={social.label}
                      maxLength={60}
                      aria-label={`Social link ${index + 1} label`}
                      placeholder="Instagram"
                      onChange={(event) =>
                        patch("contact", {
                          socials: content.contact.socials.map((item, i) =>
                            i === index ? { ...item, label: event.target.value } : item,
                          ),
                        })
                      }
                      className="field text-[12px]"
                    />
                    <input
                      type="url"
                      value={social.url}
                      maxLength={500}
                      aria-label={`Social link ${index + 1} URL`}
                      placeholder="https://instagram.com/…"
                      onChange={(event) =>
                        patch("contact", {
                          socials: content.contact.socials.map((item, i) =>
                            i === index ? { ...item, url: event.target.value } : item,
                          ),
                        })
                      }
                      className="field font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patch("contact", {
                          socials: content.contact.socials.filter((_, i) => i !== index),
                        })
                      }
                      className="inline-flex h-[44px] w-[44px] items-center justify-center border border-white/12 text-ash transition-colors hover:border-blood hover:text-blood"
                      aria-label={`Remove social link ${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
              {content.contact.socials.length < 8 ? (
                <button
                  type="button"
                  onClick={() =>
                    patch("contact", {
                      socials: [...content.contact.socials, { label: "", url: "" }],
                    })
                  }
                  className="inline-flex items-center gap-1.5 border border-white/15 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                >
                  <Plus className="h-3 w-3" aria-hidden /> Add link
                </button>
              ) : null}
            </Card>
          </>
        ) : null}

        {tab === "legal" ? (
          <Card
            title="Legal documents"
            hint="These are editable templates, not legal advice. Have Nigerian counsel review the terms, privacy policy and refund policy before launch."
          >
            <Field
              id="legal-updated"
              label="Last reviewed"
              value={content.legal.updated}
              maxLength={80}
              onChange={(value) => patch("legal", { updated: value })}
            />
            <div className="border-l-2 border-blood bg-blood/[0.05] px-3.5 py-2.5 text-[11px] leading-relaxed text-ash">
              Publishing does not make this copy legally sufficient. The review note is hidden in
              production, so complete the review before going live.
            </div>
            <Field
              id="legal-terms"
              label="Terms of admission"
              value={content.legal.terms}
              rows={12}
              maxLength={20000}
              onChange={(value) => patch("legal", { terms: value })}
              hint="Separate paragraphs with a blank line."
            />
            <Field
              id="legal-privacy"
              label="Privacy policy"
              value={content.legal.privacy}
              rows={12}
              maxLength={20000}
              onChange={(value) => patch("legal", { privacy: value })}
            />
            <Field
              id="legal-refunds"
              label="Refunds & cancellations"
              value={content.legal.refunds}
              rows={12}
              maxLength={20000}
              onChange={(value) => patch("legal", { refunds: value })}
            />
          </Card>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-[11px] leading-relaxed text-ash">
          Changes are published together. Every save is recorded in the audit log with your admin
          account. Empty media fields fall back to the bundled art direction.
        </p>
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="btn-primary shrink-0 !px-5 !py-3 disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Publishing
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" aria-hidden /> Publish content
            </>
          )}
        </button>
      </div>
    </div>
  );
}
