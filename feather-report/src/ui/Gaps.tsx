import { shortDate, thousands } from "../engine/stats";
import type { Cut, Hole, Source } from "../engine/types";
import { appName } from "./setup/guides";

const MOST_HOLES = 3;

/** What a chat seems to be missing and how to get it, or nothing at all. */
export function Gaps({ source, cut, holes }: { source: Source; cut?: Cut | null; holes?: Hole[] }) {
  const app = appName(source);
  const shown = (holes ?? []).slice(0, MOST_HOLES).map(([a, b]) => `${shortDate(a)} to ${shortDate(b)}`);
  const more = (holes?.length ?? 0) - shown.length;
  return (
    <>
      {cut?.why === "most" &&
        (cut.most < 40_000 ? (
          <p>
            That’s about as much as {app} exports when photos come along. Without media it usually goes back up to 40,000 messages, so export the chat again that way and add the new file.
          </p>
        ) : (
          <p>
            That’s about as much as {app} exports: usually the latest {thousands(cut.most)} messages, and nothing before them. If you have an older export of this chat, add it and the two become one.
          </p>
        ))}
      {cut?.why === "part" && (
        <p>
          Long chats come in several files, and <b>{cut.file}</b> wasn’t there. Add it and they’re put together.
        </p>
      )}
      {cut?.why === "year" && (
        <p>
          This goes back exactly one year, which is all {app} exports unless you ask for more. For the rest, export it again with All time as the date range and add the new file.
        </p>
      )}
      {shown.length > 0 && (
        <p>
          Nothing is here from {shown.join(", or from ")}
          {more > 0 && `, or from ${more} other stretches`}. Whoever writes about this chat is told, and won’t take it for a silence.
        </p>
      )}
    </>
  );
}
