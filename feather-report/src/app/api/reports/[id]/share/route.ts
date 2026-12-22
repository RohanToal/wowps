import { readJson, route } from "@/server/http";
import { shareReport } from "@/server/reports";
import { requireOwner } from "@/server/visitors";

export const POST = route(async (request, { id }) => {
  const { shared } = await readJson(request);
  await shareReport(id, await requireOwner(), shared === true);
  return { shared: shared === true };
});
