"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import FriendsDialog from "@/components/FriendsDialog";
import Keyboard from "@/components/Keyboard";
import Ladder from "@/components/Ladder";
import Players, { type Row } from "@/components/Players";
import SettingsDialog from "@/components/SettingsDialog";
import Team, { type Member } from "@/components/Team";
import { useRoom, type Presence } from "@/hooks/useRoom";
import * as coop from "@/lib/coop";
import { clock, listNames, plural } from "@/lib/format";
import { answer, hint, hintsLeft, lose, newGame, placeLetter, restart, select, steps, timeLeft, undo, type Game as GameState } from "@/lib/ladder";
import { DEFAULTS, describe, type Options } from "@/lib/options";
import { matchTotal, parseRoomCode, roundGame, roundId, roundInMatch, scoreRound, showCode } from "@/lib/room";
import * as storage from "@/lib/storage";
import { multiplayerEnabled } from "@/lib/supabase";

// One colour per player when taking turns, in turn order.
const COLORS = ["#0f8b8d", "#d1495b", "#7a55c7", "#2f7d32", "#c2571a", "#3a6ea5"];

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
  const together = roomOptions?.mode === "together";
  const total = room && roomOptions && room.round > 0 ? matchTotal(room.scores, room.round, roomOptions) : 0;
  const me: Presence = {
    id: room?.id ?? "",
    joined: room?.joined ?? 0,
    sel: current?.sel ?? 0,
    shared: together && current ? coop.share(current, round) : null,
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
    if (together && round > 0) return; // dealt or adopted together with the round
    setGame((g) => (round === 0 ? null : g?.id === roundId(code, round) ? g : roundGame(code, round)));
    setNow(Date.now());
  }, [code, round, ready, together]);

  const latestRound = peers.reduce((m, p) => Math.max(m, p.round), 0);
  useEffect(() => {
    if (code && !together && latestRound > round) goToRound(latestRound);
  }, [code, together, latestRound, round, goToRound]);

  // ---- taking turns ----
  const myId = me.id;
  const players = coop.inOrder([me, ...peers]);
  const members: Member[] = players.map((p, i) => ({ id: p.id, nick: p.nick, me: p.id === myId, color: COLORS[i % COLORS.length] }));
  const live = status === "live";
  const holder = together && current?.coop && current.status === "playing" ? coop.turnHolder(current.coop, players) : null;
  const holderMember = members.find((m) => m.id === holder);
  const myTurn = holder === null || (holder === myId && live);

  // Take over the newest version of the shared ladder that anyone in the room has.
  const seen = useRef(false);
  useLayoutEffect(() => {
    if (!code || !together) return;
    const newest = peers.reduce<coop.Shared | null>((a, p) => (p.shared && coop.isNewer(p.shared, a ?? undefined) ? p.shared : a), null);
    if (newest && coop.isNewer(newest, game?.coop)) {
      const next = coop.adopt(code, newest, game, seen.current);
      if (next) {
        setGame(next);
        goToRound(newest.round);
        setNow(Date.now());
      }
    }
    if (peers.length > 0) seen.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peers, code, together]);

  const startRound = (n: number) => {
    if (code && together) {
      setGame((g) => coop.dealRound(code, n, myId, players, g));
      setNow(Date.now());
    }
    goToRound(n);
  };

  // If the player whose turn it is goes quiet, someone else can step in.
  const version = current?.coop?.v ?? 0;
  const [quiet, setQuiet] = useState(0);
  useEffect(() => {
    if (holder === null || holder === myId) return;
    const id = setTimeout(() => setQuiet(version), 30000);
    return () => clearTimeout(id);
  }, [holder, myId, version]);

  // Score each round once, when this player finishes it.
  const finished = current !== null && current.status !== "playing";
  useEffect(() => {
    if (!finished || !current || !code) return;
    const first = current.status === "won" && !peers.some((p) => p.round === round && p.state === "won");
    if (current.coop) return; // the team's points travel with the shared ladder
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
    seen.current = false;
    setRoom({ code: c, nick: name, id: crypto.randomUUID(), joined: Date.now(), round: 0, scores: {} });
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
  const table = useRef({ myId, players, live });
  useLayoutEffect(() => {
    table.current = { myId, players, live };
  });
  /** Applies a move. On a shared ladder, "turn" moves only count when it's my turn. */
  const act = useCallback((fn: (g: GameState) => GameState, kind: coop.Move = "turn") => {
    setGame((g) => {
      if (!g?.coop) return g && fn(g);
      const t = table.current;
      return t.live ? coop.play(g, fn, kind, t.myId, t.players) : g;
    });
  }, []);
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
        act(undo, "undo");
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
      act((g) => (timeLeft(g, t) === 0 ? lose(g) : g), "anyone");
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
            <button type="button" className="btn primary" disabled={status !== "live"} onClick={() => startRound(1)}>
              {together ? "Start climbing" : "Start match"}
            </button>
            <button type="button" className="btn" onClick={copyInvite}>
              {copied ? "Link copied" : "Copy invite link"}
            </button>
          </div>
          <p className="note">
            {together
              ? "You share one ladder and take turns. Each of you changes one letter, and the person who starts goes first."
              : "You each climb your own ladder. Solving it earns up to 10 points: you lose 1 for each step over par and 2 for each hint. The first to solve it gets 3 more."}{" "}
            This room plays {roomOptions.rounds === null ? "endless rounds" : plural(roomOptions.rounds, "round")}, {describe(roomOptions)}.
          </p>
        </main>
      )}

      {ready && current && (
        <main className="play">
          <div style={holderMember ? ({ "--who": holderMember.color } as React.CSSProperties) : undefined}>
            <Ladder
              game={current}
              onSelect={(i) => act((g) => select(g, i))}
              watching={myTurn ? null : (players.find((p) => p.id === holder)?.sel ?? 0)}
              colors={current.coop?.authors.map((a) => members.find((m) => m.id === a)?.color)}
            />
          </div>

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
              {current.coop && (
                <div>
                  <dt>Points</dt>
                  <dd>{current.coop.total}</dd>
                </div>
              )}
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
                members={members}
                onNext={() => (room ? startRound(round + 1) : play(options))}
              />
            ) : (
              <>
                {holderMember && (
                  <p className="turn-line" role="status">
                    {!live ? "Connecting to the room…" : myTurn ? "Your turn" : `${holderMember.nick} is choosing a letter`}
                  </p>
                )}
                <p className={current.error ? "message error" : "message"} role="status">
                  {current.error ||
                    (current.ghost
                      ? `Try ${current.ghost.toUpperCase()} next.`
                      : steps(current) === 0 && myTurn
                        ? "Pick a letter on the ladder, then type its replacement. Every step must be a real word."
                        : "")}
                </p>
                {prefs.keyboard && <Keyboard onLetter={(c) => act((g) => placeLetter(g, c))} onUndo={() => act(undo, "undo")} disabled={!myTurn} />}
                <div className="actions">
                  <button type="button" className="btn" disabled={!coop.canUndo(current, myId, players)} onClick={() => act(undo, "undo")}>
                    Undo
                  </button>
                  {current.options.hints !== 0 && (
                    <button type="button" className="btn" disabled={!myTurn || hintsLeft(current) <= 0 || current.ghost !== null} onClick={() => act(hint)}>
                      Hint{current.options.hints !== null && ` (${hintsLeft(current)} left)`}
                    </button>
                  )}
                  <button type="button" className="btn" disabled={!myTurn || steps(current) === 0} onClick={() => act(restart)}>
                    Start over
                  </button>
                  {holder !== null && live && members.length > 1 && (myTurn || quiet === version) && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setGame((g) => g && coop.giveTurn(g, myTurn ? coop.nextAfter(players, myId) : myId, myId))}
                    >
                      {myTurn ? "Pass" : "Take this turn"}
                    </button>
                  )}
                  <button type="button" className="btn" onClick={() => act(lose, "anyone")}>
                    Give up
                  </button>
                </div>
              </>
            )}

            {room &&
              (current.coop ? (
                <Team members={members} turn={holder} authors={current.coop.authors} status={status} />
              ) : (
                <Players rows={rows} round={round} status={status} />
              ))}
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
  members,
  onNext,
}: {
  game: GameState;
  room: storage.Room | null;
  roomOptions: Options | null;
  rows: Row[];
  members: Member[];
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
  const team = game.coop;
  const waitingFor = room && !team ? rows.filter((p) => !p.me && (p.round < room.round || p.state === "playing" || p.state === "waiting")) : [];
  const score = room?.scores[room.round];
  const lastRound = !!room && !!roomOptions && roomOptions.rounds !== null && roundInMatch(room.round, roomOptions) === roomOptions.rounds;
  const over = lastRound && waitingFor.length === 0;
  const best = Math.max(0, ...rows.map((p) => p.total));
  const winners = over && !team ? rows.filter((p) => p.total === best) : [];

  const helpers = team ? members.filter((m) => team.authors.includes(m.id)).map((m) => (m.me ? "you" : m.nick)) : [];
  const climbed = helpers.length > 1 ? `${listNames(helpers)} solved it` : "Solved";

  useEffect(() => button.current?.focus({ preventScroll: true }), []);

  return (
    <section className="result" role="status">
      <h3>{title}</h3>
      {game.status === "won" ? (
        <p>
          {climbed[0].toUpperCase() + climbed.slice(1)} in {plural(n, "step")} and {clock(game.ms)}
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
      {team && game.status === "won" && <p>{plural(scoreRound(game, false), "point")} for the team.</p>}
      {team && lastRound && roomOptions?.rounds && (
        <p className="winner">
          That&apos;s the match. Your team scored {team.total} out of {roomOptions.rounds * 10}.
        </p>
      )}
      {over && !team && rows.length > 1 && (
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
