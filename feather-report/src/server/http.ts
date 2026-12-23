import { gunzipSync } from "node:zlib";
import { Problem } from "../shared";

const MB = 1024 * 1024;

type Context = { params: Promise<Record<string, string>> };

/** Wraps a route: turns what it returns into JSON and what it throws into something a person can read. */
export function route(
  handler: (request: Request, params: Record<string, string>) => Promise<unknown>,
): (request: Request, context: Context) => Promise<Response> {
  return async (request, context) => {
    try {
      if (request.method !== "GET") sameSiteOnly(request);
      const result = await handler(request, (await context.params) ?? {});
      if (result instanceof Response) return result;
      return Response.json(result ?? {}, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof Problem) {
        return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
      }
      console.error(`${request.method} ${new URL(request.url).pathname} failed:`, e instanceof Error ? e.stack : e);
      return Response.json(
        { error: { code: "broken", message: "Something broke on our side. Try again in a minute." } },
        { status: 500 },
      );
    }
  };
}

/** Another website must not be able to press buttons here on someone's behalf. */
function sameSiteOnly(request: Request): void {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const foreign = (site && site !== "same-origin" && site !== "none") || (origin && URL.canParse(origin) && new URL(origin).host !== host);
  if (foreign) throw new Problem("elsewhere", "That request came from another site.", 403);
}

const tooBig = () => new Problem("too-big", "That chat is too big for this site. A shorter stretch of it would fit.", 413);

async function read(request: Request, most: number): Promise<Buffer> {
  if (Number(request.headers.get("content-length") ?? 0) > most) throw tooBig();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > most) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = JSON.parse((await read(request, MB / 4)).toString() || "{}");
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch (e) {
    if (e instanceof Problem) throw e;
  }
  throw new Problem("unreadable", "That request made no sense.");
}

/** Chats are sent gzipped. The second limit is for zips that unpack into something enormous. */
export async function readChat(request: Request): Promise<unknown> {
  const packed = await read(request, 40 * MB);
  try {
    return JSON.parse(gunzipSync(packed, { maxOutputLength: 250 * MB }).toString());
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw tooBig();
    throw new Problem("damaged", "That chat arrived damaged. Try sending it again.");
  }
}

export function addressOf(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}
