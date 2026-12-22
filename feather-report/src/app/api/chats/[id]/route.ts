import { unpackNewer } from "@/engine/wire";
import { addMessages, deleteChat, describeChat } from "@/server/chats";
import { addressOf, readChat, route } from "@/server/http";
import { allowUpload } from "@/server/limits";
import { requireOwner } from "@/server/visitors";
import { Problem } from "@/shared";

export const GET = route(async (_, { id }) => describeChat(id, await requireOwner()));

/** Newer messages from the same chat. */
export const PATCH = route(async (request, { id }) => {
  const owner = await requireOwner();
  await allowUpload(addressOf(request));
  const sent = await readChat(request);
  let newer;
  try {
    newer = unpackNewer(sent);
  } catch {
    throw new Problem("damaged", "Those messages arrived damaged. Try sending them again.");
  }
  return addMessages(id, owner, newer);
});

export const DELETE = route(async (_, { id }) => deleteChat(id, await requireOwner()));
