import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { storage } from "./index";
import { AppError } from "@/server/errors";

/** Detect real file type from magic bytes — never trust the client-provided MIME type. */
export function sniffType(buf: Buffer): "pdf" | "jpg" | "png" | "webp" | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}

const MIME = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export async function readFile(file: File, maxBytes: number, allowed: (keyof typeof MIME)[]) {
  if (!(file instanceof File) || file.size === 0) throw new AppError("file_missing");
  if (file.size > maxBytes) throw new AppError("file_too_large");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffType(buf);
  if (!type || !allowed.includes(type)) throw new AppError("file_type_not_allowed");
  return { buf, type, mime: MIME[type] };
}

/**
 * Store a public image: re-encodes with sharp (strips EXIF/GPS metadata,
 * resizes to max 1600px, converts to WebP for compression).
 */
export async function storePublicImage(file: File, folder: string, maxBytes = 8 * 1024 * 1024) {
  const { buf } = await readFile(file, maxBytes, ["jpg", "png", "webp"]);
  const sharp = (await import("sharp")).default;
  const img = sharp(buf, { failOn: "error" }).rotate();
  const out = await img.resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const key = `${folder}/${randomUUID()}.webp`;
  await storage().put(key, out.data, "image/webp", "public");
  return { key, width: out.info.width, height: out.info.height };
}

/** Store a private document (PDF/JPG/PNG) — never publicly reachable. */
export async function storePrivateDocument(file: File, folder: string, maxBytes = 10 * 1024 * 1024) {
  const { buf, type, mime } = await readFile(file, maxBytes, ["pdf", "jpg", "png"]);
  const key = `${folder}/${randomUUID()}.${type}`;
  await storage().put(key, buf, mime, "private");
  return { key, mime, size: buf.length, sha256: createHash("sha256").update(buf).digest("hex") };
}
