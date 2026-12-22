"use client";

import { useCallback, useEffect, useState } from "react";
import {
  type Diff,
  type Game as GameState,
  type Len,
  current,
  hint,
  newGame,
  placeLetter,
  restart,
  setSel,
  undo,
} from "@/lib/ladder";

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

  useEffect(() => {
    setG(newGame(4, "medium"));
  }, []);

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

  const steps = g.ladder.length - 1;
  const last = g.ladder.length - 1;

  return (
    <main>
      <h1>Word Ladder</h1>
      <p className="sub">
        Change one letter at a time to turn the top word into the bottom word. Every step must be a real word.
      </p>

      <div className="bar">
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
          <button className="btn" style={{ marginTop: 10 }} onClick={() => start(settings.len, settings.diff)}>
            Next puzzle
          </button>
        </div>
      )}

      <p className="hint">Tap a tile (or use ← →), then type or tap a letter to swap it. Backspace undoes.</p>
    </main>
  );
}
