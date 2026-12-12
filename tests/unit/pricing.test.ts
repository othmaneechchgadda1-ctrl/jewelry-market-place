import { describe, it, expect } from "vitest";
import { calculatePrice, PricingError } from "@/server/pricing/engine";
import { validateTranches, marginConfigSchema } from "@/server/pricing/schemas";

const gold = { metalCode: "GOLD_18K", rounding: "CENTIME" as const };
const tranches = {
  method: "WEIGHT_TRANCHES" as const,
  tranches: [
    { minGrams: "0", maxGrams: "5", amountPerGram: "60" },
    { minGrams: "5", maxGrams: "10", amountPerGram: "45" },
    { minGrams: "10", maxGrams: null, amountPerGram: "30" },
  ],
};

describe("pricing engine", () => {
  it("reproduces the spec example (6g, 650/g, 25/g middleman, 40/g margin, 200 stones) = 4490", () => {
    const r = calculatePrice({
      ...gold, metalPricePerGram: "650", pricingWeight: "6", middlemanPerGram: "25",
      stones: [{ quantity: 1, unitValue: "200" }], margin: { method: "FIXED_PER_GRAM", amountPerGram: "40" },
    });
    expect(r.metalValue).toBe("3900.00");
    expect(r.middlemanValue).toBe("150.00");
    expect(r.marginValue).toBe("240.00");
    expect(r.stonesValue).toBe("200.00");
    expect(r.finalPrice).toBe("4490.00");
  });

  it("middleman surcharge is per gram (5g × 30 = 150)", () => {
    const r = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "5", middlemanPerGram: "30", margin: { method: "FIXED_PER_PRODUCT", amount: "0" } });
    expect(r.middlemanValue).toBe("150.00");
  });

  it("fixed per product margin ignores weight", () => {
    const a = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "2", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT", amount: "250" } });
    const b = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "9", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT", amount: "250" } });
    expect(a.marginValue).toBe("250.00");
    expect(b.marginValue).toBe("250.00");
  });

  it("tranche applies to whole weight: 7g → 7 × 45 = 315", () => {
    const r = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "7", middlemanPerGram: "0", margin: tranches });
    expect(r.marginValue).toBe("315.00");
  });

  it("tranche boundaries: lower bound inclusive, upper exclusive", () => {
    const m = (w: string) => calculatePrice({ ...gold, metalPricePerGram: "1", pricingWeight: w, middlemanPerGram: "0", margin: tranches }).marginValue;
    expect(m("4.999")).toBe("299.94"); // 60/g
    expect(m("5")).toBe("225.00"); // 45/g
    expect(m("9.999")).toBe("449.96"); // 45/g (449.955 → half-up)
    expect(m("10")).toBe("300.00"); // 30/g
  });

  it("rejects overlapping, gapped and non-open-ended tranches", () => {
    expect(validateTranches([{ minGrams: "0", maxGrams: "5" }, { minGrams: "4", maxGrams: null }])).toContain("tranches_overlap");
    expect(validateTranches([{ minGrams: "0", maxGrams: "5" }, { minGrams: "6", maxGrams: null }])).toContain("tranches_have_gap");
    expect(validateTranches([{ minGrams: "0", maxGrams: "5" }])).toContain("last_tranche_must_be_open_ended");
    expect(validateTranches([{ minGrams: "1", maxGrams: null }])).toContain("tranches_must_start_at_zero");
    expect(marginConfigSchema.safeParse({ method: "WEIGHT_TRANCHES", tranches: [{ minGrams: "0", maxGrams: "5", amountPerGram: "1" }, { minGrams: "4", maxGrams: null, amountPerGram: "1" }] }).success).toBe(false);
    expect(validateTranches(tranches.tranches)).toEqual([]);
  });

  it("percentage margin uses the explicit base (8% of gold + middleman)", () => {
    const r = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "5", middlemanPerGram: "30", margin: { method: "PERCENTAGE", percent: "8", base: "METAL_PLUS_MIDDLEMAN" } });
    // (3250 + 150) × 8% = 272
    expect(r.marginValue).toBe("272.00");
    expect(r.finalPrice).toBe("3672.00");
    const metalOnly = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "5", middlemanPerGram: "30", margin: { method: "PERCENTAGE", percent: "8", base: "METAL_VALUE" } });
    expect(metalOnly.marginValue).toBe("260.00");
  });

  it("multiple stone types are summed (1 diamond + 8 zircons)", () => {
    const r = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "3", middlemanPerGram: "0",
      stones: [{ quantity: 1, unitValue: "1500" }, { quantity: 8, unitValue: "12.5" }], margin: { method: "FIXED_PER_PRODUCT", amount: "0" } });
    expect(r.stonesValue).toBe("1600.00");
  });

  it("different boutique gold prices produce independent results", () => {
    const base = { metalCode: "GOLD_18K", pricingWeight: "5", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT" as const, amount: "0" }, rounding: "CENTIME" as const };
    expect(calculatePrice({ ...base, metalPricePerGram: "650" }).finalPrice).toBe("3250.00");
    expect(calculatePrice({ ...base, metalPricePerGram: "680" }).finalPrice).toBe("3400.00");
  });

  it("rounding policies are applied once, half-up", () => {
    const input = { ...gold, metalPricePerGram: "650.55", pricingWeight: "3.333", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT" as const, amount: "0" } };
    // 650.55 × 3.333 = 2168.28315
    expect(calculatePrice({ ...input, rounding: "CENTIME" }).finalPrice).toBe("2168.28");
    expect(calculatePrice({ ...input, rounding: "DIRHAM" }).finalPrice).toBe("2168.00");
    expect(calculatePrice({ ...input, rounding: "TEN_DIRHAMS" }).finalPrice).toBe("2170.00");
  });

  it("avoids floating point errors (0.1 + 0.2 style)", () => {
    const r = calculatePrice({ ...gold, metalPricePerGram: "0.1", pricingWeight: "3", middlemanPerGram: "0.2", margin: { method: "FIXED_PER_PRODUCT", amount: "0" } });
    expect(r.finalPrice).toBe("0.90");
  });

  it("rejects zero / negative / invalid values", () => {
    const ok = { ...gold, metalPricePerGram: "650", pricingWeight: "5", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT" as const, amount: "0" } };
    expect(() => calculatePrice({ ...ok, pricingWeight: "0" })).toThrow(PricingError);
    expect(() => calculatePrice({ ...ok, pricingWeight: "-1" })).toThrow(PricingError);
    expect(() => calculatePrice({ ...ok, metalPricePerGram: "0" })).toThrow(PricingError);
    expect(() => calculatePrice({ ...ok, middlemanPerGram: "-5" })).toThrow(PricingError);
    expect(() => calculatePrice({ ...ok, stones: [{ quantity: 0, unitValue: "1" }] })).toThrow(PricingError);
    expect(() => calculatePrice({ ...ok, margin: { method: "FIXED_PER_GRAM", amountPerGram: "abc" } as never })).toThrow(PricingError);
    expect(() => calculatePrice({ ...ok, metalPricePerGram: null })).toThrow("metal_price_missing");
  });

  it("silver uses its own price per gram, never the gold price", () => {
    const r = calculatePrice({ metalCode: "SILVER_925", metalPricePerGram: "12", pricingWeight: "10", middlemanPerGram: "2", margin: { method: "FIXED_PER_GRAM", amountPerGram: "5" }, rounding: "CENTIME" });
    expect(r.metalValue).toBe("120.00");
    expect(r.finalPrice).toBe("190.00");
  });

  it("manual override fixes the final price but still reports the calculated price", () => {
    const r = calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "5", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT", amount: "0" }, priceOverride: "3999" });
    expect(r.overridden).toBe(true);
    expect(r.finalPrice).toBe("3999.00");
    expect(r.calculatedPrice).toBe("3250.00");
    expect(() => calculatePrice({ ...gold, metalPricePerGram: "650", pricingWeight: "5", middlemanPerGram: "0", margin: { method: "FIXED_PER_PRODUCT", amount: "0" }, priceOverride: "0" })).toThrow();
  });

  it("advanced rules: first matching rule wins, fallback otherwise", () => {
    const margin = {
      method: "ADVANCED" as const,
      rules: [
        { name: "heavy stoneless", conditions: [{ field: "WEIGHT" as const, op: "GTE" as const, value: "10" }, { field: "HAS_STONES" as const, op: "EQ" as const, value: false }], margin: { method: "FIXED_PER_GRAM" as const, amountPerGram: "20" } },
        { name: "rings", conditions: [{ field: "CATEGORY" as const, op: "IN" as const, value: ["cat-rings"] }], margin: { method: "FIXED_PER_PRODUCT" as const, amount: "300" } },
      ],
      fallback: { method: "PERCENTAGE" as const, percent: "10", base: "METAL_VALUE" as const },
    };
    const heavy = calculatePrice({ ...gold, metalPricePerGram: "600", pricingWeight: "12", middlemanPerGram: "0", margin, categoryId: "cat-rings" });
    expect(heavy.matchedRule).toBe("heavy stoneless");
    expect(heavy.marginValue).toBe("240.00");
    const ring = calculatePrice({ ...gold, metalPricePerGram: "600", pricingWeight: "3", middlemanPerGram: "0", margin, categoryId: "cat-rings" });
    expect(ring.matchedRule).toBe("rings");
    expect(ring.marginValue).toBe("300.00");
    const other = calculatePrice({ ...gold, metalPricePerGram: "600", pricingWeight: "3", middlemanPerGram: "0", margin, categoryId: "cat-x" });
    expect(other.matchedRule).toBeNull();
    expect(other.marginValue).toBe("180.00");
  });

  it("advanced rule builder rejects unknown fields (no code execution)", () => {
    const bad = { method: "ADVANCED", rules: [{ name: "x", conditions: [{ field: "EVAL", op: "EQ", value: "process.exit()" }], margin: { method: "FIXED_PER_PRODUCT", amount: "1" } }], fallback: { method: "FIXED_PER_PRODUCT", amount: "1" } };
    expect(marginConfigSchema.safeParse(bad).success).toBe(false);
  });
});
