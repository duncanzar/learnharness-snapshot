import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "learnharness-plugin-api";
import { DEFAULTS, readSettings, type Choice, type Settings } from "./settings.ts";

/** Shows the settings page and returns a reader for the current settings.
 * Snapshots use the defaults until the saved settings arrive. */
export function mountSettings(ctx: PluginFrontendContext): () => Settings {
  let settings: Settings = DEFAULTS;
  let page: PluginWidgetHandle<PluginSettingsSchema> | undefined;

  const save = (key: Choice) => async (value: boolean | string): Promise<void> => accept(await ctx.call("change-setting", { key, value }));
  const toggle = (key: "title" | "logo" | "shadow" | "sound", label: string, description: string) =>
    ({ key, type: "toggle" as const, label, description, value: settings[key], onChange: save(key) });
  const rows = (): PluginSettingsSchema["rows"] => [
    toggle("title", "Session title", "Show the session's title above the picture."),
    { key: "date", type: "dropdown", label: "Date", description: "Show when the picture was taken.", value: settings.date, onChange: save("date"),
      options: [{ value: "time", label: "Date and time" }, { value: "date", label: "Date only" }, { value: "off", label: "Off" }] },
    { key: "clock", type: "dropdown", label: "Clock", value: settings.clock, onChange: save("clock"), disabled: settings.date !== "time",
      options: [{ value: "24", label: "24-hour" }, { value: "12", label: "12-hour" }] },
    toggle("logo", "LearnHarness logo", "Show the logo below the picture."),
    toggle("shadow", "Shadow", "Add a soft shadow around the picture."),
    toggle("sound", "Sound", "Play a tick when a picture is taken."),
  ];

  function accept(value: unknown): void {
    if (ctx.signal.aborted) return;
    const next = readSettings(value);
    if (page && next.revision < settings.revision) return;
    settings = next;
    if (page) page.update({ rows: rows() }); else page = ctx.registerSettings({ rows: rows() });
  }
  const refresh = (): void => {
    ctx.call("get-settings").then(accept, error => { if (!ctx.signal.aborted) console.error("Snapshot could not load its settings.", error); });
  };
  ctx.cleanup(ctx.onNotification(event => { if (event.topic === "settings-changed") accept(event.data); }));
  ctx.cleanup(ctx.onResync(refresh));
  refresh();
  return () => settings;
}
