import { renderToString } from "react-dom/server";
import type { Backend } from "../src/ui/backend";
import type { Nav } from "../src/ui/nav";
import { Everything } from "./Everything";
import { nameOf } from "./places";

/** The front page, drawn while building, so there's something to see before the script has started. */
export function firstPage(): string {
  const nav: Nav = { Link: ({ href, ...rest }) => <a {...rest} href={`#${nameOf(href)}`} />, go: () => {}, anchor: () => "" };
  const features = { ai: true, mail: false, keepDays: 7, keepHoursUnused: 48, local: true, long: { from: 4500, part: 4500 } };
  return renderToString(<Everything nav={nav} backend={{} as Backend} href="/" features={features} />);
}
