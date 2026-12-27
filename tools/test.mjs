import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({
  entryPoints: ["tests/pipeline.test.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  outfile: "dist/tests.mjs",
  format: "esm",
});
const result = spawnSync(process.execPath, ["--test", "dist/tests.mjs"], {
  stdio: "inherit",
});
process.exitCode = result.status ?? 1;
