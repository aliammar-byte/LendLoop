import { describe, expect, it } from "vitest";
import { mapLinks, validCoordinates } from "./pickupLocation";

describe("pickup map links", () => {
  it("validates coordinate boundaries", () => {
    expect(validCoordinates(90, -180)).toBe(true);
    expect(validCoordinates(-91, 0)).toBe(false);
    expect(validCoordinates(0, Infinity)).toBe(false);
  });

  it("builds encoded web links for Google and Apple Maps", () => {
    const links = mapLinks({ latitude: 31.4701, longitude: 74.3042 });
    expect(links.google).toBe("https://www.google.com/maps/search/?api=1&query=31.4701%2C74.3042");
    expect(links.apple).toBe("https://maps.apple.com/?ll=31.4701%2C74.3042&q=Pickup%20location");
    expect(() => mapLinks({ latitude: NaN, longitude: 0 })).toThrow();
  });
});
