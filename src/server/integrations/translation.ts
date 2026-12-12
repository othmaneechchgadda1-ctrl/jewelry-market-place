import "server-only";
import { env } from "@/lib/env";
import type { Locale } from "@/i18n/config";

/**
 * Machine translation provider interface.
 * - "none" (default): no automatic translation. Missing translations fall back to
 *   the source-language text, labelled "Shown in its original language".
 * - "deepl": DeepL API (requires DEEPL_API_KEY). Results are stored with isMachine=true
 *   and remain editable by the seller.
 */
export function translationAvailable() {
  const cfg = env();
  return cfg.TRANSLATION_PROVIDER === "deepl" && !!cfg.DEEPL_API_KEY;
}

const deeplCode: Record<Locale, string> = { fr: "FR", en: "EN-GB", ar: "AR" };

export async function translateTexts(texts: string[], from: Locale, to: Locale): Promise<string[] | null> {
  if (!translationAvailable() || from === to) return null;
  const cfg = env();
  try {
    const res = await fetch(`${cfg.DEEPL_API_URL}/v2/translate`, {
      method: "POST",
      headers: { Authorization: `DeepL-Auth-Key ${cfg.DEEPL_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: texts, source_lang: deeplCode[from].slice(0, 2), target_lang: deeplCode[to] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { translations: { text: string }[] };
    return json.translations.map((t) => t.text);
  } catch {
    return null;
  }
}
