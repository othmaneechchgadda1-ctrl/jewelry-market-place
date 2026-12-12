import { formatPrice, type Locale } from "@/i18n";
import type { Point } from "./charts";

/** Fill missing day/week/month buckets with zero so time is evenly spaced. */
export function timeSeries(rows: { date: Date; value: number }[], bucket: string, days: number, locale: Locale, money = true): Point[] {
  const map = new Map(rows.map((r) => [new Date(r.date).toISOString().slice(0, 10), r.value]));
  const out: Point[] = [];
  const start = new Date(Date.now() - days * 86400_000);
  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), bucket === "month" ? 1 : start.getUTCDate()));
  if (bucket === "week") cur.setUTCDate(cur.getUTCDate() - ((cur.getUTCDay() + 6) % 7)); // Monday (Postgres date_trunc week)
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-MA-u-nu-latn" : locale === "en" ? "en-GB" : "fr-MA", bucket === "month" ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  while (cur.getTime() <= Date.now()) {
    const key = cur.toISOString().slice(0, 10);
    const v = map.get(key) ?? 0;
    out.push({ label: fmt.format(cur), value: v, display: money ? formatPrice(v.toFixed(2), locale) : String(v) });
    if (bucket === "day") cur.setUTCDate(cur.getUTCDate() + 1);
    else if (bucket === "week") cur.setUTCDate(cur.getUTCDate() + 7);
    else cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return out;
}
