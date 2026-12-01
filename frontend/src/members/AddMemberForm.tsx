import { useState } from "react";
import type { FormEvent } from "react";
import { addMember } from "./api.ts";

type Note = { kind: "ok" | "error"; text: string };

// One email box. The backend decides what counts as valid and whether the person is new,
// already a member, or a removed member coming back. onChanged refreshes the list.
export default function AddMemberForm({
  onChanged,
}: {
  onChanged: () => void;
}) {
  const [email, setEmail] = useState("");
  const [pnm, setPnm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const result = await addMember(email, pnm);
    setBusy(false);
    if (!result.ok) {
      setNote({ kind: "error", text: result.message });
      return;
    }
    setNote({
      kind: "ok",
      text: result.restored
        ? `Restored ${result.email}.`
        : `Added ${result.email}.`,
    });
    setEmail("");
    onChanged();
  }

  return (
    <form onSubmit={handleSubmit} className="panel mb-3">
      <label
        htmlFor="new-member-email"
        className="mb-3 block text-lg font-bold text-ink"
      >
        Add a member
      </label>
      <div className="flex gap-2">
        <input
          id="new-member-email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
          className="field rounded-2xl border-transparent min-w-0 flex-1"
        />
        <button type="submit" disabled={busy} className="btn-main px-6 py-3">
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
      <label className="mt-1 flex min-h-11 items-center gap-2.5 text-[15px] text-ink/80">
        <input
          className="h-5 w-5 accent-gold-400"
          type="checkbox"
          checked={pnm}
          onChange={(event) => setPnm(event.target.checked)}
        />
        Potential New Member (not initiated yet)
      </label>
      <p className="text-[14px] text-ink/70">
        No invite is sent. Let them know.
      </p>
      {note && (
        <p
          role={note.kind === "error" ? "alert" : "status"}
          className={`mt-2 text-sm ${note.kind === "error" ? "text-bad" : "text-ok"}`}
        >
          {note.text}
        </p>
      )}
    </form>
  );
}
