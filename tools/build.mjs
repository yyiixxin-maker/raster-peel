import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const js = await build({
  entryPoints: ["src/app.ts"],
  bundle: true,
  write: false,
  format: "iife",
  target: ["es2022"],
  minify: true,
  legalComments: "none",
  charset: "utf8",
});
const html = await readFile("web/index.html", "utf8");
const css = await readFile("web/screen.css", "utf8");
const out = html
  .replace("/* STYLES */", () => css)
  .replace("/* PROGRAM */", () =>
    js.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script"),
  );
await mkdir("docs", { recursive: true });
await writeFile("docs/index.html", out);
console.log("Built docs/index.html");
