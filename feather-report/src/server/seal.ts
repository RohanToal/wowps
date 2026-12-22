import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { keyFor } from "./settings";

const VERSION = 1;

/**
 * Encrypts anything that came out of a chat. The label ties a value to its place,
 * so one row's contents can't be moved into another.
 */
export function seal(label: string, value: unknown): Uint8Array {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor("contents"), iv);
  cipher.setAAD(Buffer.from(label));
  const packed = gzipSync(JSON.stringify(value), { level: 5 });
  const body = Buffer.concat([cipher.update(packed), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
}

export function unseal<T>(label: string, sealed: unknown): T {
  const data = Buffer.from(sealed as ArrayBuffer);
  if (data[0] !== VERSION) throw new Error("Stored in a format this version can't read.");
  const decipher = createDecipheriv("aes-256-gcm", keyFor("contents"), data.subarray(1, 13));
  decipher.setAAD(Buffer.from(label));
  decipher.setAuthTag(data.subarray(13, 29));
  const packed = Buffer.concat([decipher.update(data.subarray(29)), decipher.final()]);
  return JSON.parse(gunzipSync(packed).toString()) as T;
}

/** One-way, for things that only need comparing: session tokens, login codes, addresses. */
export const digest = (value: string): string => createHmac("sha256", keyFor("digests")).update(value).digest("base64url");

export const newId = (): string => randomBytes(12).toString("base64url");
export const newToken = (): string => randomBytes(32).toString("base64url");
