import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { viewReport } from "@/server/reports";
import { Problem } from "@/shared";

export const alt = "A report, in an envelope with a pigeon on the stamp";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/**
 * The image renderer looks up characters its font doesn't have at Google and sends the text along.
 * Titles are private, so it only ever gets characters this font has.
 */
const inTheFont = /^[ -~À-ÖØ-öø-ÿ‘’“”–—…]+$/;

/** The picture chat apps show under a shared link. A report nobody has shared gets an envelope without a title. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const [letter, font, title] = await Promise.all([
    readFile(join(process.cwd(), "src/app/r/[id]/letter.png"), "base64"),
    readFile(join(process.cwd(), "node_modules/@fontsource/caprasimo/files/caprasimo-latin-400-normal.woff")),
    sharedTitle((await params).id),
  ]);
  const fits = title && inTheFont.test(title) ? title : "";
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", fontFamily: "Caprasimo", color: "#1e1b24" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <img src={`data:image/png;base64,${letter}`} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            width: 960,
            height: 230,
            marginTop: 275,
            marginLeft: 108,
            fontSize: fits.length > 60 ? 54 : fits.length > 34 ? 66 : 82,
            lineHeight: 1.05,
          }}
        >
          {fits}
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Caprasimo", data: font, weight: 400, style: "normal" }] },
  );
}

async function sharedTitle(id: string): Promise<string> {
  try {
    // Nobody in particular is asking, so this only finds reports that are shared.
    return (await viewReport(id, null)).view.doc?.title ?? "";
  } catch (e) {
    if (e instanceof Problem) return "";
    throw e;
  }
}
