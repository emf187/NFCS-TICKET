import { describe, expect, it } from "vitest";
import { defaultContent, mergeContent } from "@/lib/content";
import { contentSchema, eventSettingsSchema } from "@/lib/validation";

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

  it("starts the archive empty instead of inventing history", () => {
    expect(defaultContent.archive.items).toEqual([]);
  });

  it("ships the past-edition hero slideshow and lets the admin empty it", () => {
    expect(defaultContent.hero.slides.length).toBe(4);
    const merged = mergeContent({ hero: { slides: [] } });
    expect(merged.hero.slides).toEqual([]);
    const partial = mergeContent({ hero: { headline: "A DIFFERENT\nNIGHT." } });
    expect(partial.hero.slides).toEqual(defaultContent.hero.slides);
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
