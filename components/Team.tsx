"use client";

import type { RoomStatus } from "@/hooks/useRoom";

export type Member = { id: string; nick: string; color: string; me: boolean };

/** The players sharing a ladder, in turn order. */
export default function Team({
  members,
  turn,
  authors,
  status,
}: {
  members: Member[];
  /** id of the player whose turn it is, or null between rounds */
  turn: string | null;
  authors: string[];
  status: RoomStatus;
}) {
  return (
    <section className="players" aria-label="Players">
      <table>
        <thead className="sr">
          <tr>
            <th>Player</th>
            <th>Turn</th>
            <th>Letters changed</th>
          </tr>
        </thead>
        <tbody>
          {members.map((p) => {
            const n = authors.filter((a) => a === p.id).length;
            return (
              <tr key={p.id} className={`${p.me ? "me" : ""}${p.id === turn ? " turn" : ""}`}>
                <td>
                  <span className="swatch" style={{ background: p.color }} aria-hidden="true" />
                  {p.nick}
                  {p.me && <span className="you"> (you)</span>}
                </td>
                <td>{p.id === turn ? (p.me ? "Your turn" : "Their turn") : ""}</td>
                <td>{n}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {status === "connecting" && <p className="note">Connecting to the room…</p>}
      {status === "error" && <p className="error">Lost the connection to the room. Trying to reconnect.</p>}
    </section>
  );
}
