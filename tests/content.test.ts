import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaultContent, mergeContent } from "@/lib/content";
import {
  contentSchema,
  eventSettingsSchema,
  shopClaimSchema,
  ticketTypeSchema,
} from "@/lib/validation";

describe("mergeContent", () => {
  it("returns the editorial defaults when no stored content exists", () => {
    expect(mergeContent(null)).toEqual(defaultContent);
    expect(mergeContent(undefined)).toEqual(defaultContent);
  });

  it("merges a partial override without blanking nested defaults", () => {
    const merged = mergeContent({
      hero: { headline: "A DIFFERENT\nNIGHT." },
      contact: { email: "box@example.com" },
    });
    expect(merged.hero.headline).toBe("A DIFFERENT\nNIGHT.");
    expect(merged.hero.support).toBe(defaultContent.hero.support);
    expect(merged.contact.email).toBe("box@example.com");
    expect(merged.contact.location).toBe(defaultContent.contact.location);
  });

  it("ships the selected archive photographs and films", () => {
    const items = defaultContent.archive.items;
    expect(items).toHaveLength(118);
    expect(items.filter((item) => item.videoUrl)).toHaveLength(7);
    expect(items.filter((item) => !item.videoUrl)).toHaveLength(111);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(items.every((item) => item.imageUrl && item.title && item.year && item.caption)).toBe(true);
    expect(new Set(items.map((item) => item.collection))).toEqual(
      new Set(["ART FIESTA 2025", "ART FIESTA 24", "Moonlight 2025", "Others"]),
    );
    expect(items.filter((item) => item.collection === "Others")).toHaveLength(18);
    expect(items.filter((item) => item.collection === "Others" && !item.videoUrl)).toHaveLength(11);
  });

  it("keeps the archive editable, including emptying it", () => {
    expect(mergeContent({ archive: { items: [] } }).archive.items).toEqual([]);
    const partial = mergeContent({ archive: { title: "A DIFFERENT\nFRAME." } });
    expect(partial.archive.title).toBe("A DIFFERENT\nFRAME.");
    expect(partial.archive.items).toEqual(defaultContent.archive.items);
  });

  it("points every archive image and film at a bundled file", () => {
    for (const item of defaultContent.archive.items) {
      const image = path.join(process.cwd(), "public", item.imageUrl.replace(/^\//, ""));
      expect(existsSync(image), `missing ${item.imageUrl}`).toBe(true);
      if (item.videoUrl) {
        const video = path.join(process.cwd(), "public", item.videoUrl.replace(/^\//, ""));
        expect(existsSync(video), `missing ${item.videoUrl}`).toBe(true);
      }
    }
  });

  it("ships the past-edition hero slideshow and lets the admin empty it", () => {
    expect(defaultContent.hero.slides.length).toBe(4);
    const merged = mergeContent({ hero: { slides: [] } });
    expect(merged.hero.slides).toEqual([]);
    const partial = mergeContent({ hero: { headline: "A DIFFERENT\nNIGHT." } });
    expect(partial.hero.slides).toEqual(defaultContent.hero.slides);
  });

  it("ships the event schedule with ten poster-backed items and editable overrides", () => {
    expect(defaultContent.hero.headline).toBe("INSPIRING\nTHROUGH ART.");
    expect(defaultContent.tickets.title).toBe("CLAIM YOUR\nTICKET.");
    expect(defaultContent.schedule.items).toHaveLength(10);
    expect(defaultContent.schedule.items.map((item) => item.title)).toEqual([
      "Poetry Performance",
      "Comedy",
      "First Dance",
      "First Play",
      "Musical from SJBC",
      "Last Dance",
      "Main Play — OFUGAGA",
      "Award Ceremony",
      "Launching / Fundraising",
      "Closing",
    ]);
    for (const item of defaultContent.schedule.items) {
      const poster = path.join(process.cwd(), "public", item.posterUrl.replace(/^\//, ""));
      expect(existsSync(poster), `missing ${item.posterUrl}`).toBe(true);
      expect(item.posterAlt.length).toBeGreaterThan(0);
    }
    const partial = mergeContent({ schedule: { intro: "A different running order." } });
    expect(partial.schedule.intro).toBe("A different running order.");
    expect(partial.schedule.items).toEqual(defaultContent.schedule.items);
    const custom = mergeContent({
      schedule: {
        items: [
          {
            id: "only",
            time: "1:00 pm",
            title: "Opening",
            tag: "Opening",
            description: "",
            posterUrl: "/media/og.jpg",
            posterAlt: "",
          },
        ],
      },
    });
    expect(custom.schedule.items).toHaveLength(1);
    expect(custom.schedule.items[0]?.time).toBe("1:00 pm");
  });

  it("ships the organiser's contact details and upgrades the legacy placeholder", () => {
    expect(defaultContent.contact.email).toBe("nag.fupre@gmail.com");
    expect(defaultContent.contact.socials).toEqual([
      { label: "Instagram", url: "https://instagram.com/nfcsartgroup_fupre" },
    ]);
    const legacy = mergeContent({ contact: { email: "hello@artfiesta.example" } });
    expect(legacy.contact.email).toBe("nag.fupre@gmail.com");
    const custom = mergeContent({ contact: { email: "box@example.com" } });
    expect(custom.contact.email).toBe("box@example.com");
  });

  it("uses the built-in API checkout instead of fixed Paystack payment pages", () => {
    expect(defaultContent.tickets.paymentWindows).toEqual([]);

    // Partial stored content keeps the empty default; admin can still edit the
    // legacy optional list if needed.
    const oldStored = mergeContent({ tickets: { note: "Old note" } });
    expect(oldStored.tickets.paymentWindows).toEqual([]);
    expect(oldStored.tickets.note).toBe("Old note");

    const replaced = mergeContent({
      tickets: {
        paymentWindows: [
          { id: "vip", label: "VIP", description: "Front row", url: "https://example.com/pay" },
        ],
      },
    });
    expect(replaced.tickets.paymentWindows).toEqual([
      { id: "vip", label: "VIP", description: "Front row", url: "https://example.com/pay" },
    ]);
  });
});

describe("contentSchema", () => {
  it("accepts the shipped defaults", () => {
    expect(contentSchema.safeParse(defaultContent).success).toBe(true);
  });

  it("requires a year and image on every archive item", () => {
    const bad = {
      ...defaultContent,
      archive: {
        ...defaultContent.archive,
        items: [{ id: "1", imageUrl: "", year: "", title: "A night", caption: "" }],
      },
    };
    expect(contentSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a payment window without a real http(s) link", () => {
    const bad = {
      ...defaultContent,
      tickets: {
        ...defaultContent.tickets,
        paymentWindows: [
          { id: "bad", label: "Bad link", description: "", url: "javascript:alert(1)" },
        ],
      },
    };
    expect(contentSchema.safeParse(bad).success).toBe(false);
  });

  it("requires a title and poster on every schedule item", () => {
    const bad = {
      ...defaultContent,
      schedule: {
        ...defaultContent.schedule,
        items: [
          { id: "x", time: "", title: "", tag: "", description: "", posterUrl: "", posterAlt: "" },
        ],
      },
    };
    expect(contentSchema.safeParse(bad).success).toBe(false);
  });

  it("validates category installment pricing pairs and totals", () => {
    const base = {
      name: "Regular",
      priceKobo: 500_000,
      installmentTotalKobo: 600_000,
      installmentCount: 2,
      capacity: 500,
      description: "",
      benefits: [],
      isActive: true,
      sortOrder: 0,
    };
    expect(ticketTypeSchema.safeParse(base).success).toBe(true);
    expect(ticketTypeSchema.safeParse({ ...base, installmentTotalKobo: null, installmentCount: null }).success).toBe(true);
    expect(ticketTypeSchema.safeParse({ ...base, installmentCount: null }).success).toBe(false);
    expect(ticketTypeSchema.safeParse({ ...base, installmentTotalKobo: 400_000 }).success).toBe(false);
    expect(ticketTypeSchema.safeParse({ ...base, installmentCount: 1 }).success).toBe(false);
  });
});

describe("shopClaimSchema", () => {
  const base = {
    windowId: "premium-seats",
    reference: "  T1234 5678 ",
    fullName: "Ada Obi",
    email: "ADA@Example.com ",
    phone: "08012345678",
  };

  it("normalises the Paystack reference and email", () => {
    const parsed = shopClaimSchema.parse(base);
    expect(parsed.reference).toBe("T12345678");
    expect(parsed.email).toBe("ada@example.com");
  });

  it("rejects a missing reference or short phone number", () => {
    expect(shopClaimSchema.safeParse({ ...base, reference: " " }).success).toBe(false);
    expect(shopClaimSchema.safeParse({ ...base, phone: "123" }).success).toBe(false);
  });
});

describe("eventSettingsSchema", () => {
  it("accepts a blank venue and address without inventing a place", () => {
    const parsed = eventSettingsSchema.parse({
      name: "ART FIESTA AT 10",
      eventDate: "2027-05-22T19:00",
      venue: "",
      address: "",
      city: "Lagos",
      capacity: 500,
      initialPercent: 34,
      installmentCount: 3,
      intervalDays: 30,
      finalDueDaysBefore: 14,
      graceDays: 7,
      reservationMinutes: 30,
    });
    expect(parsed.venue).toBe("");
    expect(parsed.address).toBe("");
  });

  it("rejects an impossible deposit percentage", () => {
    const result = eventSettingsSchema.safeParse({
      name: "ART FIESTA AT 10",
      eventDate: "2027-05-22T19:00",
      city: "Lagos",
      capacity: 500,
      initialPercent: 100,
      installmentCount: 3,
      intervalDays: 30,
      finalDueDaysBefore: 14,
      graceDays: 7,
      reservationMinutes: 30,
    });
    expect(result.success).toBe(false);
  });
});
