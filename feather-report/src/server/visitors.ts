import { randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { Problem } from "../shared";
import { db, one, run } from "./db";
import { digest, newId, newToken } from "./seal";

const COOKIE = "feather";
const YEAR = 365 * 24 * 60 * 60 * 1000;
const CODE_LIFE = 10 * 60 * 1000;
const MOST_TRIES = 5;

/**
 * Nobody has to sign up. The first upload makes an owner and leaves a cookie.
 * Signing in with an email later puts an address on that owner, so other devices can find it.
 */
export async function ownerOf(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const row = await one("SELECT owner, expires FROM sessions WHERE token = ?", digest(token));
  if (!row || Number(row.expires) < Date.now()) return null;
  return String(row.owner);
}

export async function newOwner(): Promise<string> {
  const id = newId();
  await run("INSERT INTO owners (id, created) VALUES (?, ?)", id, Date.now());
  return id;
}

export async function newSession(owner: string): Promise<string> {
  const token = newToken();
  await run("INSERT INTO sessions (token, owner, expires) VALUES (?, ?, ?)", digest(token), owner, Date.now() + YEAR);
  return token;
}

export async function currentOwner(): Promise<string | null> {
  return ownerOf((await cookies()).get(COOKIE)?.value);
}

export async function requireOwner(): Promise<string> {
  const owner = await currentOwner();
  if (!owner) throw new Problem("nobody", "This browser has nothing saved here.", 401);
  return owner;
}

export async function ensureOwner(): Promise<string> {
  const known = await currentOwner();
  if (known) return known;
  const owner = await newOwner();
  await remember(await newSession(owner));
  return owner;
}

async function remember(token: string): Promise<void> {
  const h = await headers();
  const secure = (h.get("x-forwarded-proto") ?? "").startsWith("https") || (process.env.APP_URL ?? "").startsWith("https");
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: YEAR / 1000 });
}

export async function forgetVisitor(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE token = ?", digest(token));
  jar.delete(COOKIE);
}

export async function emailOf(owner: string): Promise<string | null> {
  const row = await one("SELECT email FROM owners WHERE id = ?", owner);
  return row?.email ? String(row.email) : null;
}

export function readEmail(value: unknown): string {
  const email = String(value ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) {
    throw new Problem("bad-email", "That doesn't look like an email address.");
  }
  return email;
}

/** Makes a six-digit code. Only its digest is stored. */
export async function newCode(email: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await run(
    `INSERT INTO codes (email, code, expires, tries) VALUES (?, ?, ?, 0)
     ON CONFLICT (email) DO UPDATE SET code = excluded.code, expires = excluded.expires, tries = 0`,
    email,
    digest(`${email}:${code}`),
    Date.now() + CODE_LIFE,
  );
  return code;
}

/** Checks a code and returns the owner that email belongs to, bringing along what this browser already had. */
export async function redeemCode(email: string, code: string, here: string | null): Promise<string> {
  const row = await one(
    "UPDATE codes SET tries = tries + 1 WHERE email = ? AND expires > ? AND tries < ? RETURNING code",
    email,
    Date.now(),
    MOST_TRIES,
  );
  if (!row) throw new Problem("old-code", "That code has run out. Ask for a new one.");
  if (row.code !== digest(`${email}:${code.replace(/\D/g, "")}`)) {
    throw new Problem("wrong-code", "That isn't the code we sent. Check the newest email.");
  }
  await run("DELETE FROM codes WHERE email = ?", email);

  const known = await one("SELECT id FROM owners WHERE email = ?", email);
  if (!known) {
    // A browser that is already signed in to another address keeps the two apart.
    const free = here && !(await emailOf(here)) ? here : await newOwner();
    await run("UPDATE owners SET email = ? WHERE id = ?", email, free);
    return free;
  }
  const owner = String(known.id);
  if (here && here !== owner && !(await emailOf(here))) {
    await (await db()).batch(
      [
        { sql: "UPDATE chats SET owner = ? WHERE owner = ?", args: [owner, here] },
        { sql: "UPDATE reports SET owner = ? WHERE owner = ?", args: [owner, here] },
        { sql: "UPDATE sessions SET owner = ? WHERE owner = ?", args: [owner, here] },
        { sql: "DELETE FROM owners WHERE id = ?", args: [here] },
      ],
      "write",
    );
  }
  return owner;
}

export async function signIn(owner: string): Promise<void> {
  await remember(await newSession(owner));
}

/** Everything this person has here, gone. */
export async function deleteOwner(owner: string): Promise<void> {
  await (await db()).batch(
    [
      { sql: "DELETE FROM reports WHERE owner = ?", args: [owner] },
      { sql: "DELETE FROM chats WHERE owner = ?", args: [owner] },
      { sql: "DELETE FROM sessions WHERE owner = ?", args: [owner] },
      { sql: "DELETE FROM owners WHERE id = ?", args: [owner] },
    ],
    "write",
  );
}

/** For tests. */
