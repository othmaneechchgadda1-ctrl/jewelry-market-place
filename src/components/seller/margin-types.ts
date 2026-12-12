/** Margin config shapes shared by server pages and client editors (no "use client"). */
export type Tranche = { minGrams: string; maxGrams: string | null; amountPerGram: string };
export type SimpleMargin =
  | { method: "FIXED_PER_GRAM"; amountPerGram: string }
  | { method: "FIXED_PER_PRODUCT"; amount: string }
  | { method: "WEIGHT_TRANCHES"; tranches: Tranche[] }
  | { method: "PERCENTAGE"; percent: string; base: string };
export type Condition =
  | { field: "WEIGHT" | "BASE_COST"; op: string; value: string }
  | { field: "CATEGORY" | "METAL"; op: "IN" | "NOT_IN"; value: string[] }
  | { field: "HAS_STONES"; op: "EQ"; value: boolean };
export type AdvancedMargin = { method: "ADVANCED"; rules: { name: string; conditions: Condition[]; margin: SimpleMargin }[]; fallback: SimpleMargin };
export type MarginConfig = SimpleMargin | AdvancedMargin;



export function defaultMargin(method: MarginConfig["method"]): MarginConfig {
  switch (method) {
    case "FIXED_PER_GRAM": return { method, amountPerGram: "50" };
    case "FIXED_PER_PRODUCT": return { method, amount: "300" };
    case "WEIGHT_TRANCHES": return { method, tranches: [{ minGrams: "0", maxGrams: "5", amountPerGram: "80" }, { minGrams: "5", maxGrams: null, amountPerGram: "60" }] };
    case "PERCENTAGE": return { method, percent: "10", base: "METAL_PLUS_MIDDLEMAN" };
    case "ADVANCED": return { method, rules: [{ name: "", conditions: [{ field: "WEIGHT", op: "LT", value: "5" }], margin: { method: "FIXED_PER_GRAM", amountPerGram: "80" } }], fallback: { method: "FIXED_PER_GRAM", amountPerGram: "50" } };
  }
}

