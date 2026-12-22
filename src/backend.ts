import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PluginBackendContext } from "learnharness-plugin-api";
import { applyChange, readSettings, type Settings } from "./settings.ts";

/** Keeps the settings on the server, so every device takes the same kind of picture. */
export function activate(ctx: PluginBackendContext): () => void {
  const file = path.join(ctx.dataDirectory, "settings.json");
  let settings = load(file);
  const disposers = [
    ctx.handle("get-settings", () => settings),
    ctx.handle("change-setting", change => {
      const next = applyChange(settings, change);
      save(file, next);
      settings = next;
      ctx.events.emit("settings-changed", settings);
      return settings;
    }),
  ];
  return () => { for (const dispose of disposers.splice(0)) dispose(); };
}

function load(file: string): Settings {
  try { return readSettings(JSON.parse(fs.readFileSync(file, "utf8"))); }
  catch (error) {
    // An unreadable file should not stop snapshots from working.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("Snapshot could not read its settings and is using the defaults.", error);
    return readSettings(undefined);
  }
}

/** Replaces the file in one step, so a crash cannot leave half of it. */
function save(file: string, settings: Settings): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try { fs.writeFileSync(temporary, `${JSON.stringify(settings)}\n`, { flag: "wx", mode: 0o600 }); fs.renameSync(temporary, file); }
  finally { fs.rmSync(temporary, { force: true }); }
}
