import raw from "@/data/words.json";
import type { Coop } from "@/lib/coop";
import type { Diff, Len, Options } from "@/lib/options";

/* Words are stored as one run of letters per length ("actaddage…").
   `words`: everything the game accepts. `common`: everyday words, used for puzzles, par and hints.
   Puzzles are "startword" + "targetword" + par, e.g. "corethin4". */
type Bank = { words: string; common: string; puzzles: Record<Diff, string[]> };
const data = raw as unknown as Record<string, Bank>;

const cache = new Map<string, Set<string>>();
function wordSet(len: Len, kind: "words" | "common"): Set<string> {
  const id = kind + len;
  let set = cache.get(id);
  if (!set) {
    set = new Set<string>();
    const run = data[len][kind];
    for (let i = 0; i < run.length; i += len) set.add(run.slice(i, i + len));
    cache.set(id, set);
  }
  return set;
}

export type Status = "playing" | "won" | "lost";

export type Game = {
  /** which room round this puzzle belongs to, unset when playing alone */
  id?: string;
  /** set when players share this ladder and take turns */
  coop?: Coop;
  options: Options;
  start: string;
  target: string;
  par: number;
  ladder: string[];
  /** index of the selected letter */
  sel: number;
  hints: number;
  /** the word the last hint suggested */
  ghost: string | null;
  error: string;
  /** bumps on every rejected word so the shake replays */
  shake: number;
  status: Status;
  startedAt: number;
  /** time taken in ms, set when the game ends */
  ms: number;
};

/** Shortest ladder within `allowed`, never stepping on `avoid`. */
function search(from: string, to: string, allowed: Set<string>, avoid: Set<string>): string[] | null {
  const prev = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  for (let i = 0; i < queue.length && !prev.has(to); i++) {
    const u = queue[i];
    for (let p = 0; p < u.length; p++) {
      for (let c = 97; c < 123; c++) {
        const v = u.slice(0, p) + String.fromCharCode(c) + u.slice(p + 1);
        if (prev.has(v) || avoid.has(v) || (v !== to && !allowed.has(v))) continue;
        prev.set(v, u);
        queue.push(v);
      }
    }
  }
  if (!prev.has(to)) return null;
  const out: string[] = [];
  for (let w: string | null = to; w !== null; w = prev.get(w) ?? null) out.push(w);
  return out.reverse();
}

/** Best route from the current word: everyday words if possible, otherwise any accepted word. */
export function bestRoute(g: Game): string[] | null {
  const from = current(g);
  const used = new Set(g.ladder);
  const len = g.options.len;
  return search(from, g.target, wordSet(len, "common"), used) ?? search(from, g.target, wordSet(len, "words"), used);
}

/** A full answer from the start word, shown when a round is lost. */
export function answer(g: Game): string[] {
  return search(g.start, g.target, wordSet(g.options.len, "common"), new Set()) ?? [g.start, g.target];
}

export function newGame(options: Options, random: () => number = Math.random): Game {
  const pool = data[options.len].puzzles[options.diff];
  const p = pool[Math.floor(random() * pool.length)];
  const a = p.slice(0, options.len);
  const b = p.slice(options.len, options.len * 2);
  const flip = random() < 0.5;
  const start = flip ? b : a;
  return {
    options,
    start,
    target: flip ? a : b,
    par: Number(p.slice(options.len * 2)),
    ladder: [start],
    sel: 0,
    hints: 0,
    ghost: null,
    error: "",
    shake: 0,
    status: "playing",
    startedAt: Date.now(),
    ms: 0,
  };
}

export const current = (g: Game) => g.ladder[g.ladder.length - 1];
export const steps = (g: Game) => g.ladder.length - 1;
export const hintsLeft = (g: Game) => (g.options.hints === null ? Infinity : g.options.hints - g.hints);
export const timeLeft = (g: Game, now: number) =>
  g.options.time === null ? null : Math.max(0, g.options.time * 1000 - (now - g.startedAt));

const calm = { ghost: null, error: "", shake: 0 };

export function placeLetter(g: Game, ch: string): Game {
  if (g.status !== "playing") return g;
  const w = current(g);
  if (w[g.sel] === ch) return g;
  const next = w.slice(0, g.sel) + ch + w.slice(g.sel + 1);
  const reject = (error: string): Game => ({ ...g, error, shake: g.shake + 1 });
  if (g.ladder.includes(next)) return reject(`You already used ${next.toUpperCase()}.`);
  if (next !== g.target && !wordSet(g.options.len, "words").has(next))
    return reject(`${next.toUpperCase()} isn't in the word list.`);
  const won = next === g.target;
  return {
    ...g,
    ...calm,
    ladder: [...g.ladder, next],
    status: won ? "won" : "playing",
    ms: won ? Date.now() - g.startedAt : 0,
  };
}

export function undo(g: Game): Game {
  if (g.status !== "playing" || g.ladder.length < 2) return g;
  return { ...g, ...calm, ladder: g.ladder.slice(0, -1) };
}

/** Back to the start word. Hints used and the clock carry on. */
export function restart(g: Game): Game {
  return g.status === "playing" ? { ...g, ...calm, ladder: [g.start], sel: 0 } : g;
}

export function hint(g: Game): Game {
  if (g.status !== "playing" || g.ghost || hintsLeft(g) <= 0) return g;
  const route = bestRoute(g);
  if (!route) return { ...g, error: "No way up from here. Undo a step and try another word." };
  const from = current(g);
  const sel = [...route[1]].findIndex((c, i) => c !== from[i]);
  return { ...g, ...calm, hints: g.hints + 1, ghost: route[1], sel };
}

export function lose(g: Game): Game {
  return g.status === "playing" ? { ...g, ...calm, status: "lost", ms: Date.now() - g.startedAt } : g;
}

export const select = (g: Game, i: number): Game => ({ ...g, sel: (i + g.options.len) % g.options.len });
