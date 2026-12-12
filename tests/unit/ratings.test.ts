import { describe, it, expect } from "vitest";
import { combineRatings } from "@/server/ratings/combine";

describe("combined rating", () => {
  it("default 70/30 weighting (4.8 & 4.5 → 4.71)", () => {
    expect(combineRatings({ average: 4.8, count: 12 }, { rating: 4.5, count: 80 })).toBe(4.71);
  });
  it("uses marketplace only when Google is missing", () => {
    expect(combineRatings({ average: 4.2, count: 3 }, { rating: null, count: null })).toBe(4.2);
  });
  it("uses Google only when there are no marketplace reviews", () => {
    expect(combineRatings({ average: null, count: 0 }, { rating: 4.4, count: 10 })).toBe(4.4);
  });
  it("never invents a score when both are missing", () => {
    expect(combineRatings({ average: null, count: 0 }, { rating: null, count: 0 })).toBeNull();
  });
  it("ignores a Google rating with zero reviews", () => {
    expect(combineRatings({ average: 3, count: 2 }, { rating: 5, count: 0 })).toBe(3);
  });
  it("supports configurable weights", () => {
    expect(combineRatings({ average: 4, count: 1 }, { rating: 5, count: 1 }, { marketplace: 50, google: 50 })).toBe(4.5);
  });
});
