"use client";

import { steps, type Game } from "@/lib/ladder";

function Tiles({ word, from }: { word: string; from?: string }) {
  return (
    <>
      {[...word].map((ch, i) => (
        <span key={i} className={from && from[i] !== ch ? "tile changed" : "tile"}>
          {ch}
        </span>
      ))}
    </>
  );
}

/** The puzzle drawn as a ladder: start at the bottom, target at the top, one bare rung per step still to climb. */
export default function Ladder({
  game: g,
  onSelect,
  watching = null,
  colors,
}: {
  game: Game;
  onSelect: (i: number) => void;
  /** the letter another player has selected, while it's their turn */
  watching?: number | null;
  /** a colour for each word on the ladder, by who placed it */
  colors?: (string | undefined)[];
}) {
  const sel = watching ?? g.sel;
  const paint = (i: number) => (colors?.[i] ? ({ "--mark": colors[i] } as React.CSSProperties) : undefined);
  const playing = g.status === "playing";
  const top = g.ladder.length - 1;
  const bare = playing ? Math.max(0, g.par - steps(g) - 1 - (g.ghost ? 1 : 0)) : g.status === "lost" ? Math.max(1, g.par - steps(g) - 1) : 0;
  const reached = g.status === "won";
  return (
    <div className="ladder">
      <ol className="rungs">
        {!reached && (
          <li className="rung target" aria-label={`Target: ${g.target}`}>
            <Tiles word={g.target} />
          </li>
        )}
        {Array.from({ length: bare }, (_, i) => (
          <li key={`bare${i}`} className="rung bare" aria-hidden="true" />
        ))}
        {g.ghost && playing && g.ghost !== g.target && (
          <li className="rung ghost" aria-label={`Hint: ${g.ghost}`}>
            <Tiles word={g.ghost} from={g.ladder[top]} />
          </li>
        )}
        {g.ladder
          .map((w, i) => {
            const from = i > 0 ? g.ladder[i - 1] : undefined;
            if (i === top && playing)
              return (
                <li key={`${i}${w}${g.shake}`} className={`rung current${g.shake ? " shake" : ""}${watching !== null ? " watching" : ""}`} style={paint(i)} aria-label={`Current word: ${w}`}>
                  {[...w].map((ch, k) => (
                    <button
                      key={k}
                      type="button"
                      className={`tile${from && from[k] !== ch ? " changed" : ""}${k === sel ? " selected" : ""}`}
                      aria-pressed={k === sel}
                      disabled={watching !== null}
                      aria-label={`Letter ${k + 1}, ${ch}`}
                      onClick={() => onSelect(k)}
                    >
                      {ch}
                    </button>
                  ))}
                </li>
              );
            return (
              <li key={`${i}${w}`} className={reached && i === top ? "rung target reached" : "rung"} style={paint(i)} aria-label={w}>
                <Tiles word={w} from={from} />
              </li>
            );
          })
          .reverse()}
      </ol>
    </div>
  );
}
