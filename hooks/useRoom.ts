"use client";

import { useEffect, useRef, useState } from "react";
import { cleanShared, type Shared } from "@/lib/coop";
import { supabase } from "@/lib/supabase";

/** What each player shares. In a race that is step counts only, never words, so nobody can copy a ladder. */
export type Presence = {
  id: string;
  joined: number;
  /** the letter this player has selected */
  sel: number;
  /** the shared ladder, when taking turns */
  shared: Shared | null;
  nick: string;
  round: number;
  state: "waiting" | "playing" | "won" | "lost";
  steps: number;
  hints: number;
  ms: number;
  total: number;
};
export type Peer = Presence & { key: string };
export type RoomStatus = "connecting" | "live" | "error";

const MAX_ROUND = 9999;
const count = (v: unknown, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;

// Presence comes from other browsers, so nothing in it is trusted.
function clean(key: string, m: Record<string, unknown>): Peer {
  const state = m.state;
  return {
    key,
    id: typeof m.id === "string" ? m.id.slice(0, 64) : key,
    joined: count(m.joined, Number.MAX_SAFE_INTEGER),
    sel: count(m.sel, 9),
    shared: cleanShared(m.shared),
    nick: (typeof m.nick === "string" && m.nick.trim().slice(0, 16)) || "Player",
    round: count(m.round, MAX_ROUND),
    state: state === "playing" || state === "won" || state === "lost" ? state : "waiting",
    steps: count(m.steps, 999),
    hints: count(m.hints, 999),
    ms: count(m.ms, 864e5),
    total: count(m.total, 99999),
  };
}

// Leaving is asynchronous. Joining waits for it, so rejoining the same room gets a fresh channel.
let leaving: Promise<unknown> = Promise.resolve();

/** Joins a room and returns the other players in it. */
export function useRoom(code: string | null, me: Presence) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const track = useRef<(() => void) | null>(null);
  const latest = useRef(me);
  const signature = JSON.stringify(me);

  useEffect(() => {
    latest.current = JSON.parse(signature) as Presence;
    track.current?.();
  }, [signature]);

  useEffect(() => {
    const client = supabase;
    if (!code || !client) return;
    const key = crypto.randomUUID();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sent = 0;
    let cancelled = false;
    let close = () => {};

    void leaving.then(() => {
      if (cancelled) return;
      const channel = client.channel(`word-ladder-${code}`, { config: { presence: { key } } });
      channel.on("presence", { event: "sync" }, () => {
        const all = channel.presenceState() as Record<string, Record<string, unknown>[]>;
        // One entry per player: after a refresh, the old connection can linger for a moment.
        const byId = new Map<string, Peer>();
        for (const [k, metas] of Object.entries(all)) {
          if (k === key || metas.length === 0) continue;
          const p = clean(k, metas[metas.length - 1]);
          if (p.id !== latest.current.id) byId.set(p.id, p);
        }
        setPeers([...byId.values()]);
      });
      channel.subscribe((s) => {
        if (cancelled) return;
        if (s === "SUBSCRIBED") {
          setStatus("live");
          // Send at once, then at most every 120 ms, always ending with the latest state.
          track.current = () => {
            clearTimeout(timer);
            timer = setTimeout(
              () => {
                sent = Date.now();
                void channel.track(latest.current);
              },
              Math.max(0, sent + 120 - Date.now()),
            );
          };
          track.current();
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          track.current = null;
          setStatus("error");
        }
      });
      close = () => {
        leaving = client.removeChannel(channel).catch(() => {});
      };
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      track.current = null;
      close();
      setPeers([]);
      setStatus("connecting");
    };
  }, [code]);

  return { peers, status };
}
