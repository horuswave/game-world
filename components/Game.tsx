"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Diff,
  type Game as GameState,
  type Len,
  current,
  hint,
  newGame,
  placeLetter,
  restart,
  roundGame,
  setSel,
  undo,
} from "@/lib/ladder";
import { useRoom, type Peer } from "@/hooks/useRoom";
import { multiplayerEnabled } from "@/lib/supabase";
import Lobby from "@/components/Lobby";
import RoomPanel from "@/components/RoomPanel";

type RoomInfo = { code: string; nick: string; round: number; total: number; scored: Record<number, { pts: number; first: boolean }> };

const LENS: Len[] = [3, 4, 5];
const DIFF_LIST: Diff[] = ["easy", "medium", "hard"];
const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

function Row({
  word,
  kind,
  prev,
  sel,
  label,
  shake,
  onPick,
}: {
  word: string;
  kind: string;
  prev?: string;
  sel?: number;
  label?: string;
  shake?: boolean;
  onPick?: (i: number) => void;
}) {
  return (
    <div className={`row ${kind}${shake ? " shake" : ""}`}>
      <div className="lab">{label}</div>
      {[...word].map((ch, i) => (
        <div
          key={i}
          className={`t${prev && prev[i] !== ch ? " chg" : ""}${sel === i ? " sel" : ""}`}
          onClick={onPick ? () => onPick(i) : undefined}
        >
          {ch}
        </div>
      ))}
    </div>
  );
}

