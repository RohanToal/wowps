import type { Features } from "../shared";

/** What to expect before a very long chat is handed over: all of it is read, and that takes more. */
export function LongRead({ total, several = false, features }: { total: number; several?: boolean; features?: Features }) {
  if (!features?.ai || total <= features.long.from) return null;
  const [these, are, them] = several ? ["Together these chats are", "they’re", "them"] : ["This chat is", "it’s", "it"];
  return (
    <p>
      {these} too long to read in one go, so {are} read in about {Math.ceil(total / features.long.part)} parts. Every message of {them} is read. That takes longer than a short
      chat{features.local && " and uses more of your Claude plan"}.
    </p>
  );
}
