"use client";

import { useState } from "react";
import type { Peer, RoomStatus } from "@/hooks/useRoom";

export default function RoomPanel({
  code,
  round,
  info,
  peers,
  status,
  newerRound,
  onJoinRound,
  onLeave,
}: {
  code: string;
  round: number;
  info: string;
  peers: Peer[];
  status: RoomStatus;
  newerRound: number;
  onJoinRound: (r: number) => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(code.toUpperCase()).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      },
      () => {},
    );
  };

  let first: Peer | null = null;
  for (const p of peers)
    if (p.round === round && p.done && p.doneAt !== null && (!first || p.doneAt < (first.doneAt ?? Infinity))) first = p;
  const rows = [...peers].sort((a, b) => b.total - a.total || a.nick.localeCompare(b.nick));

  return (
    <div className="mp">
      <div className="r" style={{ marginTop: 0 }}>
        <span>Room</span>
        <span className="chip">{code.toUpperCase()}</span>
        <button className="btn" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
        <span className="spacer" />
        <button className="btn" onClick={onLeave}>
          Leave
        </button>
      </div>
      {status === "error" && <div className="mpmsg">Couldn&apos;t connect to the room. Check your connection and try again.</div>}
      {status === "connecting" && <div className="note">Connecting…</div>}
      {newerRound > round && (
        <div className="banner">
          <span>Round {newerRound} has started.</span>
          <button className="btn" onClick={() => onJoinRound(newerRound)}>
            Join
          </button>
        </div>
      )}
      <table className="score">
        <tbody>
          {rows.map((p) => (
            <tr key={p.key} className={p.isMe ? "me" : undefined}>
              <td>
                {p === first ? "👑 " : ""}
                {p.nick}
                {p.isMe ? " (you)" : ""}
              </td>
              <td className="st">
                {p.round === round ? (p.done ? `✓ ${p.steps} steps` : `${p.steps} steps…`) : `round ${p.round}`}
              </td>
              <td>{p.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="note">{info}</div>
    </div>
  );
}
