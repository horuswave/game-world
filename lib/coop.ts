import type { Game, Status } from "@/lib/ladder";
import { matchOf, roundGame, scoreRound } from "@/lib/room";

/* Taking turns on one ladder.

   There is no server state. Every player holds a full copy of the shared ladder and publishes it with
   their presence. Each change raises `v`, and everyone adopts the highest version they see, so late
   joiners catch up from anyone in the room. If two changes ever collide, `by` breaks the tie the same
   way for everyone. */

export type Coop = {
  v: number;
  /** id of the player who made the latest change */
  by: string;
  /** id of the player whose turn it is */
  turn: string;
  /** who placed each word on the ladder; the start word has "" */
  authors: string[];
  /** the team's points in this match */
  total: number;
};

export type Shared = Coop & {
  round: number;
  ladder: string[];
  hints: number;
  ghost: string | null;
  status: Status;
  startedAt: number;
  ms: number;
};

export type Player = { id: string; joined: number };

/** Turn order: whoever joined first goes first. Same answer on every screen. */
export const inOrder = <T extends Player>(players: T[]): T[] =>
  [...players].sort((a, b) => a.joined - b.joined || (a.id < b.id ? -1 : 1));

export function nextAfter(players: Player[], id: string): string {
  const order = inOrder(players);
  return order[(order.findIndex((p) => p.id === id) + 1) % order.length].id;
}

/** Whose turn it is now. If that player has left, it passes to someone who didn't just play. */
export function turnHolder(c: Coop, players: Player[]): string {
  if (players.some((p) => p.id === c.turn)) return c.turn;
  const last = c.authors[c.authors.length - 1];
  const order = inOrder(players);
  return (order.find((p) => p.id !== last) ?? order[0]).id;
}

export function dealRound(code: string, round: number, me: string, players: Player[], previous: Game | null): Game {
  const g = roundGame(code, round);
  const old = previous?.coop;
  const sameMatch = old && round > 1 && matchOf(round, g.options) === matchOf(round - 1, g.options);
  const last = old?.authors[old.authors.length - 1];
  return {
    ...g,
    coop: {
      v: (old?.v ?? 0) + 1,
      by: me,
      turn: last ? nextAfter(players, last) : me,
      authors: [""],
      total: sameMatch ? old.total : 0,
    },
  };
}

export type Move = "turn" | "undo" | "anyone";

/** Undo is for the player whose turn it is, or whoever placed the last word. */
export const canUndo = (g: Game, me: string, players: Player[]) =>
  g.ladder.length > 1 && (!g.coop || turnHolder(g.coop, players) === me || g.coop.authors[g.coop.authors.length - 1] === me);

/** Runs a normal game move on the shared ladder, if I'm allowed to make it now. */
export function play(g: Game, fn: (g: Game) => Game, kind: Move, me: string, players: Player[]): Game {
  const c = g.coop;
  if (!c || g.status !== "playing") return g;
  if (kind === "turn" && turnHolder(c, players) !== me) return g;
  if (kind === "undo" && !canUndo(g, me, players)) return g;
  const n = fn(g);
  if (n.ladder === g.ladder && n.hints === g.hints && n.status === g.status) return n; // selection or an error: only on my screen
  let { turn, authors } = c;
  if (n.ladder.length > g.ladder.length) {
    authors = [...authors, me];
    turn = nextAfter(players, me);
  } else if (n.ladder.length < g.ladder.length) {
    // Undoing gives the turn back to whoever placed the word that was removed.
    turn = authors[n.ladder.length];
    authors = authors.slice(0, n.ladder.length);
  }
  const total = c.total + (n.status === "won" ? scoreRound(n, false) : 0);
  return { ...n, coop: { v: c.v + 1, by: me, turn, authors, total } };
}

export function giveTurn(g: Game, to: string, me: string): Game {
  return g.coop && g.status === "playing" ? { ...g, error: "", coop: { ...g.coop, v: g.coop.v + 1, by: me, turn: to } } : g;
}

export function share(g: Game, round: number): Shared | null {
  if (!g.coop) return null;
  const { ladder, hints, ghost, status, startedAt, ms } = g;
  return { ...g.coop, round, ladder, hints, ghost, status, startedAt, ms };
}

export const isNewer = (a: Coop, b: Coop | undefined) => !b || a.v > b.v || (a.v === b.v && a.by > b.by);

/** Builds my copy of the game from another player's. `live`: I was here when this round began. */
export function adopt(code: string, s: Shared, mine: Game | null, live: boolean): Game | null {
  const base = roundGame(code, s.round);
  const word = new RegExp(`^[a-z]{${base.options.len}}$`);
  if (s.ladder[0] !== base.start || s.ladder.length !== s.authors.length || !s.ladder.every((w) => word.test(w))) return null;
  const same = mine && mine.id === base.id ? mine : null;
  // Device clocks can disagree, so a round I saw begin is timed on my own clock.
  const startedAt = same ? same.startedAt : live ? Date.now() : Math.min(Date.now(), s.startedAt);
  return {
    ...base,
    ladder: s.ladder,
    hints: s.hints,
    ghost: s.ghost !== null && word.test(s.ghost) ? s.ghost : null,
    status: s.status,
    ms: s.ms,
    startedAt,
    sel: same ? same.sel : 0,
    coop: { v: s.v, by: s.by, turn: s.turn, authors: s.authors, total: s.total },
  };
}

/** Checks a shared ladder received from another browser. */
export function cleanShared(x: unknown): Shared | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  const int = (v: unknown, min = 0): v is number => Number.isSafeInteger(v) && (v as number) >= min;
  const list = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length < 200 && v.every((i) => typeof i === "string");
  if (!int(s.v, 1) || !int(s.round, 1) || !int(s.hints) || !int(s.total) || !int(s.startedAt) || !int(s.ms)) return null;
  if (typeof s.by !== "string" || typeof s.turn !== "string" || !list(s.ladder) || !list(s.authors)) return null;
  if (s.status !== "playing" && s.status !== "won" && s.status !== "lost") return null;
  const { v, by, turn, authors, total, round, ladder, hints, status, startedAt, ms } = s as unknown as Shared;
  return { v, by, turn, authors, total, round, ladder, hints, status, startedAt, ms, ghost: typeof s.ghost === "string" ? s.ghost : null };
}
