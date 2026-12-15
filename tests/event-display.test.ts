import { describe, expect, it } from "vitest";
import {
  addressLabel,
  directionsUrl,
  locationLabel,
  venueLabel,
} from "@/lib/event-display";
import type { EventRecord } from "@/lib/types";

function place(overrides: Partial<Pick<EventRecord, "venue" | "address" | "city">> = {}) {
  return {
    venue: null,
    address: null,
    city: "Lagos",
    ...overrides,
  };
}

describe("event location formatting", () => {
  it("uses the admin-configured venue", () => {
    const event = place({
      venue: "The Main Hall",
      address: "12 Marina Road",
      city: "Lagos",
    });
    expect(venueLabel(event)).toBe("The Main Hall");
    expect(addressLabel(event)).toBe("12 Marina Road, Lagos");
    expect(locationLabel(event)).toBe("The Main Hall · Lagos");
  });

  it("does not dress the city up as a venue or an address", () => {
    const event = place({ venue: "   ", address: "" });
    expect(venueLabel(event)).toBe("Venue to be announced");
    expect(addressLabel(event)).toBe("Address to be announced");
    expect(locationLabel(event)).toBe("Lagos");
    expect(directionsUrl(event)).toBeNull();
  });

  it("keeps the configured address when the venue is still blank", () => {
    const event = place({ address: "12 Marina Road", city: "Lagos" });
    expect(venueLabel(event)).toBe("Venue to be announced");
    expect(addressLabel(event)).toBe("12 Marina Road, Lagos");
    expect(locationLabel(event)).toBe("Lagos");
    expect(directionsUrl(event)).toBe(
      "https://www.google.com/maps/search/?api=1&query=12%20Marina%20Road%2C%20Lagos",
    );
  });

  it("never invents a place when everything is blank", () => {
    const event = place({ city: "" });
    expect(venueLabel(event)).toBe("Venue to be announced");
    expect(addressLabel(event)).toBe("Address to be announced");
    expect(locationLabel(event)).toBe("Location to be announced");
    expect(directionsUrl(event)).toBeNull();
  });

  it("builds an encoded map search from the public location", () => {
    const event = place({
      venue: "The Main Hall",
      address: "12 Marina Road",
      city: "Lagos",
    });
    const url = directionsUrl(event);
    expect(url).toBe(
      "https://www.google.com/maps/search/?api=1&query=The%20Main%20Hall%2C%2012%20Marina%20Road%2C%20Lagos",
    );
  });
});
