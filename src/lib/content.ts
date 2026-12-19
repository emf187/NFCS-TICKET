import { defaultArchiveItems } from "@/lib/archive";
import type { SiteContent } from "@/lib/types";

/**
 * Editorial defaults for the public site. Everything here is editable in
 * Admin → Content. No prices or ticket categories live in code — those are
 * created by the administrator and stored in the database.
 */
export const defaultContent: SiteContent = {
  hero: {
    eyebrow: "Art Fiesta / Tenth Edition",
    headline: "THE NIGHT\nWILL REMEMBER.",
    accent: "REMEMBER.",
    support:
      "Ten years of art, sound and performance — returned to the stage for one night. The main play: OFUGAGA.",
    posterUrl: "/media/ofugaga-hero.jpg",
    videoUrl: "/media/af10-hero-loop.mp4",
    slides: [
      {
        id: "past-awon-na-ya",
        imageUrl: "/media/hero-past/awon-na-ya.jpg",
        label: "AWON NA YA",
        alt: "Poster for the stage play Awon Na Ya by the NFCS Art Group.",
      },
      {
        id: "past-art-fiesta-24",
        imageUrl: "/media/hero-past/art-fiesta-24-panorama.jpg",
        label: "ART FIESTA 24 · PANORAMA",
        alt: "ART FIESTA 24 Panorama poster for the stage play Save Your People.",
      },
      {
        id: "past-art-fiesta-9-evoke",
        imageUrl: "/media/hero-past/art-fiesta-9-evoke.jpg",
        label: "ART FIESTA IX · EVOKE",
        alt: "ART FIESTA IX Evoke poster with drama, music, dance and poetry.",
      },
      {
        id: "past-art-fiesta-9-esewu",
        imageUrl: "/media/hero-past/art-fiesta-9-esewu.jpg",
        label: "ART FIESTA IX · ESEWÚ",
        alt: "ART FIESTA IX Esewú countdown poster for the stage play.",
      },
    ],
  },
  feature: {
    eyebrow: "02 / The Main Play",
    label: "The Main Play",
    name: "OFUGAGA",
    presentedBy: "NFCS Art Group presents",
    logline: "Some stories do not end when the lights go down.",
    body: [
      "A masked figure moves through a world of red water, broken signal and borrowed memory. OFUGAGA is the new stage work at the centre of ART FIESTA AT 10 — a performance about what a decade leaves behind, and what it refuses to let go.",
      "Built for this room and this audience, the play folds live performance, projection and a score performed in the dark into a single sitting. You will not be asked to look away. You will be asked to remember.",
    ],
    posterUrl: "/media/ofugaga-poster.jpg",
    posterAlt:
      "OFUGAGA poster: a grey, hooded figure with a wide-brimmed hat, standing before a red moonlit sky and red water.",
    backdropUrl: "/media/ofugaga-face.jpg",
    details: [
      { label: "Presented by", value: "NFCS Art Group" },
      { label: "Format", value: "Live stage play" },
    ],
    ctaLabel: "Take your seat",
    ctaHref: "#tickets",
  },
  about: {
    eyebrow: "01 / The Invitation",
    title: "TEN YEARS\nIN THE DARK.",
    accent: "DARK.",
    body: [
      "ART FIESTA AT 10 is a single night of art, performance and sound — staged after dark. Ten editions of creative work, brought into one room for one audience.",
      "Expect the main play, new work in the corners of the venue, a score you feel in your chest, and a few details we would rather not spoil. The dress code is black. The rest is instinct.",
      "Only the seats in the room exist. When the last one goes, the doors close.",
    ],
    imageUrl: "/media/about-theatre.jpg",
    imageAlt:
      "An ornate, dimly lit theatre with deep red velvet curtains and gilded balconies.",
    quote: "Art. Sound. Performance. One night.",
  },
  experience: {
    eyebrow: "03 / The Night",
    title: "THE NIGHT\nIN THREE ACTS.",
    accent: "THREE",
    intro:
      "A programme designed to move you through the building — and through the evening. Nothing is background.",
    items: [
      {
        id: "act-performance",
        act: "Act I",
        title: "PERFORMANCE",
        description:
          "OFUGAGA takes the stage. Movement, theatre and a story that refuses to sit still — the centre of the night.",
        imageUrl: "/media/experience-performance.jpg",
        imageAlt:
          "A performer in a red-lit costume speaks into a microphone on stage.",
      },
      {
        id: "act-sound",
        act: "Act II",
        title: "SOUND",
        description:
          "Live instrumentation, tape hiss and a low, deliberate score. Music that fills the space between scenes.",
        imageUrl: "/media/experience-sound.jpg",
        imageAlt: "Two drummers performing on a talking drum and a green drum.",
      },
      {
        id: "act-atmosphere",
        act: "Act III",
        title: "ATMOSPHERE",
        description:
          "Projection, smoke in the light, work in the corners, a crowd dressed for the occasion. The room is part of the performance.",
        imageUrl: "/media/experience-atmosphere.jpg",
        imageAlt: "A full audience seated close together, smiling and watching the show.",
      },
    ],
  },
  archive: {
    eyebrow: "04 / The Archive",
    title: "A DECADE\nIN FRAME.",
    accent: "FRAME.",
    intro:
      "Ten editions leave a mark. A living archive of the rooms, faces and work that brought us here — stage scenes, the crowd, and moments between.",
    items: defaultArchiveItems,
  },
  trailer: {
    eyebrow: "05 / First Look",
    title: "THE FIRST LOOK.",
    description:
      "A few frames from the world of ART FIESTA AT 10. Headphones on. Lights down.",
    videoUrl: "/media/af10-teaser.mp4",
    posterUrl: "/media/trailer-poster.jpg",
    duration: "00:20",
  },
  tickets: {
    eyebrow: "06 / Admissions",
    title: "CLAIM YOUR\nPLACE.",
    accent: "PLACE.",
    note: "Only 500 seats. Every ticket is personal, QR-verified and checked once at the door.",
    soldOut: "The house is full. Join the waitlist at the contact address below.",
    paymentWindows: [
      {
        id: "premium-seats",
        label: "Premium seats",
        description:
          "Pay for Premium seats in the secure Paystack payment window, then claim your QR pass.",
        url: "https://paystack.shop/pay/97xzeqbuxq",
      },
      {
        id: "regular-seats",
        label: "Regular seats",
        description:
          "Pay for Regular seats in the secure Paystack payment window, then claim your QR pass.",
        url: "https://paystack.shop/pay/uakw7m25ue",
      },
    ],
  },
  contact: {
    email: "nag.fupre@gmail.com",
    phone: "",
    location: "Warri, Delta State",
    socials: [
      { label: "Instagram", url: "https://instagram.com/nfcsartgroup_fupre" },
    ],
  },
  legal: {
    terms: `These terms govern the purchase and use of tickets for ART FIESTA AT 10. By purchasing a ticket you agree to them.

Tickets are personal. Each ticket carries a unique code and QR token, is valid for one admission, and cannot be resold or transferred without the organiser's written consent. A ticket that has been scanned is no longer valid for entry.

All attendees are subject to venue security checks, bag searches and the venue's rules. The organiser may refuse admission or remove any person whose conduct is unsafe, abusive or disruptive. Re-admission is at the venue's discretion.

The programme, performers and timings may change. The event may be rescheduled in exceptional circumstances; ticket holders will be notified using the details on their order. Where an event is cancelled outright, the refund policy below applies.

These terms are governed by the laws of the Federal Republic of Nigeria. Nothing in these terms limits any statutory right that cannot be excluded by law.`,
    privacy: `We collect the minimum needed to sell and deliver a ticket: your name, email address, phone number, order and seat details, and payment references. We never receive or store your full card details — card data is handled directly by Paystack.

We use Supabase for authentication, database and secure media storage, Paystack for payment processing, and Resend for transactional email. These providers process data on our behalf under their own security terms.

We use your contact details to verify your account, confirm payments, deliver tickets, send installment reminders and notify you about the event. We do not sell your data or use it for unrelated marketing.

Payment and order records are retained for accounting and dispute resolution. You may request access to, correction of, or deletion of your personal data by emailing the contact address on this site. Some records may be retained where law requires it.

Cookies are used only for secure sign-in sessions and essential site functionality.`,
    refunds: `If your plans change, contact us as early as possible. Refund requests received at least 30 days before the event are reviewed by the organiser and, where approved, are returned to the original payment method less any non-refundable payment-provider fee actually incurred.

Requests made inside 30 days of the event may not be accepted because seats and production costs are already committed. This is at the organiser's discretion.

If the event is cancelled by the organiser, ticket holders will be offered a refund of the ticket price or a transfer to the rescheduled date. If the event is rescheduled, ticket holders who cannot attend the new date may request a refund within 14 days of the announcement.

Installment plans: seats are held while your plan is current. If an installment is missed, the grace period shown in your dashboard applies. If the plan is not brought up to date within that period, the reservation may be cancelled. Amounts already paid are not confiscated: they are recorded against your order and the organiser will contact you about a refund, less any provider fees actually incurred.

Approved refunds are processed to the original payment method through Paystack. Bank processing times are outside our control. Payment references and receipts remain available in your account.`,
    updated: "Last reviewed 15 December 2026",
  },
};

