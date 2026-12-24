import { readJson, route } from "@/server/http";
import { currentOwner, readEmail, signIn, redeemCode } from "@/server/visitors";

export const POST = route(async (request) => {
  const { email, code } = await readJson(request);
  const address = readEmail(email);
  await signIn(await redeemCode(address, String(code ?? ""), await currentOwner()));
  return { email: address };
});
