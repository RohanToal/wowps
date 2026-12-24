import { chatNumbers } from "@/server/chats";
import { route } from "@/server/http";
import { requireOwner } from "@/server/visitors";

export const GET = route(async (_, { id }) => chatNumbers(id, await requireOwner()));
