"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import FriendsDialog from "@/components/FriendsDialog";
import Keyboard from "@/components/Keyboard";
import Ladder from "@/components/Ladder";
import Players, { type Row } from "@/components/Players";
import SettingsDialog from "@/components/SettingsDialog";
import { useRoom, type Presence } from "@/hooks/useRoom";
import { clock, listNames, plural } from "@/lib/format";
import { answer, hint, hintsLeft, lose, newGame, placeLetter, restart, select, steps, timeLeft, undo, type Game as GameState } from "@/lib/ladder";
import { DEFAULTS, describe, type Options } from "@/lib/options";
import { matchTotal, parseRoomCode, roundGame, roundId, roundInMatch, scoreRound, showCode } from "@/lib/room";
import * as storage from "@/lib/storage";
import { multiplayerEnabled } from "@/lib/supabase";

type Dialog = "settings" | "friends" | null;

/** True when a key press belongs to a form field or an open dialog, not to the puzzle. */
function isForForm(e: KeyboardEvent): boolean {
  const t = e.target;
  if (t instanceof HTMLElement && t.closest("input, textarea, select, [contenteditable]")) return true;
  return document.querySelector("dialog[open]") !== null;
}

function setRoomInUrl(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set("room", code);
  else url.searchParams.delete("room");
  window.history.replaceState(null, "", url);
}

