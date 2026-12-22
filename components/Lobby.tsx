"use client";

import { useEffect, useState } from "react";
import { type Diff, type Len, makeRoomCode, parseRoomCode } from "@/lib/ladder";

export default function Lobby({
  len,
  diff,
  onEnter,
}: {
  len: Len;
  diff: Diff;
  onEnter: (code: string, nick: string) => void;
}) {
  const [nick, setNick] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      setNick(localStorage.getItem("wl-nick") ?? "");
    } catch {}
  }, []);

  const name = () => {
    const n = nick.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 14) || `Player${Math.floor(Math.random() * 90 + 10)}`;
    setNick(n);
    try {
      localStorage.setItem("wl-nick", n);
    } catch {}
    return n;
  };

  return (
    <div className="mp">
      <h3>Play online with friends</h3>
      <div className="r">
        <input value={nick} maxLength={14} placeholder="Your nickname" autoComplete="off" onChange={(e) => setNick(e.target.value)} />
      </div>
      <div className="r">
        <button className="btn" onClick={() => onEnter(makeRoomCode(len, diff), name())}>
          Create room
        </button>
        <span style={{ color: "var(--mute)", fontSize: 13 }}>or</span>
        <input
          value={code}
          maxLength={9}
          placeholder="Room code"
          autoComplete="off"
          style={{ textTransform: "uppercase" }}
          onChange={(e) => {
            setCode(e.target.value);
            setErr("");
          }}
        />
        <button
          className="btn"
          onClick={() => {
            const c = parseRoomCode(code);
            if (!c) return setErr("That room code doesn't look right. It looks like 4M-K7QX.");
            onEnter(c.code, name());
          }}
        >
          Join
        </button>
      </div>
      <div className="note">
        Create uses the length and difficulty chosen below. Everyone in a room gets the same puzzle and races to finish it.
      </div>
      {err && <div className="mpmsg">{err}</div>}
    </div>
  );
}
