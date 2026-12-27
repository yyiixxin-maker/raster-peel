// Headless reproduction of the five views. No canvas or native graphics API.
import { build } from "esbuild";
import { writeFile, readFile, stat } from "node:fs/promises";
import { crc32, deflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";

await build({
  stdin: {
    contents: [
      'export { Buffer3D } from "./src/raster";',
      'export { resolve, ShadowMap } from "./src/shade";',
      'export { lighthouse } from "./src/scenes";',
      'export { orbit, view } from "./src/math";',
      'export { parseObj } from "./src/obj";',
    ].join("\n"),
    resolveDir: process.cwd(),
    loader: "ts",
  },
  platform: "node",
  target: "node22",
  format: "esm",
  bundle: true,
  outfile: "dist/render.mjs",
});
const { Buffer3D, ShadowMap, resolve, lighthouse, orbit, view, parseObj } =
  await import(pathToFileURL("dist/render.mjs").href);
const input = process.argv[2];
if (input && (await stat(input)).size > 2_000_000)
  throw new RangeError("OBJ exceeds 2 MB");
const scene = input ? parseObj(await readFile(input, "utf8")) : lighthouse();
const camera = input
  ? orbit(0.6, 0.35, 13, [0, 0, 0], 32)
  : orbit(-0.43, 0.32, 14.1, [0, 1.05, 0], 32);
const n = 352,
  passes = ["color", "wire", "normal", "depth", "overdraw"];
const frame = new Buffer3D(n, n, 4).draw(scene, view(camera, 1));
const light = new ShadowMap(scene);
const stride = n * passes.length * 4 + 1;
const raw = Buffer.alloc(stride * n); // each row begins with PNG filter 0
for (const [column, pass] of passes.entries()) {
  const rgba = resolve(
    frame,
    { pass, perspective: true, shadows: true },
    light,
  );
  for (let y = 0; y < n; y++)
    raw.set(
      rgba.subarray(y * n * 4, (y + 1) * n * 4),
      stride * y + 1 + column * n * 4,
    );
}

function u32(x) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(x);
  return b;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk(
    "IHDR",
    Buffer.concat([
      u32(n * passes.length),
      u32(n),
      Buffer.from([8, 6, 0, 0, 0]),
    ]),
  ),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const out = input ? "dist/import.png" : "dist/passes.png";
await writeFile(out, png);
console.log(
  JSON.stringify({
    out,
    faces: scene.length,
    samples: frame.covered,
    tests: frame.tests,
  }),
);