export default function Game() {
  // Puzzles are random and settings live in the browser, so both load after the first render.
  const [ready, setReady] = useState(false);
  const [game, setGame] = useState<GameState | null>(null);
  const [room, setRoom] = useState<storage.Room | null>(null);
  const [options, setOptions] = useState<Options>(DEFAULTS);
  const [prefs, setPrefs] = useState<storage.Prefs>({ theme: "system", keyboard: true });
  const [nick, setNick] = useState("");
  const [invite, setInvite] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const o = storage.loadOptions();
    setOptions(o);
    setPrefs(storage.loadPrefs());
    setNick(storage.loadNick());
    setNow(Date.now());
    const linked = multiplayerEnabled ? parseRoomCode(new URLSearchParams(window.location.search).get("room") ?? "") : null;
    const session = storage.loadSession();
    if (linked && session?.room?.code === linked.code) {
      setRoom(session.room);
      setGame(session.game);
    } else {
      setGame(newGame(o));
      if (linked) {
        setInvite(linked.code);
        setDialog("friends");
      }
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) storage.saveSession(room ? { room, game } : null);
  }, [ready, room, game]);

  // ---- room ----
  const code = room?.code ?? null;
  const round = room?.round ?? 0;
  // Just after a round changes, `game` is still the previous puzzle for a moment.
  const current = game && (!code || game.id === roundId(code, round)) ? game : null;
  const roomOptions = room ? (parseRoomCode(room.code)?.options ?? null) : null;
  const total = room && roomOptions && room.round > 0 ? matchTotal(room.scores, room.round, roomOptions) : 0;
  const me: Presence = {
    nick: room?.nick ?? "",
    round,
    state: current ? current.status : "waiting",
    steps: current ? steps(current) : 0,
    hints: current?.hints ?? 0,
    ms: current?.ms ?? 0,
    total,
  };
  const { peers, status } = useRoom(room?.code ?? null, me);

  const goToRound = useCallback((round: number) => {
    setRoom((r) => (r ? { ...r, round } : r));
  }, []);

  // The puzzle follows the round number, whoever started the round.
  // A layout effect, so the new puzzle is in place before the browser paints.
  useLayoutEffect(() => {
    if (!ready || !code) return;
    setGame((g) => (round === 0 ? null : g?.id === roundId(code, round) ? g : roundGame(code, round)));
    setNow(Date.now());
  }, [code, round, ready]);

  const latestRound = peers.reduce((m, p) => Math.max(m, p.round), 0);
  useEffect(() => {
    if (code && latestRound > round) goToRound(latestRound);
  }, [code, latestRound, round, goToRound]);

  // Score each round once, when this player finishes it.
  const finished = current !== null && current.status !== "playing";
  useEffect(() => {
    if (!finished || !current || !code) return;
    const first = current.status === "won" && !peers.some((p) => p.round === round && p.state === "won");
    const points = scoreRound(current, first);
    setRoom((r) => (r && !r.scores[round] ? { ...r, scores: { ...r.scores, [round]: { points, first } } } : r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, code, round]);

  const enterRoom = (c: string, name: string) => {
    storage.saveNick(name);
    setNick(name);
    setInvite(null);
    setDialog(null);
    setGame(null);
    setRoom({ code: c, nick: name, round: 0, scores: {} });
    setRoomInUrl(c);
  };
  const leaveRoom = () => {
    setRoom(null);
    setRoomInUrl(null);
    setGame(newGame(options));
  };
  const copyInvite = () => {
    navigator.clipboard?.writeText(window.location.href).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => {},
    );
  };

  // ---- play ----
  const act = useCallback((fn: (g: GameState) => GameState) => setGame((g) => (g ? fn(g) : g)), []);
  const play = (o: Options) => {
    setOptions(o);
    storage.saveOptions(o);
    setNow(Date.now());
    setGame(newGame(o));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || isForForm(e)) return;
      if (/^[a-z]$/i.test(e.key)) act((g) => placeLetter(g, e.key.toLowerCase()));
      else if (e.key === "Backspace") {
        e.preventDefault();
        act(undo);
      } else if (e.key === "ArrowLeft") act((g) => select(g, g.sel - 1));
      else if (e.key === "ArrowRight") act((g) => select(g, g.sel + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  const timed = game?.status === "playing" && game.options.time !== null;
  useEffect(() => {
    if (!timed) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      act((g) => (timeLeft(g, t) === 0 ? lose(g) : g));
    }, 250);
    return () => clearInterval(id);
  }, [timed, act]);

  const changePrefs = (p: storage.Prefs) => {
    setPrefs(p);
    storage.savePrefs(p);
    if (p.theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = p.theme;
  };

  const rows: Row[] = room ? [{ ...me, key: "me", me: true }, ...peers] : [];
  const left = current ? timeLeft(current, Math.max(now, current.startedAt)) : null;

  return (
    <div className="page">
      <header className="top">
        <h1>Word Ladder</h1>
        <nav>
          {room ? (
            <button type="button" className="btn" onClick={leaveRoom}>
              Leave room
            </button>
          ) : (
            multiplayerEnabled && (
              <button type="button" className="btn" onClick={() => setDialog("friends")}>
                Play with friends
              </button>
            )
          )}
          <button type="button" className="btn" onClick={() => setDialog("settings")}>
            Settings
          </button>
        </nav>
      </header>

      {ready && room && roomOptions && round === 0 && (
        <main className="waiting">
          <h2>Room {showCode(room.code)}</h2>
          <p>Send the invite link to your friends, or tell them the code. Start when everyone is here.</p>
          <Players rows={rows} round={0} status={status} />
          <div className="actions">
            <button type="button" className="btn primary" disabled={status !== "live"} onClick={() => goToRound(1)}>
              Start match
            </button>
            <button type="button" className="btn" onClick={copyInvite}>
              {copied ? "Link copied" : "Copy invite link"}
            </button>
          </div>
          <p className="note">
            {roomOptions.rounds === null ? "Endless rounds" : plural(roomOptions.rounds, "round")}, {describe(roomOptions)}. Solving a
            puzzle earns up to 10 points: you lose 1 for each step over par and 2 for each hint. The first to solve it gets 3 more.
          </p>
        </main>
      )}

      {ready && current && (
        <main className="play">
          <Ladder game={current} onSelect={(i) => act((g) => select(g, i))} />

          <div className="side">
            <h2 className="goal">
              Turn <strong>{current.start}</strong> into <strong>{current.target}</strong>
            </h2>
            <dl className="facts">
              {room && roomOptions && (
                <div>
                  <dt>Round</dt>
                  <dd>
                    {roundInMatch(round, roomOptions)}
                    {roomOptions.rounds !== null && <small> of {roomOptions.rounds}</small>}
                  </dd>
                </div>
              )}
              <div>
                <dt>Steps</dt>
                <dd>{steps(current)}</dd>
              </div>
              <div>
                <dt>Par</dt>
                <dd>{current.par}</dd>
              </div>
              {left !== null && (
                <div className={left < 15000 && !finished ? "urgent" : undefined}>
                  <dt>Time</dt>
                  <dd>{clock(finished ? current.ms : left, !finished)}</dd>
                </div>
              )}
            </dl>

            {finished ? (
              <Result
                game={current}
                room={room}
                roomOptions={roomOptions}
                rows={rows}
                onNext={() => (room ? goToRound(round + 1) : play(options))}
              />
            ) : (
              <>
                <p className={current.error ? "message error" : "message"} role="status">
                  {current.error ||
                    (current.ghost
                      ? `Try ${current.ghost.toUpperCase()} next.`
                      : steps(current) === 0
                        ? "Pick a letter on the ladder, then type its replacement. Every step must be a real word."
                        : "")}
                </p>
                {prefs.keyboard && <Keyboard onLetter={(c) => act((g) => placeLetter(g, c))} onUndo={() => act(undo)} />}
                <div className="actions">
                  <button type="button" className="btn" disabled={steps(current) === 0} onClick={() => act(undo)}>
                    Undo
                  </button>
                  {current.options.hints !== 0 && (
                    <button type="button" className="btn" disabled={hintsLeft(current) <= 0 || current.ghost !== null} onClick={() => act(hint)}>
                      Hint{current.options.hints !== null && ` (${hintsLeft(current)} left)`}
                    </button>
                  )}
                  <button type="button" className="btn" disabled={steps(current) === 0} onClick={() => act(restart)}>
                    Start over
                  </button>
                  <button type="button" className="btn" onClick={() => act(lose)}>
                    Give up
                  </button>
                </div>
              </>
            )}

            {room && <Players rows={rows} round={round} status={status} />}
          </div>
        </main>
      )}

      {dialog === "settings" && (
        <SettingsDialog
          options={options}
          roomOptions={roomOptions}
          prefs={prefs}
          onPrefs={changePrefs}
          onPlay={play}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "friends" && (
        <FriendsDialog
          nick={nick}
          options={options}
          invite={invite}
          onEnter={enterRoom}
          onClose={() => {
            setDialog(null);
            if (invite) {
              setInvite(null);
              setRoomInUrl(null);
            }
          }}
        />
      )}
    </div>
  );
}

function Result({
  game,
  room,
  roomOptions,
  rows,
  onNext,
}: {
  game: GameState;
  room: storage.Room | null;
  roomOptions: Options | null;
  rows: Row[];
  onNext: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const n = steps(game);
  const diff = n - game.par;
  const title =
    game.status === "lost"
      ? game.options.time !== null && game.ms >= game.options.time * 1000
        ? "Time's up"
        : "Not this time"
      : diff < 0
        ? "Under par!"
        : diff === 0
          ? "Right on par"
          : "You made it";
  const waitingFor = room ? rows.filter((p) => !p.me && (p.round < room.round || p.state === "playing" || p.state === "waiting")) : [];
  const score = room?.scores[room.round];
  const lastRound = !!room && !!roomOptions && roomOptions.rounds !== null && roundInMatch(room.round, roomOptions) === roomOptions.rounds;
  const over = lastRound && waitingFor.length === 0;
  const best = Math.max(0, ...rows.map((p) => p.total));
  const winners = over ? rows.filter((p) => p.total === best) : [];

  useEffect(() => button.current?.focus({ preventScroll: true }), []);

  return (
    <section className="result" role="status">
      <h3>{title}</h3>
      {game.status === "won" ? (
        <p>
          Solved in {plural(n, "step")} and {clock(game.ms)}
          {diff > 0 && `, ${plural(diff, "step")} over par`}
          {game.hints > 0 && `, with ${plural(game.hints, "hint")}`}.
        </p>
      ) : (
        <p>
          One way up: <span className="route">{answer(game).join(", ")}</span>.
        </p>
      )}
      {score && (
        <p>
          {plural(score.points, "point")} this round{score.first && ", including 3 for solving it first"}.
        </p>
      )}
      {over && rows.length > 1 && (
        <p className="winner">
          {winners.length > 1
            ? `${listNames(winners.map((p) => p.nick))} tie the match on ${plural(best, "point")}.`
            : winners[0].me
              ? `You win the match with ${plural(best, "point")}.`
              : `${winners[0].nick} wins the match with ${plural(best, "point")}.`}
        </p>
      )}
      {waitingFor.length > 0 && <p className="note">Still playing: {listNames(waitingFor.map((p) => p.nick))}.</p>}
      <button ref={button} type="button" className={waitingFor.length ? "btn" : "btn primary"} onClick={onNext}>
        {!room ? "Next puzzle" : waitingFor.length ? "Move on without waiting" : lastRound ? "Play another match" : "Next round"}
      </button>
    </section>
  );
}
