import { after } from "next/server";
import { writeReport } from "@/server/desk";
import { route } from "@/server/http";
import { retryReport } from "@/server/reports";
import { requireOwner } from "@/server/visitors";

export const maxDuration = 300;

export const POST = route(async (_, { id }) => {
  await retryReport(id, await requireOwner());
  after(() => writeReport(id));
});
