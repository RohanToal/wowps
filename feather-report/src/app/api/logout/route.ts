import { route } from "@/server/http";
import { forgetVisitor } from "@/server/visitors";

export const POST = route(async () => forgetVisitor());