export default function Game() {
  // The puzzle is random, so it is created after mount to keep server and client markup identical.
  const [g, setG] = useState<GameState | null>(null);
  const [settings, setSettings] = useState<{ len: Len; diff: Diff }>({ len: 4, diff: "medium" });

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [doneAt, setDoneAt] = useState<number | null>(null);

  useEffect(() => {
    setG(newGame(4, "medium"));
  }, []);

  const steps = g ? g.ladder.length - 1 : 0;
  const { peers, status } = useRoom(room?.code ?? null, {
    nick: room?.nick ?? "",
    round: room?.round ?? 1,
    steps,
    par: g?.par ?? 0,
    done: g?.won ?? false,
    doneAt,
    total: room?.total ?? 0,
    hints: g?.hints ?? 0,
  });
  const peersRef = useRef<Peer[]>([]);
  peersRef.current = peers;

  // Score a round once, the first time this player finishes it.
  const won = g?.won ?? false;
  useEffect(() => {
    if (!won || !room || !g || room.scored[room.round]) return;
    const used = g.ladder.length - 1;
    const first = !peersRef.current.some((p) => !p.isMe && p.round === room.round && p.done);
    const pts = Math.max(1, 10 - Math.max(0, used - g.par) - 2 * g.hints) + (first ? 3 : 0);
    setDoneAt(Date.now());
    setRoom((r) => (r ? { ...r, total: r.total + pts, scored: { ...r.scored, [r.round]: { pts, first } } } : r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won]);

  const enterRoom = (code: string, nick: string) => {
    setRoom({ code, nick, round: 1, total: 0, scored: {} });
    setDoneAt(null);
    setG(roundGame(code, 1));
  };
  const startRound = (r: number) => {
    if (!room) return;
    setRoom({ ...room, round: r });
    setDoneAt(null);
    setG(roundGame(room.code, r));
  };
  const newerRound = peers.reduce((m, p) => Math.max(m, p.round), 0);
  const nextRound = () => room && startRound(newerRound > room.round ? newerRound : room.round + 1);
  const leaveRoom = () => {
    setRoom(null);
    setDoneAt(null);
    setG(newGame(settings.len, settings.diff));
  };

  const place = useCallback((ch: string) => setG((s) => (s ? placeLetter(s, ch) : s)), []);
  const back = useCallback(() => setG((s) => (s ? undo(s) : s)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-zA-Z]$/.test(e.key)) place(e.key.toLowerCase());
      else if (e.key === "Backspace") {
        e.preventDefault();
        back();
      } else if (e.key === "ArrowLeft") setG((s) => (s ? setSel(s, s.sel - 1) : s));
      else if (e.key === "ArrowRight") setG((s) => (s ? setSel(s, s.sel + 1) : s));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [place, back]);

  const start = (len: Len, diff: Diff) => {
    setSettings({ len, diff });
    setG(newGame(len, diff));
  };

  if (!g) {
    return (
      <main>
        <h1>Word Ladder</h1>
      </main>
    );
  }

  const last = g.ladder.length - 1;
  const mine = room?.scored[room.round];

  return (
    <main>
      <h1>Word Ladder</h1>
      <p className="sub">
        Change one letter at a time to turn the top word into the bottom word. Every step must be a real word.
      </p>

      {room ? (
        <RoomPanel
          code={room.code}
          round={room.round}
          peers={peers}
          status={status}
          newerRound={newerRound}
          onJoinRound={startRound}
          onLeave={leaveRoom}
          info={`Round ${room.round} · ${g.len} letters · ${g.diff} · par ${g.par}. Points: 10 minus steps over par, minus 2 per hint, +3 for finishing first.`}
        />
      ) : (
        multiplayerEnabled && <Lobby len={settings.len} diff={settings.diff} onEnter={enterRoom} />
      )}

      <div className="bar" hidden={!!room}>
        <div className="seg" role="group" aria-label="Word length">
          {LENS.map((n) => (
            <button key={n} aria-pressed={settings.len === n} onClick={() => start(n, settings.diff)}>
              {n} letters
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Difficulty">
          {DIFF_LIST.map((d) => (
            <button key={d} aria-pressed={settings.diff === d} onClick={() => start(settings.len, d)}>
              {d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => start(settings.len, settings.diff)}>
          New puzzle
        </button>
      </div>

      <div className="stats">
        <span>
          Steps <b>{steps}</b>
        </span>
        <span>
          Par <b>{g.par}</b>
        </span>
        {g.hints > 0 && <span>Hints {g.hints}</span>}
      </div>

      <div className="board" aria-live="polite">
        {g.ladder.map((w, i) => {
          const isCur = i === last && !g.won;
          const kind = (i === 0 ? "start " : "") + (isCur ? "cur" : "done") + (g.won && i === last ? " target hit" : "");
          return (
            <Row
              key={`${i}-${w}-${isCur ? g.shake : 0}`}
              word={w}
              kind={kind}
              prev={i > 0 ? g.ladder[i - 1] : undefined}
              sel={isCur ? g.sel : undefined}
              label={i === 0 ? "start" : undefined}
              shake={isCur && g.shake > 0}
              onPick={isCur ? (idx) => setG(setSel(g, idx)) : undefined}
            />
          );
        })}
        {g.ghost && !g.won && <Row word={g.ghost} kind="ghost" prev={current(g)} />}
        {!g.won && (
          <>
            <div className="arrow">▼</div>
            <Row word={g.target} kind="target" label="target" />
          </>
        )}
      </div>

      <div className={`msg ${g.msgKind}`}>{g.msg}</div>

      <div className="bar" style={{ justifyContent: "center" }}>
        <button className="btn" disabled={g.ladder.length < 2} onClick={back}>
          Undo
        </button>
        <button className="btn" disabled={g.won} onClick={() => setG(hint(g))}>
          Hint
        </button>
        <button className="btn" onClick={() => setG(restart(g))}>
          Restart
        </button>
      </div>

      <div className="kb">
        {KEY_ROWS.map((r, i) => (
          <div className="kr" key={r}>
            {i === 2 && (
              <button className="k" aria-label="Undo" onClick={back}>
                ⌫
              </button>
            )}
            {[...r].map((c) => (
              <button className="k" key={c} onClick={() => place(c)}>
                {c}
              </button>
            ))}
          </div>
        ))}
      </div>

      {g.won && (
        <div className="win">
          <h2>{steps <= g.par ? "Perfect ladder! 🎯" : steps <= g.par + 2 ? "Nice one! 👏" : "Solved! ✅"}</h2>
          <div>
            {g.start} → {g.target} in {steps} step{steps === 1 ? "" : "s"} (par {g.par}
            {g.hints ? `, ${g.hints} hint${g.hints === 1 ? "" : "s"}` : ""}).
          </div>
          {room && mine && (
            <div>
              +{mine.pts} points{mine.first ? " (includes +3 for finishing first)" : ""}. Total {room.total}.
            </div>
          )}
          <button className="btn" style={{ marginTop: 10 }} onClick={room ? nextRound : () => start(settings.len, settings.diff)}>
            {room ? "Next round" : "Next puzzle"}
          </button>
        </div>
      )}

      <p className="hint">Tap a tile (or use ← →), then type or tap a letter to swap it. Backspace undoes.</p>
    </main>
  );
}
