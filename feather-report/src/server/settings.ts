import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hkdfSync, randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { Features } from "../shared";

const env = (name: string): string | undefined => process.env[name]?.trim() || undefined;

function number(name: string, fallback: number): number {
  const raw = env(name);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number, got "${raw}".`);
  return n;
}

function address(name: string): string | undefined {
  const raw = env(name);
  if (raw && !/^https?:\/\/[^/\s]+/.test(raw)) throw new Error(`${name} must be a full address such as https://example.com, got "${raw}".`);
  return raw?.replace(/\/+$/, "");
}

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

function effort(): Effort {
  const raw = env("REPORT_EFFORT") ?? "medium";
  if (!EFFORTS.includes(raw as Effort)) throw new Error(`REPORT_EFFORT must be one of ${EFFORTS.join(", ")}.`);
  return raw as Effort;
}

/** The SDK takes a key from the environment or a sign-in saved by `ant auth login`. Look in the same places. */
function hasClaude(): boolean {
  if (env("ANTHROPIC_API_KEY") || env("ANTHROPIC_AUTH_TOKEN") || env("ANTHROPIC_PROFILE") || env("ANTHROPIC_FEDERATION_RULE_ID")) {
    return true;
  }
  const folder = env("ANTHROPIC_CONFIG_DIR") ?? join(env("XDG_CONFIG_HOME") ?? join(homedir(), ".config"), "anthropic");
  return existsSync(join(folder, "configs"));
}

export function settings() {
  return {
    databaseUrl: env("DATABASE_URL") ?? "file:./data/feather.db",
    databaseToken: env("DATABASE_AUTH_TOKEN"),
    appUrl: address("APP_URL"),
    cronSecret: env("CRON_SECRET"),

    ai: hasClaude(),
    reportModel: env("REPORT_MODEL") ?? "claude-opus-5-6",
    readingModel: env("READING_MODEL") ?? env("REPORT_MODEL") ?? "claude-opus-5-6",
    notesModel: env("NOTES_MODEL") ?? "claude-haiku-5-5",
    effort: effort(),
    // The least leaves room for notes on a very long chat. The most leaves room in Claude's memory for the answer.
    transcriptTokens: Math.max(60_000, Math.min(700_000, number("MAX_TRANSCRIPT_TOKENS", 500_000))),

    visitorDaily: number("LIMIT_PER_VISITOR", 40),
    addressDaily: number("LIMIT_PER_ADDRESS", 80),
    totalDaily: number("LIMIT_PER_DAY", 200),

    keepDays: number("KEEP_DAYS", 7),
    keepHoursUnused: number("KEEP_HOURS_UNUSED", 48),

    smtpUrl: env("SMTP_URL"),
    mailFrom: env("MAIL_FROM"),
  };
}

export function features(): Features {
  const s = settings();
  return {
    ai: s.ai,
    // Without its own address the site can't say where a finished report is.
    mail: Boolean(s.smtpUrl && s.mailFrom && s.appUrl),
    keepDays: s.keepDays,
    keepHoursUnused: s.keepHoursUnused,
    local: false,
    // An everyday message with its number, name and time comes to about 22 tokens.
    long: { from: Math.round(s.transcriptTokens / 22_000) * 1000, part: 3500 },
  };
}

/** What whoever runs this should know about how it is set up. Printed when the server starts. */
export function advice(): string[] {
  const s = settings();
  const out: string[] = [];
  if (!s.ai) out.push("No Claude credentials found, so reports are counted and not written. Set ANTHROPIC_API_KEY to turn Frank on.");
  if (s.smtpUrl && !features().mail) out.push("SMTP_URL is set, but email also needs MAIL_FROM and APP_URL. It stays off until then.");
  return out;
}

/** The folder a local database lives in, or null when the database is somewhere else. */
export function localFolder(): string | null {
  const { databaseUrl } = settings();
  if (!databaseUrl.startsWith("file:")) return null;
  return dirname(resolve(databaseUrl.slice(5)));
}

let secret: Buffer | undefined;

function appSecret(): Buffer {
  if (secret) return secret;
  const given = env("APP_SECRET");
  if (given) {
    if (given.length < 32) throw new Error("APP_SECRET is too short. Use at least 32 characters: openssl rand -hex 32");
    return (secret = Buffer.from(given));
  }
  const folder = localFolder();
  if (!folder) {
    throw new Error("Set APP_SECRET. Chats are encrypted with it, and it has to stay the same between restarts: openssl rand -hex 32");
  }
  // On one machine with a database file, keep the secret next to it.
  const path = join(folder, "secret");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (!existsSync(path)) {
    try {
      writeFileSync(path, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
  return (secret = Buffer.from(readFileSync(path, "utf8").trim()));
}

const keys = new Map<string, Buffer>();

/** A separate key for each use, all from the one secret. */
export function keyFor(purpose: string): Buffer {
  let key = keys.get(purpose);
  if (!key) {
    key = Buffer.from(hkdfSync("sha256", appSecret(), "feather-report", purpose, 32));
    keys.set(purpose, key);
  }
  return key;
}
