"use client";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

export default function Keyboard({ onLetter, onUndo }: { onLetter: (c: string) => void; onUndo: () => void }) {
  return (
    <div className="keys" role="group" aria-label="Keyboard">
      {ROWS.map((row, i) => (
        <div className="key-row" key={row}>
          {[...row].map((c) => (
            <button type="button" className="key" key={c} onClick={() => onLetter(c)}>
              {c}
            </button>
          ))}
          {i === 2 && (
            <button type="button" className="key key-undo" aria-label="Undo last step" onClick={onUndo}>
              <svg viewBox="0 0 24 18" width="24" height="18" aria-hidden="true">
                <path d="M8 1.5h14v15H8L1.5 9zM12 6l6 6M18 6l-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
