import { cleanOptions, type Options } from "@/lib/options";
import type { Game } from "@/lib/ladder";
import type { Scores } from "@/lib/room";

export type Prefs = { theme: "system" | "light" | "dark"; keyboard: boolean };
export type Room = {
  code: string;
  nick: string;
  /** this player's id and join time in the room, which decide the turn order */
  id: string;
  joined: number;
  round: number;
  scores: Scores;
};

// Storage can be missing or full; the game works without it.
function read(store: "localStorage" | "sessionStorage", key: string): unknown {
  try {
    return JSON.parse(window[store].getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(store: "localStorage" | "sessionStorage", key: string, value: unknown) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, JSON.stringify(value));
  } catch {}
}

export const loadOptions = (): Options => cleanOptions(read("localStorage", "wl-options"));
export const saveOptions = (o: Options) => write("localStorage", "wl-options", o);

export function loadPrefs(): Prefs {
  const p = (read("localStorage", "wl-prefs") ?? {}) as Partial<Prefs>;
  return { theme: p.theme === "light" || p.theme === "dark" ? p.theme : "system", keyboard: p.keyboard !== false };
}
export const savePrefs = (p: Prefs) => write("localStorage", "wl-prefs", p);

export function loadNick(): string {
  const n = read("localStorage", "wl-name");
  return typeof n === "string" ? n.slice(0, 16) : "";
}
export const saveNick = (n: string) => write("localStorage", "wl-name", n);

/** The room in this tab, so a refresh puts you back where you were. */
export type Session = { room: Room; game: Game | null };
export function loadSession(): Session | null {
  const s = read("sessionStorage", "wl-room") as Session | null;
  if (!s?.room) return null;
  // A duplicated tab copies this data. Only a refresh is the same player; anything else is a new one.
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "reload" && s.room.id ? s : { ...s, room: { ...s.room, id: crypto.randomUUID(), joined: Date.now() } };
}
export const saveSession = (s: Session | null) => write("sessionStorage", "wl-room", s);
