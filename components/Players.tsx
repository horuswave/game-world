"use client";

import { clock, plural } from "@/lib/format";
import type { Peer, RoomStatus } from "@/hooks/useRoom";

export type Row = Peer & { me?: boolean };

function progress(p: Row, round: number): string {
  if (p.round !== round || p.state === "waiting") return round === 0 ? "Ready" : "Joining";
  if (p.state === "won") return `${plural(p.steps, "step")}, ${clock(p.ms)}`;
  if (p.state === "lost") return "Didn't finish";
  return p.steps === 0 ? "Starting" : `Step ${p.steps}`;
}

export default function Players({ rows, round, status }: { rows: Row[]; round: number; status: RoomStatus }) {
  const sorted = [...rows].sort((a, b) => b.total - a.total || a.nick.localeCompare(b.nick));
  return (
    <section className="players" aria-label="Players">
      <table>
        <thead className="sr">
          <tr>
            <th>Player</th>
            <th>Progress</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.key} className={p.me ? "me" : undefined}>
              <td>
                {p.nick}
                {p.me && <span className="you"> (you)</span>}
              </td>
              <td className={p.state === "won" && p.round === round ? "solved" : undefined}>{progress(p, round)}</td>
              <td>{p.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {status === "connecting" && <p className="note">Connecting to the room…</p>}
      {status === "error" && <p className="error">Lost the connection to the room. Trying to reconnect.</p>}
    </section>
  );
}
