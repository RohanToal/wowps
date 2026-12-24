import { after } from "next/server";
import { writeReport } from "@/server/desk";
import { route } from "@/server/http";
import { deleteReport, viewReport } from "@/server/reports";
import { currentOwner, requireOwner } from "@/server/visitors";

export const maxDuration = 300;

export const GET = route(async (_, { id }) => {
  const { view, needsHelp } = await viewReport(id, await currentOwner());
  // The server stopped in the middle of this one. Whoever is waiting for it gets it going again.
  if (needsHelp) after(() => writeReport(id));
  return view;
});

export const DELETE = route(async (_, { id }) => deleteReport(id, await requireOwner()));
