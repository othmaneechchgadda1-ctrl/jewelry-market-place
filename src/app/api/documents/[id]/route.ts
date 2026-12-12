import { getCurrentUser } from "@/server/auth/session";
import { getDocumentForViewer } from "@/server/services/boutiques";
import { clientIp } from "@/server/security/request";
import { AppError } from "@/server/errors";

/**
 * Private verification documents. Only the boutique owner or an admin can
 * read them; every access (and every denied attempt) is audited. Never cached.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  try {
    const { doc, data } = await getDocumentForViewer(user ? { id: user.id, role: user.role, status: user.status } : null, id, await clientIp());
    const safeName = doc.originalName.replace(/[^\w.\- ]/g, "_");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": doc.mimeType === "application/pdf" ? "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (e) {
    const status = e instanceof AppError ? e.status : 500;
    return new Response(status === 404 ? "Not found" : "Forbidden", { status: status === 404 ? 404 : 403, headers: { "Cache-Control": "no-store" } });
  }
}
