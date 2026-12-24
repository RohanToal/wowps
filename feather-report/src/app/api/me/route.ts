import { route } from "@/server/http";
import { features } from "@/server/settings";
import { currentOwner, deleteOwner, emailOf, forgetVisitor, requireOwner } from "@/server/visitors";
import type { Me } from "@/shared";

export const GET = route(async (): Promise<Me> => {
  const owner = await currentOwner();
  return { email: owner ? await emailOf(owner) : null, features: features() };
});

/** Deletes every chat and report this person has here. */
export const DELETE = route(async () => {
  await deleteOwner(await requireOwner());
  await forgetVisitor();
});
