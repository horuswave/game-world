import { newGame, type Game } from "@/lib/ladder";
import { DIFFS, HINTS, LENS, MODES, ROUNDS, TIMES, type Options } from "@/lib/options";

/* A room code is one six-character number: the room's settings plus a random part.
   So a code alone is enough for every player to build the same puzzles, with no server state. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no i, l, o, 0 or 1
const LISTS = [LENS, DIFFS, HINTS, TIMES, ROUNDS, MODES] as const;
const KEYS = ["len", "diff", "hints", "time", "rounds", "mode"] as const;
const SETTINGS = LISTS.reduce((m, l) => m * l.length, 1);
const CODES = ALPHABET.length ** 6;

export function makeRoomCode(o: Options): string {
  let n = Math.floor(Math.random() * Math.floor(CODES / SETTINGS));
  KEYS.forEach((k, i) => (n = n * LISTS[i].length + (LISTS[i] as readonly unknown[]).indexOf(o[k])));
  let code = "";
  for (let i = 0; i < 6; i++) {
    code = ALPHABET[n % ALPHABET.length] + code;
    n = Math.floor(n / ALPHABET.length);
  }
  return code;
}

export function parseRoomCode(input: string): { code: string; options: Options } | null {
  const code = input.toLowerCase().replace(/[\s-]/g, "");
  if (code.length !== 6 || [...code].some((c) => !ALPHABET.includes(c))) return null;
  let n = [...code].reduce((m, c) => m * ALPHABET.length + ALPHABET.indexOf(c), 0);
  const o: Record<string, unknown> = {};
  for (let i = KEYS.length - 1; i >= 0; i--) {
    o[KEYS[i]] = LISTS[i][n % LISTS[i].length];
    n = Math.floor(n / LISTS[i].length);
  }
  return { code, options: o as Options };
}

export const showCode = (code: string) => `${code.slice(0, 3)}-${code.slice(3)}`.toUpperCase();

function seeded(str: string): () => number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = (h ^ (h >>> 16)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const roundId = (code: string, round: number) => `${code}#${round}`;

export function roundGame(code: string, round: number): Game {
  const room = parseRoomCode(code);
  if (!room) throw new Error("Invalid room code");
  const id = roundId(room.code, round);
  return { ...newGame(room.options, seeded(id)), id };
}

/* Rounds count up for as long as the room lives; matches are slices of that count.
   With 5 rounds per match, round 6 is round 1 of the second match. Round 0 is the waiting room. */
export const matchOf = (round: number, o: Options) => (o.rounds === null ? 0 : Math.floor((round - 1) / o.rounds));
export const roundInMatch = (round: number, o: Options) => (o.rounds === null ? round : ((round - 1) % o.rounds) + 1);

export type Scores = Record<number, { points: number; first: boolean }>;

export function matchTotal(scores: Scores, round: number, o: Options): number {
  let sum = 0;
  for (const [r, s] of Object.entries(scores)) if (matchOf(Number(r), o) === matchOf(round, o)) sum += s.points;
  return sum;
}

export function scoreRound(g: Game, first: boolean): number {
  if (g.status !== "won") return 0;
  const over = Math.max(0, g.ladder.length - 1 - g.par);
  return Math.max(1, 10 - over - 2 * g.hints) + (first ? 3 : 0);
}
