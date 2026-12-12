import { z } from "zod";

/**
 * Margin configuration schemas. Every seller-provided pricing rule is validated
 * against these schemas — no arbitrary code is ever executed.
 * Money and weights are strings (decimal-safe) or numbers converted to Decimal.
 */

const money = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), { message: "invalid_amount" });

const grams = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,3})?$/.test(v), { message: "invalid_weight" });

const percent = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 500, { message: "invalid_percent" });

export const fixedPerGramSchema = z.object({
  method: z.literal("FIXED_PER_GRAM"),
  amountPerGram: money,
});

export const fixedPerProductSchema = z.object({
  method: z.literal("FIXED_PER_PRODUCT"),
  amount: money,
});

export const trancheSchema = z.object({
  minGrams: grams, // inclusive
  maxGrams: grams.nullable(), // exclusive; null = no upper bound
  amountPerGram: money,
});

export const weightTranchesSchema = z
  .object({
    method: z.literal("WEIGHT_TRANCHES"),
    tranches: z.array(trancheSchema).min(1).max(20),
  })
  .superRefine((cfg, ctx) => {
    const errors = validateTranches(cfg.tranches);
    for (const message of errors) ctx.addIssue({ code: "custom", message, path: ["tranches"] });
  });

/** Base on which a percentage margin is applied. Always explicit. */
export const PERCENTAGE_BASES = [
  "METAL_VALUE",
  "METAL_PLUS_MIDDLEMAN",
  "METAL_MIDDLEMAN_STONES",
  "ALL_COSTS", // metal + middleman + stones + other charges
] as const;
export type PercentageBase = (typeof PERCENTAGE_BASES)[number];

export const percentageSchema = z.object({
  method: z.literal("PERCENTAGE"),
  percent: percent,
  base: z.enum(PERCENTAGE_BASES),
});

export const simpleMarginSchema = z.union([
  fixedPerGramSchema,
  fixedPerProductSchema,
  weightTranchesSchema,
  percentageSchema,
]);
export type SimpleMarginConfig = z.output<typeof simpleMarginSchema>;

export const CONDITION_FIELDS = ["WEIGHT", "CATEGORY", "METAL", "BASE_COST", "HAS_STONES"] as const;
export const NUMERIC_OPS = ["LT", "LTE", "GT", "GTE", "EQ"] as const;

export const conditionSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("WEIGHT"), op: z.enum(NUMERIC_OPS), value: grams }),
  z.object({ field: z.literal("BASE_COST"), op: z.enum(NUMERIC_OPS), value: money }),
  z.object({ field: z.literal("CATEGORY"), op: z.enum(["IN", "NOT_IN"]), value: z.array(z.string().min(1)).min(1).max(50) }),
  z.object({ field: z.literal("METAL"), op: z.enum(["IN", "NOT_IN"]), value: z.array(z.string().min(1)).min(1).max(20) }),
  z.object({ field: z.literal("HAS_STONES"), op: z.literal("EQ"), value: z.boolean() }),
]);
export type RuleCondition = z.output<typeof conditionSchema>;

export const advancedSchema = z.object({
  method: z.literal("ADVANCED"),
  rules: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        conditions: z.array(conditionSchema).min(1).max(10), // all must match (AND)
        margin: simpleMarginSchema,
      }),
    )
    .min(1)
    .max(30),
  fallback: simpleMarginSchema, // used when no rule matches — no product is ever left unpriced
});

export const marginConfigSchema = z.union([simpleMarginSchema, advancedSchema]);
export type MarginConfig = z.output<typeof marginConfigSchema>;
export type MarginConfigInput = z.input<typeof marginConfigSchema>;

/**
 * Tranches must start at 0, be contiguous (no gaps), not overlap, and the last
 * one must be open-ended so every positive weight falls in exactly one bracket.
 */
export function validateTranches(
  tranches: { minGrams: string; maxGrams: string | null }[],
): string[] {
  const errors: string[] = [];
  if (tranches.length === 0) return ["tranches_empty"];
  const sorted = [...tranches].sort((a, b) => Number(a.minGrams) - Number(b.minGrams));
  if (Number(sorted[0].minGrams) !== 0) errors.push("tranches_must_start_at_zero");
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    const isLast = i === sorted.length - 1;
    if (t.maxGrams !== null && Number(t.maxGrams) <= Number(t.minGrams)) errors.push("tranche_max_must_exceed_min");
    if (!isLast) {
      if (t.maxGrams === null) {
        errors.push("only_last_tranche_open_ended");
      } else {
        const next = sorted[i + 1];
        const a = Number(t.maxGrams);
        const b = Number(next.minGrams);
        if (b > a) errors.push("tranches_have_gap");
        if (b < a) errors.push("tranches_overlap");
      }
    } else if (t.maxGrams !== null) {
      errors.push("last_tranche_must_be_open_ended");
    }
  }
  return [...new Set(errors)];
}