export const fallbackEvent = {
  id: "fallback-event",
  slug: "art-fiesta-at-10",
  name: "ART FIESTA AT 10",
  event_date: "2027-05-22T19:00:00+01:00",
  timezone: "Africa/Lagos",
  venue: "FUPRE Auditorium",
  address: "Federal University of Petroleum Resources, Effurun",
  city: "Warri, Delta State",
  description:
    "One night of art, performance and sound. Ten editions in the making.",
  capacity: 500,
  status: "published" as const,
  installments_enabled: true,
  installment_initial_percent: 34,
  installment_count: 3,
  installment_interval_days: 30,
  installment_final_due_days_before: 14,
  installment_grace_days: 7,
  reservation_minutes: 30,
  late_policy:
    "Missed installments receive a grace period. If the plan is not brought up to date, the reservation is cancelled and paid funds are recorded for refund.",
  content: defaultContent,
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
};

/** Deep-merge admin content over editorial defaults so empty fields never blank the page. */
export function mergeContent(raw: unknown): SiteContent {
  if (!raw || typeof raw !== "object") return defaultContent;
  const value = raw as Record<string, unknown>;

  const object = (key: string) =>
    value[key] && typeof value[key] === "object"
      ? (value[key] as Record<string, unknown>)
      : {};
  const text = (record: Record<string, unknown>, key: string, fallback: string) =>
    typeof record[key] === "string" && (record[key] as string).trim()
      ? (record[key] as string)
      : fallback;

  const hero = object("hero");
  const feature = object("feature");
  const about = object("about");
  const experience = object("experience");
  const archive = object("archive");
  const trailer = object("trailer");
  const tickets = object("tickets");
  const contact = object("contact");
  const legal = object("legal");

  const heroSlides = Array.isArray(hero.slides)
    ? (hero.slides as SiteContent["hero"]["slides"])
        .filter((item) => item && typeof item.imageUrl === "string" && item.imageUrl.trim())
        .slice(0, 8)
        .map((item, index) => ({
          id: typeof item.id === "string" && item.id.trim() ? item.id : `hero-slide-${index + 1}`,
          imageUrl: item.imageUrl.trim(),
          label: typeof item.label === "string" ? item.label : "",
          alt: typeof item.alt === "string" ? item.alt : "",
        }))
    : defaultContent.hero.slides;

  const items = Array.isArray(experience.items)
    ? (experience.items as SiteContent["experience"]["items"])
        .filter((item) => item && typeof item.imageUrl === "string")
        .slice(0, 6)
    : defaultContent.experience.items;
  const archiveItems = Array.isArray(archive.items)
    ? (archive.items as SiteContent["archive"]["items"])
        .filter((item) => item && typeof item.imageUrl === "string")
        .slice(0, 200)
    : defaultContent.archive.items;
  const socials = Array.isArray(contact.socials)
    ? (contact.socials as SiteContent["contact"]["socials"]).filter(
        (item) =>
          item &&
          typeof item.label === "string" &&
          typeof item.url === "string" &&
          /^https?:\/\//.test(item.url),
      )
    : defaultContent.contact.socials;

  const paymentWindows = Array.isArray(tickets.paymentWindows)
    ? (tickets.paymentWindows as SiteContent["tickets"]["paymentWindows"])
        .filter(
          (item) =>
            item &&
            typeof item.label === "string" &&
            item.label.trim().length > 0 &&
            typeof item.url === "string" &&
            /^https?:\/\/[^\s]+$/i.test(item.url.trim()),
        )
        .slice(0, 8)
        .map((item, index) => ({
          id:
            typeof item.id === "string" && item.id.trim()
              ? item.id.trim().slice(0, 80)
              : `payment-window-${index + 1}`,
          label: item.label.trim().slice(0, 80),
          description:
            typeof item.description === "string" ? item.description.trim().slice(0, 300) : "",
          url: item.url.trim().slice(0, 600),
        }))
    : defaultContent.tickets.paymentWindows;

  // The placeholder address from the starter content should never survive a
  // deployment that saved its content before the organiser's details were set.
  const rawEmail = text(contact, "email", defaultContent.contact.email);
  const contactEmail =
    rawEmail === "hello@artfiesta.example" ? defaultContent.contact.email : rawEmail;

  const paragraphs = (record: Record<string, unknown>, key: string, fallback: string[]) => {
    const list = Array.isArray(record[key])
      ? (record[key] as unknown[]).filter(
          (paragraph): paragraph is string =>
            typeof paragraph === "string" && paragraph.trim().length > 0,
        )
      : fallback;
    return list.length ? list : fallback;
  };

  const details = Array.isArray(feature.details)
    ? (feature.details as SiteContent["feature"]["details"]).filter(
        (item) => item && typeof item.label === "string" && typeof item.value === "string",
      )
    : defaultContent.feature.details;

  return {
    hero: {
      eyebrow: text(hero, "eyebrow", defaultContent.hero.eyebrow),
      headline: text(hero, "headline", defaultContent.hero.headline),
      accent: text(hero, "accent", defaultContent.hero.accent),
      support: text(hero, "support", defaultContent.hero.support),
      posterUrl: text(hero, "posterUrl", defaultContent.hero.posterUrl),
      videoUrl: text(hero, "videoUrl", defaultContent.hero.videoUrl),
      slides: heroSlides,
    },
    feature: {
      eyebrow: text(feature, "eyebrow", defaultContent.feature.eyebrow),
      label: text(feature, "label", defaultContent.feature.label),
      name: text(feature, "name", defaultContent.feature.name),
      presentedBy: text(feature, "presentedBy", defaultContent.feature.presentedBy),
      logline: text(feature, "logline", defaultContent.feature.logline),
      body: paragraphs(feature, "body", defaultContent.feature.body),
      posterUrl: text(feature, "posterUrl", defaultContent.feature.posterUrl),
      posterAlt: text(feature, "posterAlt", defaultContent.feature.posterAlt),
      backdropUrl: text(feature, "backdropUrl", defaultContent.feature.backdropUrl),
      details: details.length ? details : defaultContent.feature.details,
      ctaLabel: text(feature, "ctaLabel", defaultContent.feature.ctaLabel),
      ctaHref: text(feature, "ctaHref", defaultContent.feature.ctaHref),
    },
    about: {
      eyebrow: text(about, "eyebrow", defaultContent.about.eyebrow),
      title: text(about, "title", defaultContent.about.title),
      accent: text(about, "accent", defaultContent.about.accent),
      body: paragraphs(about, "body", defaultContent.about.body),
      imageUrl: text(about, "imageUrl", defaultContent.about.imageUrl),
      imageAlt: text(about, "imageAlt", defaultContent.about.imageAlt),
      quote: text(about, "quote", defaultContent.about.quote),
    },
    experience: {
      eyebrow: text(experience, "eyebrow", defaultContent.experience.eyebrow),
      title: text(experience, "title", defaultContent.experience.title),
      accent: text(experience, "accent", defaultContent.experience.accent),
      intro: text(experience, "intro", defaultContent.experience.intro),
      items: items.length ? items : defaultContent.experience.items,
    },
    archive: {
      eyebrow: text(archive, "eyebrow", defaultContent.archive.eyebrow),
      title: text(archive, "title", defaultContent.archive.title),
      accent: text(archive, "accent", defaultContent.archive.accent),
      intro: text(archive, "intro", defaultContent.archive.intro),
      items: archiveItems,
    },
    trailer: {
      eyebrow: text(trailer, "eyebrow", defaultContent.trailer.eyebrow),
      title: text(trailer, "title", defaultContent.trailer.title),
      description: text(trailer, "description", defaultContent.trailer.description),
      videoUrl: text(trailer, "videoUrl", defaultContent.trailer.videoUrl),
      posterUrl: text(trailer, "posterUrl", defaultContent.trailer.posterUrl),
      duration: text(trailer, "duration", defaultContent.trailer.duration),
    },
    tickets: {
      eyebrow: text(tickets, "eyebrow", defaultContent.tickets.eyebrow),
      title: text(tickets, "title", defaultContent.tickets.title),
      accent: text(tickets, "accent", defaultContent.tickets.accent),
      note: text(tickets, "note", defaultContent.tickets.note),
      soldOut: text(tickets, "soldOut", defaultContent.tickets.soldOut),
      paymentWindows,
    },
    contact: {
      email: contactEmail,
      phone: text(contact, "phone", defaultContent.contact.phone),
      location: text(contact, "location", defaultContent.contact.location),
      socials,
    },
    legal: {
      terms: text(legal, "terms", defaultContent.legal.terms),
      privacy: text(legal, "privacy", defaultContent.legal.privacy),
      refunds: text(legal, "refunds", defaultContent.legal.refunds),
      updated: text(legal, "updated", defaultContent.legal.updated),
    },
  };
}
