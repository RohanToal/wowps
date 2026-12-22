import { addressOf, readJson, route } from "@/server/http";
import { spend } from "@/server/limits";
import { sendCode } from "@/server/mail";
import { digest } from "@/server/seal";
import { features } from "@/server/settings";
import { newCode, readEmail } from "@/server/visitors";
import { Problem } from "@/shared";

export const POST = route(async (request) => {
  if (!features().mail) throw new Problem("no-mail", "Email isn't set up on this site.", 404);
  const email = readEmail((await readJson(request)).email);
  const message = "That's a lot of codes for one day. Try again tomorrow.";
  await spend([
    { key: `code:${digest(email)}`, most: 8, message },
    { key: `codes:${digest(addressOf(request))}`, most: 30, message },
  ]);
  await sendCode(email, await newCode(email));
});
