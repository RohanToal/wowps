import { after } from "next/server";
import { writeReport } from "@/server/desk";
import { addressOf, readJson, route } from "@/server/http";
import { orderReport, readOrder } from "@/server/reports";
import { requireOwner } from "@/server/visitors";

// Writing goes on after the response has been sent, for as long as the host allows.
export const maxDuration = 300;

export const POST = route(async (request, { id }) => {
  const owner = await requireOwner();
  const report = await orderReport(owner, id, readOrder(await readJson(request)), addressOf(request));
  after(() => writeReport(report));
  return { id: report };
});
