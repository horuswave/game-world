"use client";

import { useId } from "react";
import { DIFFS, HINTS, LENS, MODES, ROUNDS, TIMES, label, type Options } from "@/lib/options";

export function Choice<T>({
  legend,
  note,
  list,
  value,
  text,
  onChange,
}: {
  legend: string;
  note?: string;
  list: readonly T[];
  value: T;
  text: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div className="choice-row">
        {list.map((v) => (
          <label key={String(v)}>
            <input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} />
            <span>{text(v)}</span>
          </label>
        ))}
      </div>
      {note && <p className="note">{note}</p>}
    </fieldset>
  );
}

const DIFF_NOTE: Record<number, Record<string, string>> = {
  3: { easy: "Targets are 3 steps away.", medium: "Targets are 4 steps away.", hard: "Targets are 5 to 8 steps away." },
  4: { easy: "Targets are 3 or 4 steps away.", medium: "Targets are 5 or 6 steps away.", hard: "Targets are 7 to 9 steps away." },
  5: { easy: "Targets are 3 or 4 steps away.", medium: "Targets are 5 or 6 steps away.", hard: "Targets are 7 to 10 steps away." },
};

export default function OptionsForm({
  value,
  onChange,
  match = false,
}: {
  value: Options;
  onChange: (o: Options) => void;
  match?: boolean;
}) {
  const set = (patch: Partial<Options>) => onChange({ ...value, ...patch });
  return (
    <>
      {match && (
        <Choice
          legend="How to play"
          list={MODES}
          value={value.mode}
          text={label.mode}
          note={
            value.mode === "together"
              ? "You share one ladder. Each player changes one letter, then it's the next player's turn."
              : "Everyone climbs their own ladder. Fewer steps and a faster finish score more."
          }
          onChange={(mode) => set({ mode })}
        />
      )}
      <Choice legend="Word length" list={LENS} value={value.len} text={label.len} onChange={(len) => set({ len })} />
      <Choice
        legend="Difficulty"
        list={DIFFS}
        value={value.diff}
        text={label.diff}
        note={DIFF_NOTE[value.len][value.diff]}
        onChange={(diff) => set({ diff })}
      />
      <Choice legend="Hints per puzzle" list={HINTS} value={value.hints} text={label.hints} onChange={(hints) => set({ hints })} />
      <Choice legend="Time limit" list={TIMES} value={value.time} text={label.time} onChange={(time) => set({ time })} />
      {match && (
        <Choice legend="Rounds in a match" list={ROUNDS} value={value.rounds} text={label.rounds} onChange={(rounds) => set({ rounds })} />
      )}
    </>
  );
}
