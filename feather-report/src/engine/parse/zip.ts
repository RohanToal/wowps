import { ImportError } from "./errors";

export interface ZipEntry {
  name: string;
  size: number;
  text(): Promise<string>;
}

const END = 0x06054b50;
const END64_LOCATOR = 0x07064b50;
const CENTRAL = 0x02014b50;
const FULL = 0xffffffff;

const view = async (file: Blob, from: number, to: number) =>
  new DataView(await file.slice(Math.max(0, from), to).arrayBuffer());

/**
 * Lists a zip without unpacking it. A chat exported "with media" can be a gigabyte of photos,
 * and only the text file inside it is needed.
 */
export async function readZip(file: Blob): Promise<ZipEntry[]> {
  const tailAt = Math.max(0, file.size - 65_557);
  const tail = await view(file, tailAt, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw new ImportError("unreadable");

  let count = tail.getUint16(end + 10, true);
  let size = tail.getUint32(end + 12, true);
  let at = tail.getUint32(end + 16, true);
  if (at === FULL || count === 0xffff || size === FULL) {
    if (end < 20 || tail.getUint32(end - 20, true) !== END64_LOCATOR) throw new ImportError("unreadable");
    const at64 = Number(tail.getBigUint64(end - 12, true));
    const end64 = await view(file, at64, at64 + 56);
    count = Number(end64.getBigUint64(32, true));
    size = Number(end64.getBigUint64(40, true));
    at = Number(end64.getBigUint64(48, true));
  }

  const dir = await view(file, at, at + size);
  const entries: ZipEntry[] = [];
  const utf8 = new TextDecoder();
  for (let p = 0, i = 0; i < count && p + 46 <= dir.byteLength; i++) {
    if (dir.getUint32(p, true) !== CENTRAL) break;
    const method = dir.getUint16(p + 10, true);
    let packed = dir.getUint32(p + 20, true);
    let full = dir.getUint32(p + 24, true);
    const nameLength = dir.getUint16(p + 28, true);
    const extraLength = dir.getUint16(p + 30, true);
    const commentLength = dir.getUint16(p + 32, true);
    let local = dir.getUint32(p + 42, true);
    const name = utf8.decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLength));

    // Sizes over 4 GB move to an extra field, in this order, only the ones that overflowed.
    let x = p + 46 + nameLength;
    const extraEnd = x + extraLength;
    while (x + 4 <= extraEnd) {
      const id = dir.getUint16(x, true);
      const length = dir.getUint16(x + 2, true);
      if (id === 1) {
        let q = x;
        const next = () => Number(dir.getBigUint64((q += q === x ? 4 : 8), true));
        if (full === FULL) full = next();
        if (packed === FULL) packed = next();
        if (local === FULL) local = next();
      }
      x += 4 + length;
    }
    p = extraEnd + commentLength;
    if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
    entries.push({ name, size: full, text: () => unpack(file, local, packed, method) });
  }
  return entries;
}

async function unpack(file: Blob, local: number, packed: number, method: number): Promise<string> {
  const head = await view(file, local, local + 30);
  const start = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const data = file.slice(start, start + packed);
  if (method === 0) return data.text();
  if (method !== 8) throw new ImportError("unreadable");
  let inflate: DecompressionStream;
  try {
    inflate = new DecompressionStream("deflate-raw");
  } catch {
    throw new ImportError("too-old-browser");
  }
  try {
    return await new Response(data.stream().pipeThrough(inflate)).text();
  } catch {
    throw new ImportError("unreadable");
  }
}
