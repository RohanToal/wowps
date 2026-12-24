import { timingSafeEqual } from "node:crypto";
import { tidy } from "@/server/chats";
import { route } from "@/server/http";
import { digest } from "@/server/seal";
import { settings } from "@/server/settings";
import { Problem } from "@/shared";

/** For hosts that don't keep a process running. Call it hourly with "Authorization: Bearer $CRON_SECRET". */
export const GET = route(async (request) => {
  const { cronSecret } = settings();
  const given = digest(request.headers.get("authorization") ?? "");
  const wanted = digest(`Bearer ${cronSecret}`);
  if (!cronSecret || !timingSafeEqual(Buffer.from(given), Buffer.from(wanted))) throw new Problem("no", "Not allowed.", 401);
  return tidy();
});
