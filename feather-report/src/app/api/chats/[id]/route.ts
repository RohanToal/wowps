import { unpackMore } from "@/engine/wire";
import { addMessages, deleteChat, describeChat } from "@/server/chats";
import { addressOf, readChat, route } from "@/server/http";
import { allowUpload } from "@/server/limits";
import { requireOwner } from "@/server/visitors";
import { Problem } from "@/shared";

export const GET = route(async (_, { id }) => describeChat(id, await requireOwner()));

/** Another export of the same chat, for the messages that aren't here yet. */
export const PATCH = route(async (request, { id }) => {
  const owner = await requireOwner();
  await allowUpload(addressOf(request));
  const sent = await readChat(request);
  let more;
  try {
    more = unpackMore(sent);
  } catch {
    throw new Problem("damaged", "Those messages arrived damaged. Try sending them again.");
  }
  return addMessages(id, owner, more);
});

export const DELETE = route(async (_, { id }) => deleteChat(id, await requireOwner()));
