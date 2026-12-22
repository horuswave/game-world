"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

/** What each player shares. Step counts only, never the words, so nobody can copy a ladder. */
export type Presence = {
  nick: string;
  round: number;
  steps: number;
  par: number;
  done: boolean;
  doneAt: number | null;
  total: number;
  hints: number;
};

export type Peer = Presence & { key: string; isMe: boolean };

export type RoomStatus = "idle" | "connecting" | "live" | "error";

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

// Presence comes from other browsers, so coerce everything.
function clean(key: string, m: Record<string, unknown>, isMe: boolean): Peer {
  return {
    key,
    isMe,
    nick: typeof m.nick === "string" ? m.nick.slice(0, 14) : "Player",
    round: num(m.round, 1),
    steps: num(m.steps),
    par: num(m.par),
    done: m.done === true,
    doneAt: typeof m.doneAt === "number" && Number.isFinite(m.doneAt) ? m.doneAt : null,
    total: num(m.total),
    hints: num(m.hints),
  };
}

export function useRoom(code: string | null, me: Presence) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [status, setStatus] = useState<RoomStatus>("idle");
  const [myKey] = useState(() => Math.random().toString(36).slice(2) + Date.now().toString(36));
  const channel = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const meRef = useRef(me);
  meRef.current = me;

  useEffect(() => {
    if (!code || !supabase) return;
    setStatus("connecting");
    const ch = supabase.channel(`wl-${code}`, { config: { presence: { key: myKey } } });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, Record<string, unknown>[]>;
      setPeers(
        Object.entries(state)
          .filter(([, metas]) => metas.length > 0)
          .map(([k, metas]) => clean(k, metas[metas.length - 1], k === myKey)),
      );
    });
    ch.subscribe(async (s) => {
      if (s === "SUBSCRIBED") {
        setStatus("live");
        await ch.track(meRef.current);
      } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
        setStatus("error");
      }
    });
    channel.current = ch;
    return () => {
      channel.current = null;
      setPeers([]);
      setStatus("idle");
      supabase?.removeChannel(ch);
    };
  }, [code, myKey]);

  const sig = JSON.stringify(me);
  useEffect(() => {
    if (status === "live") void channel.current?.track(meRef.current);
  }, [sig, status]);

  return { peers, status };
}
