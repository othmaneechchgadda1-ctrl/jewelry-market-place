import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, HttpError } from "@/server/security/request";
import { getCurrentUser } from "@/server/auth/session";

const schema = z.object({ type: z.enum(["PRODUCT_VIEW", "PRODUCT_CLICK", "BOUTIQUE_VIEW"]), productId: z.string().max(40).optional(), boutiqueId: z.string().max(40).optional() });

/** Lightweight first-party analytics. Views are de-duplicated per IP+item for 30 minutes. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
  } catch (e) {
    return NextResponse.json({ ok: false }, { status: (e as HttpError).status ?? 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const { type, productId, boutiqueId } = parsed.data;
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
  if (!(await rateLimit(`evt:${type}:${ip}:${productId ?? boutiqueId}`, 1, 1800))) return NextResponse.json({ ok: true, dedup: true });
  const user = await getCurrentUser();
  let bId = boutiqueId;
  if (productId) {
    const p = await db.product.findFirst({ where: { id: productId, status: "PUBLISHED" }, select: { boutiqueId: true } });
    if (!p) return NextResponse.json({ ok: false }, { status: 404 });
    bId = p.boutiqueId;
    if (type === "PRODUCT_VIEW") await db.product.update({ where: { id: productId }, data: { viewCount: { increment: 1 } } });
  }
  await db.analyticsEvent.create({ data: { type, productId, boutiqueId: bId, userId: user?.id } });
  return NextResponse.json({ ok: true });
}
