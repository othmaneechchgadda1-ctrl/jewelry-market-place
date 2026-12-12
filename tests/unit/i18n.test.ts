import { describe, it, expect } from "vitest";
import en from "@/i18n/dictionaries/en";
import fr from "@/i18n/dictionaries/fr";
import ar from "@/i18n/dictionaries/ar";
import { tKey, fmt, href, parsePath, dir, formatPrice } from "@/i18n";

function keys(o: unknown, prefix = ""): string[] {
  if (typeof o !== "object" || o === null) return [prefix];
  return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("i18n", () => {
  it("French, English and Arabic dictionaries have identical keys", () => {
    const e = keys(en).sort();
    expect(keys(fr).sort()).toEqual(e);
    expect(keys(ar).sort()).toEqual(e);
  });
  it("no translation is empty", () => {
    for (const d of [en, fr, ar]) for (const k of keys(d)) {
      const v = k.split(".").reduce<any>((o, p) => o[p], d);
      expect(typeof v === "string" && v.trim().length > 0, k).toBe(true);
    }
  });
  it("placeholders are preserved in every language", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    for (const k of keys(en)) {
      const get = (d: unknown) => k.split(".").reduce<any>((o, p) => o[p], d) as string;
      expect(ph(get(fr)), `fr:${k}`).toBe(ph(get(en)));
      expect(ph(get(ar)), `ar:${k}`).toBe(ph(get(en)));
    }
  });
  it("missing keys fall back gracefully", () => {
    expect(tKey("ar", "orders.status.SHIPPED")).toBe("تم الشحن");
    expect(tKey("en", "does.not.exist")).toBe("does.not.exist");
    expect(fmt("{a} / {b}", { a: 1 })).toBe("1 / {b}");
  });
  it("Arabic is right-to-left; French and English are left-to-right", () => {
    expect(dir("ar")).toBe("rtl");
    expect(dir("fr")).toBe("ltr");
    expect(dir("en")).toBe("ltr");
  });
  it("localized routes round-trip", () => {
    expect(href("fr", "/products?q=or")).toBe("/fr/produits?q=or");
    expect(href("en", "/products/abc")).toBe("/en/products/abc");
    expect(href("fr", "/")).toBe("/fr");
    expect(parsePath("/fr/produits/abc")).toEqual({ locale: "fr", canonicalPath: "/products/abc" });
    expect(parsePath("/ar/cart")).toEqual({ locale: "ar", canonicalPath: "/cart" });
  });
  it("prices are always shown in MAD", () => {
    expect(formatPrice("4490.00", "en")).toMatch(/4,490 MAD/);
    expect(formatPrice("4490.50", "fr")).toMatch(/MAD$/);
    expect(formatPrice("4490", "ar")).toMatch(/درهم$/);
  });
  it("never groups thousands with a dot in French or Arabic (would read as a decimal)", () => {
    for (const l of ["fr", "ar"] as const) {
      const out = formatPrice("5056", l);
      expect(out).not.toMatch(/5\.056/);
      expect(out.replace(/\s/g, " ")).toMatch(/5 056/);
    }
  });
});
