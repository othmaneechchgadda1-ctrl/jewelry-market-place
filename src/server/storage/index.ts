import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";

/**
 * Storage abstraction with two visibility zones:
 *  - "public": product images, logos, review photos (served via /media/...)
 *  - "private": verification documents (served only through an authorized route)
 * Drivers: local filesystem (development) and S3-compatible (production).
 */
export type Visibility = "public" | "private";

export interface StorageDriver {
  put(key: string, data: Buffer, contentType: string, visibility: Visibility): Promise<void>;
  get(key: string, visibility: Visibility): Promise<Buffer | null>;
  delete(key: string, visibility: Visibility): Promise<void>;
  publicUrl(key: string): string;
}

function safeKey(key: string) {
  if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || key.includes("..")) throw new Error("invalid_storage_key");
  return key;
}

class LocalDriver implements StorageDriver {
  constructor(private root: string) {}
  private file(key: string, v: Visibility) {
    return path.join(path.resolve(this.root), v, safeKey(key));
  }
  async put(key: string, data: Buffer, _ct: string, v: Visibility) {
    const f = this.file(key, v);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, data);
  }
  async get(key: string, v: Visibility) {
    try {
      return await fs.readFile(this.file(key, v));
    } catch {
      return null;
    }
  }
  async delete(key: string, v: Visibility) {
    await fs.rm(this.file(key, v), { force: true });
  }
  publicUrl(key: string) {
    return `/media/${safeKey(key)}`;
  }
}

class S3Driver implements StorageDriver {
  private clientPromise: Promise<import("@aws-sdk/client-s3").S3Client>;
  constructor(private cfg: ReturnType<typeof env>) {
    this.clientPromise = import("@aws-sdk/client-s3").then(
      ({ S3Client }) =>
        new S3Client({
          region: cfg.S3_REGION ?? "auto",
          endpoint: cfg.S3_ENDPOINT,
          forcePathStyle: !!cfg.S3_ENDPOINT,
          credentials: cfg.S3_ACCESS_KEY_ID ? { accessKeyId: cfg.S3_ACCESS_KEY_ID, secretAccessKey: cfg.S3_SECRET_ACCESS_KEY ?? "" } : undefined,
        }),
    );
  }
  private bucket(v: Visibility) {
    const b = v === "public" ? this.cfg.S3_BUCKET : this.cfg.S3_PRIVATE_BUCKET;
    if (!b) throw new Error(`S3 bucket for ${v} files is not configured`);
    return b;
  }
  async put(key: string, data: Buffer, contentType: string, v: Visibility) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.clientPromise).send(
      new PutObjectCommand({ Bucket: this.bucket(v), Key: safeKey(key), Body: data, ContentType: contentType, CacheControl: v === "public" ? "public, max-age=31536000, immutable" : "private, no-store" }),
    );
  }
  async get(key: string, v: Visibility) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    try {
      const res = await (await this.clientPromise).send(new GetObjectCommand({ Bucket: this.bucket(v), Key: safeKey(key) }));
      return Buffer.from(await res.Body!.transformToByteArray());
    } catch {
      return null;
    }
  }
  async delete(key: string, v: Visibility) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.clientPromise).send(new DeleteObjectCommand({ Bucket: this.bucket(v), Key: safeKey(key) }));
  }
  publicUrl(key: string) {
    const base = this.cfg.S3_PUBLIC_URL;
    return base ? `${base.replace(/\/$/, "")}/${safeKey(key)}` : `/media/${safeKey(key)}`;
  }
}

let driver: StorageDriver | null = null;
export function storage(): StorageDriver {
  if (!driver) {
    const cfg = env();
    driver = cfg.STORAGE_DRIVER === "s3" ? new S3Driver(cfg) : new LocalDriver(cfg.STORAGE_LOCAL_DIR);
  }
  return driver;
}

export function mediaUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith("http") || key.startsWith("/")) return key; // seed/static assets
  return storage().publicUrl(key);
}
