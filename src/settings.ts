export interface Settings {
  /** Grows with every saved change, so that a late answer never undoes a newer one. */
  revision: number;
  title: boolean;
  date: "time" | "date" | "off";
  clock: "24" | "12";
  logo: boolean;
  shadow: boolean;
  sound: boolean;
}
export type Choice = Exclude<keyof Settings, "revision">;

export const DEFAULTS: Readonly<Settings> = Object.freeze({ revision: 0, title: true, date: "time", clock: "24", logo: true, shadow: true, sound: true });

const onOff = (value: unknown): boolean => typeof value === "boolean";
const VALID: Record<Choice, (value: unknown) => boolean> = {
  title: onOff, logo: onOff, shadow: onOff, sound: onOff,
  date: value => value === "time" || value === "date" || value === "off",
  clock: value => value === "24" || value === "12",
};
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Keeps every setting it understands and uses the default for the rest. */
export function readSettings(value: unknown): Settings {
  const saved = isRecord(value) ? value : {};
  const known = Object.entries(VALID).filter(([key, valid]) => valid(saved[key])).map(([key]) => [key, saved[key]]);
  const revision = Number.isSafeInteger(saved.revision) && (saved.revision as number) > 0 ? saved.revision : 0;
  return { ...DEFAULTS, ...Object.fromEntries(known), revision } as Settings;
}

export function applyChange(settings: Settings, change: unknown): Settings {
  if (!isRecord(change) || typeof change.key !== "string" || !Object.hasOwn(VALID, change.key) || !VALID[change.key as Choice](change.value)) {
    throw new Error("Snapshot does not have that setting.");
  }
  return { ...settings, [change.key]: change.value, revision: settings.revision + 1 };
}
