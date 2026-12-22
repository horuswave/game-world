"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

/** What each player shares. Step counts only, never the words, so nobody can copy a ladder. */
export type Presence = {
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
    let cancelled = false;
    let close = () => {};

    void leaving.then(() => {
      if (cancelled) return;
      const channel = client.channel(`word-ladder-${code}`, { config: { presence: { key } } });
      channel.on("presence", { event: "sync" }, () => {
        const all = channel.presenceState() as Record<string, Record<string, unknown>[]>;
        setPeers(
          Object.entries(all)
            .filter(([k, metas]) => k !== key && metas.length > 0)
            .map(([k, metas]) => clean(k, metas[metas.length - 1])),
        );
      });
      channel.subscribe((s) => {
        if (cancelled) return;
        if (s === "SUBSCRIBED") {
          setStatus("live");
          track.current = () => void channel.track(latest.current);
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
      track.current = null;
      close();
      setPeers([]);
      setStatus("connecting");
    };
  }, [code]);

  return { peers, status };
}
