import { crc32, deflateRawSync } from "node:zlib";
import type { Chat, Message, MessageKind } from "@/engine/types";

/** Builds a zip in memory, the way a phone would. */
export function zip(files: Record<string, string | Uint8Array>, name = "export.zip"): File {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const [path, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const packed = deflateRawSync(data);
    const title = Buffer.from(path);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(title.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc32(data), 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(title.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(local, title, packed);
    central.push(entry, title);
    at += 30 + title.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(at, 16);
  return new File([Buffer.concat([...parts, directory, end])], name);
}

/** Pads a short fixture past the 30 message minimum. */
export function repeat(lines: string[], times: number): string {
  return Array.from({ length: times }, () => lines.join("\n")).join("\n");
}

export const utc = (iso: string) => Date.parse(`${iso}Z`);

const LINES: [text: string, kind?: MessageKind][] = [
  ["ok"],
  ["are you coming or not"],
  ["haha"],
  ["on my way, five minutes"],
  ["", "photo"],
  ["did you call your mum back?"],
  ["not yet. I know, I know"],
  ["안녕하세요 오늘 뭐 먹을까"],
  ["that is not what I said and you know it"],
  ["😂😂"],
  ["The dentist moved it to Thursday,\nso I can't pick up the kids.\nCan you?"],
  ["", "voice"],
  ["love you"],
  ["we should go back there one day, just the two of us, when it's not raining the whole time"],
];

/** Years of an ordinary chat between two people. The same number always gives the same chat. */
export function longChat(count: number, seed = 1): Chat {
  let state = seed;
  const random = () => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
  let at = utc(`201${seed % 10}-03-01T08:00:00`);
  const messages = Array.from({ length: count }, (): Message => {
    // Mostly quick back and forth, now and then a night or a week of nothing.
    const quiet = random();
    at += Math.round(quiet > 0.97 ? 7 * 3_600_000 + random() * 90 * 3_600_000 : random() * 240_000);
    const [text, kind = "text"] = LINES[Math.floor(random() * LINES.length)];
    return { at, who: random() > 0.45 ? 1 : 0, text, kind };
  });
  const people = [`Reader ${seed}`, `Friend ${seed}`].map((name, id) => ({ id, name, aliases: [name] }));
  return { kind: "friend", source: "whatsapp", title: `Friend ${seed}`, people, me: 0, messages };
}
