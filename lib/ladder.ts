import raw from "@/data/words.json";

export type Diff = "easy" | "medium" | "hard";
export type Len = 3 | 4 | 5;
export type Puzzle = [string, string, number];

const data = raw as unknown as {
  dict: Record<string, string[]>;
  puzzles: Record<string, Puzzle[]>;
};

export const DIFFS: Record<Diff, [number, number]> = {
  easy: [3, 4],
  medium: [5, 6],
  hard: [7, 9],
};

const dictCache = new Map<number, Set<string>>();
function dict(len: number): Set<string> {
  let s = dictCache.get(len);
  if (!s) {
    s = new Set(data.dict[String(len)]);
    dictCache.set(len, s);
  }
  return s;
}

export function isWord(len: number, w: string): boolean {
  return dict(len).has(w);
}

/** Shortest ladder from `from` to `to`, or null if none exists. */
export function shortestPath(from: string, to: string, len: number): string[] | null {
  const D = dict(len);
  const prev = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i];
    if (u === to) break;
    for (let p = 0; p < len; p++) {
      for (let c = 97; c < 123; c++) {
        const ch = String.fromCharCode(c);
        if (ch === u[p]) continue;
        const v = u.slice(0, p) + ch + u.slice(p + 1);
        if ((D.has(v) || v === to) && !prev.has(v)) {
          prev.set(v, u);
          queue.push(v);
        }
      }
    }
  }
  if (!prev.has(to)) return null;
  const out: string[] = [];
  for (let w: string | null = to; w !== null; w = prev.get(w) ?? null) out.push(w);
  return out.reverse();
}

export type Game = {
  len: Len;
  diff: Diff;
  start: string;
  target: string;
  par: number;
  ladder: string[];
  sel: number;
  hints: number;
  ghost: string | null;
  msg: string;
  msgKind: "" | "err";
  won: boolean;
  /** bumps on every rejected move so the UI can replay the shake animation */
  shake: number;
};

export function newGame(len: Len, diff: Diff): Game {
  const all = data.puzzles[String(len)];
  const [lo, hi] = DIFFS[diff];
  let pool = all.filter((p) => p[2] >= lo && p[2] <= hi);
  if (!pool.length) pool = all;
  const p = pool[Math.floor(Math.random() * pool.length)];
  const flip = Math.random() < 0.5;
  const start = flip ? p[1] : p[0];
  return {
    len,
    diff,
    start,
    target: flip ? p[0] : p[1],
    par: p[2],
    ladder: [start],
    sel: 0,
    hints: 0,
    ghost: null,
    msg: "",
    msgKind: "",
    won: false,
    shake: 0,
  };
}

export const current = (g: Game) => g.ladder[g.ladder.length - 1];

export function placeLetter(g: Game, ch: string): Game {
  if (g.won) return g;
  const w = current(g);
  if (w[g.sel] === ch) return g;
  const nw = w.slice(0, g.sel) + ch + w.slice(g.sel + 1);
  const reject = (msg: string): Game => ({ ...g, ghost: null, msg, msgKind: "err", shake: g.shake + 1 });
  if (g.ladder.includes(nw)) return reject(`You already used “${nw}”.`);
  if (!isWord(g.len, nw) && nw !== g.target) return reject(`“${nw}” isn't in my word list.`);
  return { ...g, ladder: [...g.ladder, nw], ghost: null, msg: "", msgKind: "", won: nw === g.target, shake: 0 };
}

export function undo(g: Game): Game {
  if (g.ladder.length < 2) return g;
  return { ...g, ladder: g.ladder.slice(0, -1), won: false, ghost: null, msg: "", msgKind: "", shake: 0 };
}

export function restart(g: Game): Game {
  return { ...g, ladder: [g.start], won: false, ghost: null, sel: 0, msg: "", msgKind: "", shake: 0 };
}

export function hint(g: Game): Game {
  if (g.won) return g;
  const p = shortestPath(current(g), g.target, g.len);
  const hints = g.hints + 1;
  if (!p) return { ...g, hints, ghost: null, msg: "No route from here. Undo a few steps.", msgKind: "err" };
  const n = p.length - 1;
  return { ...g, hints, ghost: p[1], msg: `Best from here: ${n} more step${n === 1 ? "" : "s"}.`, msgKind: "" };
}

export function setSel(g: Game, i: number): Game {
  return { ...g, sel: ((i % g.len) + g.len) % g.len };
}
