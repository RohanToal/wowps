import { ImportError } from "./errors";

/**
 * Just enough SQLite to read tables from a file the browser has open.
 * An iMessage database can be a gigabyte, so pages are read as they are needed
 * and nothing is loaded whole. Format: https://www.sqlite.org/fileformat2.html
 */
export type Value = number | string | Uint8Array | null;

interface Table {
  root: number;
  columns: string[];
  /** Index of the INTEGER PRIMARY KEY column, which SQLite stores as the row id. */
  key: number;
}

const CHUNK = 1 << 20;
const CHUNKS_KEPT = 48;
const MAGIC = "SQLite format 3\0";

export async function isSqlite(file: Blob): Promise<boolean> {
  return (await file.slice(0, 16).text()) === MAGIC;
}

export class Sqlite {
  #tables = new Map<string, Table>();
  #chunks = new Map<number, Uint8Array>();
  #recent = new Map<number, number>(); // page number -> where its newest copy sits in the WAL
  #text = new TextDecoder();

  private constructor(
    private readonly db: Blob,
    private readonly wal: Blob | undefined,
    private readonly pageSize: number,
    private readonly usable: number,
  ) {}

  static async open(db: Blob, wal?: Blob): Promise<Sqlite> {
    const head = new DataView(await db.slice(0, 100).arrayBuffer());
    if (head.byteLength < 100 || !(await isSqlite(db))) throw new ImportError("unreadable");
    const written = head.getUint16(16);
    const pageSize = written === 1 ? 65536 : written;
    const file = new Sqlite(db, wal, pageSize, pageSize - head.getUint8(20));
    if (head.getUint32(56) > 1) file.#text = new TextDecoder(head.getUint32(56) === 2 ? "utf-16le" : "utf-16be");
    if (wal) await file.#readWal(wal);
    await file.#readSchema();
    return file;
  }

  has(table: string): boolean {
    return this.#tables.has(table);
  }

  /** Calls `each` for every row, with the wanted columns in order. Missing columns are null. */
  async scan(table: string, wanted: string[], each: (values: Value[]) => void): Promise<void> {
    const t = this.#tables.get(table);
    if (!t) throw new ImportError("unreadable");
    const indexes = wanted.map((name) => t.columns.indexOf(name));
    await this.#walk(t.root, new Set(), async (page, offset, rowid) => {
      const cells = this.#record(page, offset, indexes);
      const values = cells instanceof Promise ? await cells : cells;
      for (let i = 0; i < indexes.length; i++) if (indexes[i] === t.key && t.key >= 0) values[i] = rowid;
      each(values);
    });
  }

  async #readWal(wal: Blob): Promise<void> {
    const head = new DataView(await wal.slice(0, 32).arrayBuffer());
    if (head.byteLength < 32 || (head.getUint32(0) & 0xfffffffe) >>> 0 !== 0x377f0682) return;
    const salt = [head.getUint32(16), head.getUint32(20)];
    let pending: [number, number][] = [];
    for (let at = 32; at + 24 + this.pageSize <= wal.size; at += 24 + this.pageSize) {
      const frame = new DataView(await wal.slice(at, at + 24).arrayBuffer());
      if (frame.getUint32(8) !== salt[0] || frame.getUint32(12) !== salt[1]) break;
      pending.push([frame.getUint32(0), at + 24]);
      if (frame.getUint32(4) > 0) {
        // Only what was committed counts.
        for (const [page, where] of pending) this.#recent.set(page, where);
        pending = [];
      }
    }
  }

  async #readSchema(): Promise<void> {
    await this.#walk(1, new Set(), async (page, offset) => {
      const cells = this.#record(page, offset, [0, 1, 3, 4]);
      const [type, name, root, sql] = cells instanceof Promise ? await cells : cells;
      if (type !== "table" || typeof name !== "string" || typeof sql !== "string" || !root) return;
      this.#tables.set(name, { root: Number(root), ...columnsOf(sql) });
    });
  }

  #page(n: number): Uint8Array | Promise<Uint8Array> {
    const inWal = this.#recent.get(n);
    if (inWal !== undefined) {
      return this.wal!.slice(inWal, inWal + this.pageSize).arrayBuffer().then((b) => new Uint8Array(b));
    }
    const at = (n - 1) * this.pageSize;
    const chunk = Math.floor(at / CHUNK);
    const cut = (bytes: Uint8Array) => bytes.subarray(at % CHUNK, (at % CHUNK) + this.pageSize);
    const held = this.#chunks.get(chunk);
    if (held) return cut(held);
    return this.db
      .slice(chunk * CHUNK, (chunk + 1) * CHUNK)
      .arrayBuffer()
      .then((buffer) => {
        const bytes = new Uint8Array(buffer);
        this.#chunks.set(chunk, bytes);
        if (this.#chunks.size > CHUNKS_KEPT) this.#chunks.delete(this.#chunks.keys().next().value!);
        return cut(bytes);
      });
  }

  async #walk(
    n: number,
    seen: Set<number>,
    row: (page: Uint8Array, offset: number, rowid: number) => Promise<void>,
  ): Promise<void> {
    if (n < 1 || seen.has(n)) throw new ImportError("unreadable");
    seen.add(n);
    const got = this.#page(n);
    const page = got instanceof Promise ? await got : got;
    const start = n === 1 ? 100 : 0;
    const type = page[start];
    if (type !== 0x05 && type !== 0x0d) throw new ImportError("unreadable");
    const cells = u16(page, start + 3);
    const pointers = start + (type === 0x05 ? 12 : 8);
    for (let i = 0; i < cells; i++) {
      const at = u16(page, pointers + i * 2);
      if (type === 0x05) {
        await this.#walk(u32(page, at), seen, row);
      } else {
        const [, a] = varint(page, at);
        const [rowid] = varint(page, a);
        await row(page, at, rowid);
      }
    }
    if (type === 0x05) await this.#walk(u32(page, start + 8), seen, row);
  }

  #record(page: Uint8Array, at: number, wanted: number[]): Value[] | Promise<Value[]> {
    const [size, a] = varint(page, at);
    const [, body] = varint(page, a);
    const most = this.usable - 35;
    if (size <= most) return this.#decode(page.subarray(body, body + size), wanted);
    const least = Math.floor(((this.usable - 12) * 32) / 255) - 23;
    const fit = least + ((size - least) % (this.usable - 4));
    const local = fit <= most ? fit : least;
    return this.#follow(page.subarray(body, body + local), u32(page, body + local), size).then((all) =>
      this.#decode(all, wanted),
    );
  }

  /** Long rows spill into a chain of overflow pages. */
  async #follow(head: Uint8Array, next: number, size: number): Promise<Uint8Array> {
    if (size > 64 << 20) throw new ImportError("unreadable");
    const all = new Uint8Array(size);
    all.set(head);
    let filled = head.length;
    while (next && filled < size) {
      const page = await this.#page(next);
      const part = page.subarray(4, 4 + Math.min(this.usable - 4, size - filled));
      all.set(part, filled);
      filled += part.length;
      next = u32(page, 0);
    }
    return all;
  }

  #decode(bytes: Uint8Array, wanted: number[]): Value[] {
    const values: Value[] = wanted.map(() => null);
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [headerSize, first] = varint(bytes, 0);
    let p = first;
    let at = headerSize;
    for (let column = 0; p < headerSize; column++) {
      const [type, next] = varint(bytes, p);
      p = next;
      const length = type >= 12 ? (type - 12) >> 1 : SIZES[type];
      const slot = wanted.indexOf(column);
      if (slot >= 0) {
        if (type >= 12) {
          const raw = bytes.subarray(at, at + length);
          values[slot] = type % 2 ? this.#text.decode(raw) : raw.slice();
        } else values[slot] = number(data, at, type);
      }
      at += length;
    }
    return values;
  }
}

