"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import OptionsForm, { Choice } from "@/components/OptionsForm";
import { describe, type Options } from "@/lib/options";
import type { Prefs } from "@/lib/storage";

const THEME = { system: "Match device", light: "Light", dark: "Dark" };

export default function SettingsDialog({
  options,
  roomOptions,
  prefs,
  onPrefs,
  onPlay,
  onClose,
}: {
  options: Options;
  /** set while in a room, where the options are fixed */
  roomOptions: Options | null;
  prefs: Prefs;
  onPrefs: (p: Prefs) => void;
  onPlay: (o: Options) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(options);
  const changed = JSON.stringify(draft) !== JSON.stringify(options);
  return (
    <Modal title="Settings" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (changed && !roomOptions) onPlay(draft);
          onClose();
        }}
      >
        {roomOptions ? (
          <p className="note">
            This room plays {describe(roomOptions)}. To change that, leave and create a new room.
          </p>
        ) : (
          <OptionsForm value={draft} onChange={setDraft} />
        )}
        <hr />
        <Choice
          legend="Appearance"
          list={["system", "light", "dark"] as const}
          value={prefs.theme}
          text={(v) => THEME[v]}
          onChange={(theme) => onPrefs({ ...prefs, theme })}
        />
        <Choice
          legend="On-screen keyboard"
          list={[true, false]}
          value={prefs.keyboard}
          text={(v) => (v ? "Show" : "Hide")}
          onChange={(keyboard) => onPrefs({ ...prefs, keyboard })}
        />
        <button className="btn primary wide">{changed && !roomOptions ? "Start a new puzzle" : "Done"}</button>
      </form>
    </Modal>
  );
}
