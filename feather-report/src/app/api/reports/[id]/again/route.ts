import { after } from "next/server";
import { writeReport } from "@/server/desk";
import { addressOf, route } from "@/server/http";
import { orderAgain } from "@/server/reports";
import { requireOwner } from "@/server/visitors";

export const maxDuration = 300;

export const POST = route(async (request, { id }) => {
  const report = await orderAgain(await requireOwner(), id, addressOf(request));
  after(() => writeReport(report));
  return { id: report };
});