const SIZES = [0, 1, 2, 3, 4, 6, 8, 8, 0, 0, 0, 0];

function number(data: DataView, at: number, type: number): number | null {
  switch (type) {
    case 1:
      return data.getInt8(at);
    case 2:
      return data.getInt16(at);
    case 3:
      return data.getInt8(at) * 65536 + data.getUint16(at + 1);
    case 4:
      return data.getInt32(at);
    case 5:
      return data.getInt16(at) * 2 ** 32 + data.getUint32(at + 2);
    case 6:
      return Number(data.getBigInt64(at));
    case 7:
      return data.getFloat64(at);
    case 8:
      return 0;
    case 9:
      return 1;
    default:
      return null;
  }
}

const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

function varint(b: Uint8Array, i: number): [value: number, next: number] {
  let value = 0;
  for (let n = 0; n < 8; n++) {
    const byte = b[i++];
    value = value * 128 + (byte & 0x7f);
    if (byte < 0x80) return [value, i];
  }
  return [value * 256 + b[i], i + 1];
}

function columnsOf(sql: string): Pick<Table, "columns" | "key"> {
  const inside = sql.slice(sql.indexOf("(") + 1, sql.lastIndexOf(")"));
  const parts: string[] = [];
  let depth = 0;
  let part = "";
  for (const c of inside) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) {
      parts.push(part);
      part = "";
    } else part += c;
  }
  parts.push(part);
  const definitions = parts
    .map((p) => p.trim())
    .filter((p) => p && !/^(primary\s+key|unique|foreign\s+key|check|constraint)\b/i.test(p));
  return {
    columns: definitions.map((d) => (/^(?:"([^"]+)"|\[([^\]]+)\]|`([^`]+)`|(\S+))/.exec(d) ?? []).slice(1).find(Boolean) ?? ""),
    key: definitions.findIndex((d) => /\binteger\s+primary\s+key\b/i.test(d)),
  };
}
