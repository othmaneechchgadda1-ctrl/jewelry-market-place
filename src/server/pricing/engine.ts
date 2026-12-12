import Decimal from "decimal.js";
import {
  marginConfigSchema,
  type MarginConfig,
  type MarginConfigInput,
  type RuleCondition,
  type SimpleMarginConfig,
} from "./schemas";

/**
 * Jewelry pricing engine — pure, deterministic, decimal-safe.
 *
 *   Metal Value     = Pricing Weight × Boutique Metal Price Per Gram
 *   Middleman Value = Pricing Weight × Middleman Surcharge Per Gram
 *   Final Price     = Metal + Middleman + Seller Margin + Stones + Other Charges
 *
 * All arithmetic uses decimal.js; the result is rounded once, at the end,
 * according to the boutique's rounding policy (ROUND_HALF_UP).
 */

const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type DecimalLike = string | number | Decimal | { toString(): string };
const dec = (v: DecimalLike) => new D(v.toString());

export type Rounding = "CENTIME" | "DIRHAM" | "TEN_DIRHAMS";

export interface PricingInput {
  metalCode: string;
  /** Boutique's own price per gram for this product's metal. Null if not configured. */
  metalPricePerGram: DecimalLike | null;
  pricingWeight: DecimalLike;
  middlemanPerGram: DecimalLike;
  otherCharges?: DecimalLike;
  stones?: { quantity: number; unitValue: DecimalLike }[];
  categoryId?: string;
  margin: MarginConfigInput | MarginConfig;
  priceOverride?: DecimalLike | null;
  rounding?: Rounding;
}

export interface PricingBreakdown {
  metalValue: string;
  middlemanValue: string;
  stonesValue: string;
  otherCharges: string;
  baseCost: string;
  marginValue: string;
  marginMethod: string;
  matchedRule: string | null;
  calculatedPrice: string | null; // engine result (null if metal price missing)
  finalPrice: string; // what the buyer pays
  overridden: boolean;
  rounding: Rounding;
}

export class PricingError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

function roundMoney(value: Decimal, rounding: Rounding): Decimal {
  switch (rounding) {
    case "CENTIME":
      return value.toDecimalPlaces(2, D.ROUND_HALF_UP);
    case "DIRHAM":
      return value.toDecimalPlaces(0, D.ROUND_HALF_UP);
    case "TEN_DIRHAMS":
      return value.div(10).toDecimalPlaces(0, D.ROUND_HALF_UP).mul(10);
  }
}

interface Ctx {
  weight: Decimal;
  metalValue: Decimal;
  middlemanValue: Decimal;
  stonesValue: Decimal;
  otherCharges: Decimal;
  categoryId?: string;
  metalCode: string;
  hasStones: boolean;
}

function simpleMargin(cfg: SimpleMarginConfig, ctx: Ctx): Decimal {
  switch (cfg.method) {
    case "FIXED_PER_GRAM":
      return ctx.weight.mul(dec(cfg.amountPerGram));
    case "FIXED_PER_PRODUCT":
      return dec(cfg.amount);
    case "WEIGHT_TRANCHES": {
      // The matching tranche applies to the ENTIRE product weight.
      const t = cfg.tranches.find(
        (tr) => ctx.weight.gte(dec(tr.minGrams)) && (tr.maxGrams === null || ctx.weight.lt(dec(tr.maxGrams))),
      );
      if (!t) throw new PricingError("no_matching_tranche");
      return ctx.weight.mul(dec(t.amountPerGram));
    }
    case "PERCENTAGE": {
      let base: Decimal;
      switch (cfg.base) {
        case "METAL_VALUE":
          base = ctx.metalValue;
          break;
        case "METAL_PLUS_MIDDLEMAN":
          base = ctx.metalValue.plus(ctx.middlemanValue);
          break;
        case "METAL_MIDDLEMAN_STONES":
          base = ctx.metalValue.plus(ctx.middlemanValue).plus(ctx.stonesValue);
          break;
        case "ALL_COSTS":
          base = ctx.metalValue.plus(ctx.middlemanValue).plus(ctx.stonesValue).plus(ctx.otherCharges);
          break;
      }
      return base.mul(dec(cfg.percent)).div(100);
    }
  }
}

function compareNum(a: Decimal, op: string, b: Decimal) {
  switch (op) {
    case "LT":
      return a.lt(b);
    case "LTE":
      return a.lte(b);
    case "GT":
      return a.gt(b);
    case "GTE":
      return a.gte(b);
    case "EQ":
      return a.eq(b);
  }
  return false;
}

