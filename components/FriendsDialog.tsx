"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import OptionsForm, { Choice } from "@/components/OptionsForm";
import { describe, type Options } from "@/lib/options";
import { makeRoomCode, parseRoomCode, showCode } from "@/lib/room";

type Mode = "create" | "join";

export default function FriendsDialog({
  nick: savedNick,
  options,
  invite,
  onEnter,
  onClose,
}: {
  nick: string;
  options: Options;
  /** room code from an invite link */
  invite: string | null;
  onEnter: (code: string, nick: string) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>(invite ? "join" : "create");
  const [nick, setNick] = useState(savedNick);
  const [code, setCode] = useState(invite ? showCode(invite) : "");
  const [draft, setDraft] = useState(options);
  const [error, setError] = useState<{ field: "nick" | "code"; text: string } | null>(null);
  const found = mode === "join" ? parseRoomCode(code) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = nick.replace(/\s+/g, " ").trim();
    if (!name) return setError({ field: "nick", text: "Enter a name so the others know who you are." });
    if (mode === "create") return onEnter(makeRoomCode(draft), name);
    if (!found) return setError({ field: "code", text: "That code isn't valid. Room codes have six characters, like K7Q-X4M." });
    onEnter(found.code, name);
  };

  return (
    <Modal title="Play with friends" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className="field">
          <span>Your name</span>
          <input
            value={nick}
            maxLength={16}
            autoComplete="nickname"
            autoFocus
            aria-invalid={error?.field === "nick"}
            onChange={(e) => {
              setNick(e.target.value);
              setError(null);
            }}
          />
          {error?.field === "nick" && <span className="error">{error.text}</span>}
        </label>
        <Choice
          legend="Room"
          list={["create", "join"] as const}
          value={mode}
          text={(v) => (v === "create" ? "Create a new one" : "Join with a code")}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
        />
        {mode === "join" ? (
          <label className="field">
            <span>Room code</span>
            <input
              className="code-input"
              value={code}
              maxLength={9}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={error?.field === "code"}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
            />
            {error?.field === "code" ? (
              <span className="error">{error.text}</span>
            ) : (
              found && <span className="note">{found.options.mode === "together" ? "Take turns on one ladder" : "Race on separate ladders"}: {describe(found.options)}.</span>
            )}
          </label>
        ) : (
          <OptionsForm value={draft} onChange={setDraft} match />
        )}
        <button className="btn primary wide">{mode === "create" ? "Create room" : "Join room"}</button>
      </form>
    </Modal>
  );
}
