import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { PluginBackendContext } from "learnharness-plugin-api";
import { activate } from "../src/backend.ts";
import { DEFAULTS, readSettings } from "../src/settings.ts";

function start(directory: string) {
  const handlers = new Map<string, (input?: unknown) => unknown>(), sent: unknown[] = [];
  const stop = activate({ dataDirectory: directory, events: { emit: (_topic: string, data: unknown) => { sent.push(data); } },
    handle(name: string, run: (input?: unknown) => unknown) { handlers.set(name, run); return () => { handlers.delete(name); }; } } as unknown as PluginBackendContext);
  return { sent, stop, handlers, call: (name: string, input?: unknown) => handlers.get(name)?.(input) };
}
const folder = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "snapshot-")), "data");

test("settings start at the defaults, are saved, and survive a restart", () => {
  const directory = folder(), first = start(directory);
  assert.deepEqual(first.call("get-settings"), DEFAULTS);
  assert.equal(fs.existsSync(directory), false);
  first.call("change-setting", { key: "shadow", value: false });
  const saved = first.call("change-setting", { key: "clock", value: "12" });
  assert.deepEqual(saved, { ...DEFAULTS, shadow: false, clock: "12", revision: 2 });
  assert.deepEqual(first.sent.at(-1), saved);
  first.stop(); assert.equal(first.handlers.size, 0);
  assert.deepEqual(start(directory).call("get-settings"), saved);
  assert.deepEqual(fs.readdirSync(directory), ["settings.json"]);
});
test("unknown settings and wrong values are refused and change nothing", () => {
  const plugin = start(folder());
  for (const change of [undefined, [], { key: "color", value: "red" }, { key: "revision", value: 9 }, { key: "toString", value: true }, { key: "logo", value: "no" }, { key: "date", value: "never" }, { key: "clock", value: 12 }]) {
    assert.throws(() => plugin.call("change-setting", change), /does not have that setting/);
  }
  assert.deepEqual(plugin.call("get-settings"), DEFAULTS);
});
test("a damaged or partly wrong file falls back to defaults", t => {
  t.mock.method(console, "error", () => {});
  const directory = folder(); fs.mkdirSync(directory); fs.writeFileSync(path.join(directory, "settings.json"), "{ half");
  assert.deepEqual(start(directory).call("get-settings"), DEFAULTS);
  assert.deepEqual(readSettings({ revision: 4, logo: false, date: "soon", extra: 1 }), { ...DEFAULTS, revision: 4, logo: false });
  assert.deepEqual(readSettings(null), DEFAULTS);
});
