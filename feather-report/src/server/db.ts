import { mkdirSync } from "node:fs";
import { createClient, type Client, type InValue, type Row } from "@libsql/client";
import { localFolder, settings } from "./settings";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS owners (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    expires INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS codes (
    email TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    expires INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0
  )`,
  // "about" is the title and people. "body" is the messages, and is emptied when the chat expires.
  `CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    created INTEGER NOT NULL,
    expires INTEGER NOT NULL,
    about BLOB NOT NULL,
    body BLOB
  )`,
  `CREATE INDEX IF NOT EXISTS chats_owner ON chats (owner)`,
  `CREATE INDEX IF NOT EXISTS chats_expires ON chats (expires)`,
  `CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    chat TEXT NOT NULL,
    owner TEXT NOT NULL,
    created INTEGER NOT NULL,
    status TEXT NOT NULL,
    beat INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0,
    problem TEXT,
    counted INTEGER NOT NULL DEFAULT 0,
    shared INTEGER NOT NULL DEFAULT 0,
    request BLOB NOT NULL,
    doc BLOB,
    mutters BLOB,
    reading BLOB
  )`,
  `CREATE INDEX IF NOT EXISTS reports_owner ON reports (owner)`,
  // Every chat a report was written from. "chat" above is the one it was ordered from, and is in here too.
  `CREATE TABLE IF NOT EXISTS readings (
    report TEXT NOT NULL,
    chat TEXT NOT NULL,
    place INTEGER NOT NULL,
    PRIMARY KEY (report, chat)
  )`,
  `CREATE INDEX IF NOT EXISTS readings_chat ON readings (chat)`,
  `CREATE TABLE IF NOT EXISTS uses (
    key TEXT NOT NULL,
    day INTEGER NOT NULL,
    count INTEGER NOT NULL,
    PRIMARY KEY (key, day)
  )`,
];

/** Columns that came later, for databases that were made before them. */
const ADDED = [{ table: "reports", column: "reading", type: "BLOB" }];

// Kept on globalThis so a reload in development doesn't open a second connection.
const held = globalThis as typeof globalThis & { featherDb?: Promise<Client> };

async function open(): Promise<Client> {
  const { databaseUrl, databaseToken } = settings();
  const folder = localFolder();
  if (folder) mkdirSync(folder, { recursive: true, mode: 0o700 });
  const client = createClient({ url: databaseUrl, authToken: databaseToken });
  if (folder) {
    await client.execute("PRAGMA journal_mode = WAL");
    await client.execute("PRAGMA busy_timeout = 5000");
    await client.execute("PRAGMA secure_delete = ON");
  }
  await client.batch(SCHEMA, "write");
  for (const { table, column, type } of ADDED) {
    const { rows } = await client.execute({ sql: "SELECT 1 FROM pragma_table_info(?) WHERE name = ?", args: [table, column] });
    if (!rows.length) await client.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
  return client;
}

export function db(): Promise<Client> {
  held.featherDb ??= open().catch((e) => {
    held.featherDb = undefined;
    throw e;
  });
  return held.featherDb;
}

export async function run(sql: string, ...args: InValue[]): Promise<number> {
  return (await (await db()).execute({ sql, args })).rowsAffected;
}

/** All of them or none of them. */
export async function together(...statements: [sql: string, ...args: InValue[]][]): Promise<number[]> {
  const done = await (await db()).batch(statements.map(([sql, ...args]) => ({ sql, args })), "write");
  return done.map((r) => r.rowsAffected);
}

export async function all(sql: string, ...args: InValue[]): Promise<Row[]> {
  return (await (await db()).execute({ sql, args })).rows;
}

export async function one(sql: string, ...args: InValue[]): Promise<Row | undefined> {
  return (await all(sql, ...args))[0];
}

/** For tests. */
export async function closeDb(): Promise<void> {
  const client = await held.featherDb;
  held.featherDb = undefined;
  client?.close();
}