function conditionMatches(c: RuleCondition, ctx: Ctx): boolean {
  const baseCost = ctx.metalValue.plus(ctx.middlemanValue).plus(ctx.stonesValue).plus(ctx.otherCharges);
  switch (c.field) {
    case "WEIGHT":
      return compareNum(ctx.weight, c.op, dec(c.value));
    case "BASE_COST":
      return compareNum(baseCost, c.op, dec(c.value));
    case "CATEGORY": {
      const inList = ctx.categoryId ? c.value.includes(ctx.categoryId) : false;
      return c.op === "IN" ? inList : !inList;
    }
    case "METAL": {
      const inList = c.value.includes(ctx.metalCode);
      return c.op === "IN" ? inList : !inList;
    }
    case "HAS_STONES":
      return ctx.hasStones === c.value;
  }
}

export function parseMarginConfig(raw: unknown): MarginConfig {
  const parsed = marginConfigSchema.safeParse(raw);
  if (!parsed.success) throw new PricingError("invalid_margin_config");
  return parsed.data;
}

export function calculatePrice(input: PricingInput): PricingBreakdown {
  const rounding = input.rounding ?? "DIRHAM";
  const weight = dec(input.pricingWeight);
  if (!weight.isFinite() || weight.lte(0)) throw new PricingError("invalid_weight");
  const middlemanPerGram = dec(input.middlemanPerGram ?? 0);
  if (middlemanPerGram.isNeg()) throw new PricingError("invalid_middleman");
  const otherCharges = dec(input.otherCharges ?? 0);
  if (otherCharges.isNeg()) throw new PricingError("invalid_other_charges");

  let stonesValue = new D(0);
  for (const s of input.stones ?? []) {
    if (!Number.isInteger(s.quantity) || s.quantity <= 0) throw new PricingError("invalid_stone_quantity");
    const unit = dec(s.unitValue);
    if (unit.isNeg()) throw new PricingError("invalid_stone_value");
    stonesValue = stonesValue.plus(unit.mul(s.quantity));
  }

  const override = input.priceOverride != null ? dec(input.priceOverride) : null;
  if (override && override.lte(0)) throw new PricingError("invalid_override");

  const margin = parseMarginConfig(input.margin);
  const hasMetalPrice = input.metalPricePerGram != null;

  let calculated: Decimal | null = null;
  let metalValue = new D(0);
  let middlemanValue = weight.mul(middlemanPerGram);
  let marginValue = new D(0);
  let matchedRule: string | null = null;

  if (hasMetalPrice) {
    const ppg = dec(input.metalPricePerGram!);
    if (ppg.lte(0)) throw new PricingError("invalid_metal_price");
    metalValue = weight.mul(ppg);
    const ctx: Ctx = {
      weight,
      metalValue,
      middlemanValue,
      stonesValue,
      otherCharges,
      categoryId: input.categoryId,
      metalCode: input.metalCode,
      hasStones: (input.stones ?? []).length > 0,
    };
    if (margin.method === "ADVANCED") {
      const rule = margin.rules.find((r) => r.conditions.every((c) => conditionMatches(c, ctx)));
      matchedRule = rule ? rule.name : null;
      marginValue = simpleMargin(rule ? rule.margin : margin.fallback, ctx);
    } else {
      marginValue = simpleMargin(margin, ctx);
    }
    calculated = roundMoney(metalValue.plus(middlemanValue).plus(marginValue).plus(stonesValue).plus(otherCharges), rounding);
  } else if (!override) {
    throw new PricingError("metal_price_missing");
  }

  const final = override ? override.toDecimalPlaces(2) : calculated!;
  const f2 = (d: Decimal) => d.toDecimalPlaces(2, D.ROUND_HALF_UP).toFixed(2);
  return {
    metalValue: f2(metalValue),
    middlemanValue: f2(middlemanValue),
    stonesValue: f2(stonesValue),
    otherCharges: f2(otherCharges),
    baseCost: f2(metalValue.plus(middlemanValue).plus(stonesValue).plus(otherCharges)),
    marginValue: f2(marginValue),
    marginMethod: margin.method,
    matchedRule,
    calculatedPrice: calculated ? calculated.toFixed(2) : null,
    finalPrice: final.toFixed(2),
    overridden: !!override,
    rounding,
  };
}
