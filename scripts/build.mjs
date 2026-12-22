import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "dist");
const existing = fs.lstatSync(output, { throwIfNoEntry: false });
if (existing?.isSymbolicLink()) throw new Error("Refusing to build into a symlinked dist directory.");
if (fs.lstatSync(path.join(output, "data"), { throwIfNoEntry: false })) throw new Error("Refusing to build over dist/data.");
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output);
await build({ absWorkingDir: root, bundle: true, target: "es2022", minify: true, entryPoints: ["src/main.ts"],
  outfile: path.join(output, "main.js"), format: "esm", platform: "browser" });
await build({ absWorkingDir: root, bundle: true, target: "es2022", minify: true, entryPoints: ["src/backend.ts"],
  outfile: path.join(output, "backend.cjs"), format: "cjs", platform: "node" });
for (const [from, to] of [["manifest.json"], ["src/styles.css", "styles.css"], ["LICENSE"], ["README.md"]]) fs.copyFileSync(path.join(root, from), path.join(output, to ?? from));
console.log(`Built ${output}`);
