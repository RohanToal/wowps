import { Problem } from "../shared";
import { all, db } from "./db";

const DAY = 86_400_000;
const today = () => Math.floor(Date.now() / DAY);

export interface Limit {
  key: string;
  most: number;
  message: string;
}

/** Counts one use against every limit, or none of them if any is used up. */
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
      sql: "INSERT INTO uses (key, day, count) VALUES (?, ?, 1) ON CONFLICT (key, day) DO UPDATE SET count = count + 1",
      args: [l.key, day],
    })),
    "write",
  );
}
