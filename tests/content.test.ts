import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaultContent, mergeContent } from "@/lib/content";
import { contentSchema, eventSettingsSchema, shopClaimSchema } from "@/lib/validation";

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

  it("ships both Paystack payment windows and keeps them editable", () => {
    const windows = defaultContent.tickets.paymentWindows;
    expect(windows.map((item) => item.label)).toEqual(["Premium seats", "Regular seats"]);
    expect(windows.map((item) => item.url)).toEqual([
      "https://paystack.shop/pay/97xzeqbuxq",
      "https://paystack.shop/pay/uakw7m25ue",
    ]);

    // Existing stored content saved before payment windows existed falls back.
    const oldStored = mergeContent({ tickets: { note: "Old note" } });
    expect(oldStored.tickets.paymentWindows).toEqual(defaultContent.tickets.paymentWindows);
    expect(oldStored.tickets.note).toBe("Old note");

    // Admin can replace or remove the windows.
    const replaced = mergeContent({
      tickets: {
        paymentWindows: [
          { id: "vip", label: "VIP", description: "Front row", url: "https://paystack.shop/pay/vip" },
        ],
      },
    });
    expect(replaced.tickets.paymentWindows).toEqual([
      { id: "vip", label: "VIP", description: "Front row", url: "https://paystack.shop/pay/vip" },
    ]);
    expect(mergeContent({ tickets: { paymentWindows: [] } }).tickets.paymentWindows).toEqual([]);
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
