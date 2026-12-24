/**
 * Builds the preview: the whole app as static files, with chats kept in the browser and Claude asked through the page.
 * It's made to be published as an artifact on claude.ai. Run `npm run preview:build`, then publish what's in preview/dist.
 */
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = here("./dist/");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const common = {
  bundle: true,
  format: "esm",
  jsx: "automatic",
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_CONTACT_EMAIL": '""' },
  logLevel: "warning",
};

const { metafile } = await build({
  ...common,
  entryPoints: { app: here("./main.tsx") },
  outdir: out,
  minify: true,
  metafile: true,
});
await build({
  ...common,
  entryPoints: { app: here("../src/ui/app.css") },
  outdir: out,
  minify: true,
  loader: { ".woff2": "file", ".woff": "file" },
  assetNames: "fonts/[name]",
});

const drawing = here("./dist/first.mjs");
await build({ ...common, entryPoints: [here("./first.tsx")], outfile: drawing, platform: "node", packages: "external" });
const { firstPage } = await import(pathToFileURL(drawing).href);
const page = await readFile(here("./index.html"), "utf8");
await writeFile(`${out}index.html`, page.replace("<!-- first page -->", () => firstPage()));
await rm(drawing);

const kb = async (file) => `${file} ${Math.round((await stat(out + file)).size / 1024)} KB`;
console.log(await Promise.all(["index.html", "app.js", "app.css"].map(kb)).then((all) => all.join(", ")), `(${Object.keys(metafile.inputs).length} modules)`);
