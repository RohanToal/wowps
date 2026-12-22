import { unpack } from "@/engine/wire";
import { listChats, saveChat } from "@/server/chats";
import { addressOf, readChat, route } from "@/server/http";
import { allowUpload } from "@/server/limits";
import { currentOwner, ensureOwner } from "@/server/visitors";
import { Problem } from "@/shared";
import { MIN_MESSAGES } from "@/engine/parse";

export const GET = route(async () => {
  const owner = await currentOwner();
  return owner ? listChats(owner) : [];
});

export const POST = route(async (request) => {
  await allowUpload(addressOf(request));
  const chat = checked(await readChat(request));
  if (chat.messages.length < MIN_MESSAGES) throw new Problem("too-short", `A chat needs at least ${MIN_MESSAGES} messages.`);
  return { id: await saveChat(await ensureOwner(), chat) };
});

function checked(input: unknown) {
  try {
    return unpack(input);
  } catch {
    throw new Problem("damaged", "That chat arrived damaged. Try sending it again.");
  }
}
