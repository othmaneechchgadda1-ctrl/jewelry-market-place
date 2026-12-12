import { storage } from "@/server/storage";

/** Serves PUBLIC files only (product images, logos, review photos). Private documents live in a separate zone. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const k = key.join("/");
  if (!/^[a-zA-Z0-9/_.-]+$/.test(k) || k.includes("..")) return new Response("Not found", { status: 404 });
  const data = await storage().get(k, "public");
  if (!data) return new Response("Not found", { status: 404 });
  const ext = k.split(".").pop();
  const type = ext === "webp" ? "image/webp" : ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "svg" ? "image/svg+xml" : "application/octet-stream";
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
