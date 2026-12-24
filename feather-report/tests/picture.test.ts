import { ImageResponse } from "next/og";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const report = vi.hoisted(() => ({ title: "" }));
vi.mock("@/server/reports", () => ({ viewReport: async () => ({ view: { doc: { title: report.title } } }) }));
const { default: Picture } = await import("@/app/r/[id]/opengraph-image");

/** Every printable character the picture lets through. */
const span = (from: number, to: number) => String.fromCharCode(...Array.from({ length: to - from + 1 }, (_, i) => from + i));
const EVERYTHING = `${span(0x20, 0x7e)}${span(0xc0, 0xd6)}${span(0xd8, 0xf6)}${span(0xf8, 0xff)}‘’“”–—…`;

describe("the picture under a shared link", () => {
  const asked: string[] = [];
  beforeEach(() => {
    asked.length = 0;
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
      // The layout engine loads itself from a data: address. That goes nowhere.
      if (String(url).startsWith("data:")) return real(url, init);
      asked.push(String(url).slice(0, 200));
      return new Response("", { status: 404 });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const draw = async (title: string) => {
    report.title = title;
    const image = await Picture({ params: Promise.resolve({ id: "x" }) });
    return Buffer.from(await image.arrayBuffer());
  };

  it("never sends a title to anyone, whatever is in it", async () => {
    const blank = await draw("");
    for (const title of [EVERYTHING, "Zoë’s “fine” – and what it cost", "二人の話", "We need to talk 😬", "Мы и они"]) {
      const picture = await draw(title);
      expect(picture.subarray(1, 4).toString()).toBe("PNG");
      expect(asked, title).toEqual([]);
      // Titles the font can't spell are left out.
      expect(picture.equals(blank), title).toBe(!/^[\x20-\xff‘’“”–—…]+$/.test(title));
    }
    // Six pictures take a while on a busy machine.
  }, 30_000);

  it("would have, without the check", async () => {
    const div = { type: "div", props: { style: { display: "flex" }, children: "二人の話" }, key: null } as unknown as ReactElement;
    await new ImageResponse(div).arrayBuffer().catch(() => {});
    expect(asked.join()).toContain("fonts.googleapis.com");
  });
});
