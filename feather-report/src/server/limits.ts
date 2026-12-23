import { Problem } from "../shared";
import { all, db } from "./db";
import { digest } from "./seal";
import { settings } from "./settings";

const DAY = 86_400_000;
const today = () => Math.floor(Date.now() / DAY);

export interface Limit {
  key: string;
  most: number;
  message: string;
  /** How much of it this takes. 1 when it isn't given. */
  uses?: number;
}

/** Counts a use against every limit, or against none of them if any is used up. */
export async function spend(limits: Limit[]): Promise<void> {
  const day = today();
  const marks = limits.map(() => "?").join(", ");
  const rows = await all(`SELECT key, count FROM uses WHERE day = ? AND key IN (${marks})`, day, ...limits.map((l) => l.key));
  const used = new Map(rows.map((r) => [String(r.key), Number(r.count)]));
  for (const limit of limits) {
    if ((used.get(limit.key) ?? 0) >= limit.most) throw new Problem("limit", limit.message, 429);
  }
  await (await db()).batch(
    limits.map((l) => ({
      sql: "INSERT INTO uses (key, day, count) VALUES (?, ?, ?) ON CONFLICT (key, day) DO UPDATE SET count = count + excluded.count",
      args: [l.key, day, l.uses ?? 1],
    })),
    "write",
  );
}

/** Chats cost nothing to keep and do take up space, so one address can only send so many of them a day. */
export const allowUpload = (address: string): Promise<void> =>
  spend([
    {
      key: `uploads:${digest(address)}`,
      most: settings().addressDaily,
      message: "Too many chats have been sent from your network today. Come back tomorrow.",
    },
  ]);
