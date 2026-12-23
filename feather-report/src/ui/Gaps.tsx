import { Fragment } from "react";
import { missingFiles, type Files } from "../engine/files";
import { shortDate, thousands } from "../engine/stats";
import type { Cut, Hole, Source } from "../engine/types";
import { appName } from "./setup/guides";

const MOST_HOLES = 3;
const MOST_NAMES = 5;

/** What a chat seems to be missing and how to get it, or nothing at all. */
export function Gaps({ source, total, cut, holes }: { source: Source; total: number; cut?: Cut | null; holes?: Hole[] }) {
  const app = appName(source);
  const shown = (holes ?? []).slice(0, MOST_HOLES).map(([a, b]) => `${shortDate(a)} to ${shortDate(b)}`);
  const more = (holes?.length ?? 0) - shown.length;
  return (
    <>
      {cut?.why === "most" &&
        (total > cut.most * 1.1 ? (
          <p>
            This may still not be the beginning. {app} usually exports the latest {thousands(cut.most)} messages and nothing before them, and the oldest file here has about that many. If you have an even older one, add that too.
          </p>
        ) : cut.most < 40_000 ? (
          <p>
            That’s about as much as {app} exports when photos come along. Without media it usually goes back up to 40,000 messages, so export the chat again that way and add the new file.
          </p>
        ) : (
          <p>
            That’s about as much as {app} exports: usually the latest {thousands(cut.most)} messages, and nothing before them. If you have an older export of this chat, add it and the two become one.
          </p>
        ))}
      {cut?.why === "part" && <MissingFiles files={cut} />}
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

function MissingFiles({ files }: { files: Files }) {
  const missing = missingFiles(files);
  const named = missing.length > MOST_NAMES ? missing.slice(0, MOST_NAMES - 1) : missing;
  const more = missing.length - named.length;
  if (missing.length === 1) {
    return (
      <p>
        Long chats come in several files, and <b>message_{missing[0]}.json</b> wasn’t there. Add it, or the zip it’s in, and they’re put together.
      </p>
    );
  }
  return (
    <p>
      Long chats come in several files, and these weren’t there:{" "}
      {named.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && (i === named.length - 1 && !more ? " and " : ", ")}
          <b>message_{n}.json</b>
        </Fragment>
      ))}
      {more > 0 && ` and ${more} more`}. Add them, or the zip they’re in, and they’re put together.
    </p>
  );
}
