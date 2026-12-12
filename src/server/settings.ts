import "server-only";
import { db } from "@/lib/db";

export interface PlatformSettings {
  ratingWeights: { marketplace: number; google: number }; // percentages summing to 100
  defaultCommissionPercent: string;
  orderExpiryHours: number;
  vatPercent: string;
  requireProductReview: boolean;
  lowStockDefault: number;
}

export const DEFAULT_SETTINGS: PlatformSettings = {
  ratingWeights: { marketplace: 70, google: 30 },
  defaultCommissionPercent: "5",
  orderExpiryHours: 72,
  vatPercent: "20",
  requireProductReview: false,
  lowStockDefault: 1,
};

export async function getSettings(): Promise<PlatformSettings> {
  const rows = await db.platformSetting.findMany();
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s as unknown as PlatformSettings;
}

export async function setSetting<K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) {
  await db.platformSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}
