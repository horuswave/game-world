export type Len = 3 | 4 | 5;
export type Diff = "easy" | "medium" | "hard";
/** together: one shared ladder, players take turns. race: a ladder each. */
export type Mode = "together" | "race";

/** Everything that changes how a puzzle plays. null means no limit. */
export type Options = {
  len: Len;
  diff: Diff;
  hints: number | null;
  /** seconds per puzzle */
  time: number | null;
  /** rounds per match, multiplayer only */
  rounds: number | null;
  /** multiplayer only */
  mode: Mode;
};

export const LENS: Len[] = [3, 4, 5];
export const DIFFS: Diff[] = ["easy", "medium", "hard"];
export const HINTS: (number | null)[] = [0, 1, 3, null];
export const TIMES: (number | null)[] = [null, 60, 120, 300];
export const ROUNDS: (number | null)[] = [3, 5, 10, null];

export const MODES: Mode[] = ["together", "race"];

export const DEFAULTS: Options = { len: 4, diff: "medium", hints: 3, time: null, rounds: 5, mode: "together" };

/** Accepts anything (saved data, for example) and returns valid options. */
export function cleanOptions(x: unknown): Options {
  const o = (x && typeof x === "object" ? x : {}) as Partial<Options>;
  const pick = <T,>(list: T[], v: unknown, d: T) => (list.includes(v as T) ? (v as T) : d);
  return {
    len: pick(LENS, o.len, DEFAULTS.len),
    diff: pick(DIFFS, o.diff, DEFAULTS.diff),
    hints: pick(HINTS, o.hints, DEFAULTS.hints),
    time: pick(TIMES, o.time, DEFAULTS.time),
    rounds: pick(ROUNDS, o.rounds, DEFAULTS.rounds),
    mode: pick(MODES, o.mode, DEFAULTS.mode),
  };
}

export const label = {
  len: (v: Len) => `${v} letters`,
  diff: (v: Diff) => v[0].toUpperCase() + v.slice(1),
  hints: (v: number | null) => (v === null ? "Unlimited" : v === 0 ? "None" : String(v)),
  time: (v: number | null) => (v === null ? "Off" : `${v / 60} min`),
  rounds: (v: number | null) => (v === null ? "Endless" : String(v)),
  mode: (v: Mode) => (v === "together" ? "Take turns" : "Race"),
};

/** One-line description, e.g. "4 letters, medium, 3 hints, 2 min limit". */
export function describe(o: Options): string {
  const hints = o.hints === null ? "unlimited hints" : o.hints === 0 ? "no hints" : `${o.hints} hint${o.hints === 1 ? "" : "s"}`;
  return [label.len(o.len), o.diff, hints, o.time === null ? "no time limit" : `${o.time / 60} min limit`].join(", ");
}
