import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CloseIcon } from "../components/icons.tsx";
import { useDialogClose } from "../components/useDialogClose.ts";
import { connectGym, disconnectGym } from "./api.ts";
import Barcode from "./Barcode.tsx";
import BusyStatus from "./BusyStatus.tsx";
import { GYM_PASS_REFRESH_MS, useGymPass } from "./useGymPass.ts";

// The official app, as a fallback: the design doc's end state for anyone this doesn't work
// for, and a backup even when it does (see docs/gym-features-design.md).
const OFFICIAL_APP_URL = "https://apps.apple.com/us/app/ucrsrc/id1147047371";

function OfficialAppLink() {
  return (
    <a
      href={OFFICIAL_APP_URL}
      target="_blank"
      rel="noreferrer"
      className="block min-h-11 w-full rounded-full bg-gold-tint py-3.5 text-center font-semibold text-ink transition duration-150 hover:brightness-110 active:brightness-125"
    >
      Open the UCRSRC app
    </a>
  );
}

// Asks for the member's own SRC username/password, once, to save (encrypted) for next time.
// Shown when nothing is saved yet, or a saved sign-in stopped working.
function ConnectForm({ onSaved }: { onSaved: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await connectGym(username, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPassword("");
    onSaved();
  }

  return (
    <form onSubmit={handleSubmit} className="panel w-full space-y-3">
      <p className="text-[15px] text-ink/70">
        Enter your SRC sign-in once. It's saved so you don't have to again.
      </p>
      <input
        aria-label="SRC username"
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        placeholder="NetID"
        required
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        disabled={busy}
        className="field rounded-2xl border-transparent disabled:opacity-60"
      />
      <input
        aria-label="SRC password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Password"
        required
        disabled={busy}
        className="field rounded-2xl border-transparent disabled:opacity-60"
      />
      <button
        type="submit"
        disabled={busy}
        className="btn-main min-h-11 w-full py-4"
      >
        {busy ? "Signing in…" : "Save and sign in"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}

// The thin bar under the barcode, counting down to the next fetch (every 12s -- the barcode
// itself doesn't change any faster than that). `resetKey` restarts it in step with each real
// fetch, not just a fixed clock, so it stays right even if a request runs slow.
function TimerBar({ resetKey }: { resetKey: number }) {
  return (
    <div
      aria-hidden="true"
      className="h-1 w-full overflow-hidden rounded-full bg-gold-tint"
    >
      <div
        key={resetKey}
        className="gym-timer-fill h-full rounded-full bg-gold-400"
        style={{ animationDuration: `${GYM_PASS_REFRESH_MS}ms` }}
      />
    </div>
  );
}

// Forgets the saved SRC sign-in on our server. Shown once a pass is connected, so a member
// can stop sharing their SRC sign-in with the chapter app without having to change their
// SRC password to do it.
function SignOutButton({ onSignedOut }: { onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    await disconnectGym();
    setBusy(false);
    onSignedOut();
  }

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={busy}
      className="btn-outline min-h-11 w-full text-bad"
    >
      {busy ? "Signing out…" : "Sign out of SRC"}
    </button>
  );
}

function PassBody({ open }: { open: boolean }) {
  const { state, tick, refresh } = useGymPass(open);

  if (state.status === "loading") {
    return (
      <div
        aria-hidden="true"
        className="skeleton h-[122px] w-full rounded-2xl"
      />
    );
  }
  if (state.status === "offline") {
    return (
      <>
        <p className="text-[15px] text-ink/70">Can't reach the server.</p>
        <OfficialAppLink />
      </>
    );
  }
  if (state.status === "not_connected") {
    return (
      <>
        <ConnectForm onSaved={refresh} />
        <OfficialAppLink />
      </>
    );
  }
  if (state.status === "failed") {
    return (
      <>
        <p role="alert" className="text-[15px] text-bad">
          Couldn't sign you in to the SRC system. Use the official app for now.
        </p>
        <ConnectForm onSaved={refresh} />
        <OfficialAppLink />
        <SignOutButton onSignedOut={refresh} />
      </>
    );
  }
  return (
    <>
      <Barcode value={state.barcode} />
      <TimerBar resetKey={tick} />
      {/* Extra room above the buttons: keeps them clearly away from the barcode so a
          scanner at the door reads only the bars, not a button's edge or label. */}
      <div className="mt-4 flex w-full flex-col gap-3">
        <OfficialAppLink />
        <SignOutButton onSignedOut={refresh} />
      </div>
    </>
  );
}

// The full-screen pass screen, opened from the barcode button on Home. A <dialog>, same
// pattern as ImageViewer: dimmed backdrop, short exit, Escape and a tap outside both close it.
export default function GymPassScreen({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestClose = useDialogClose(dialog);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      aria-label="SRC pass"
      className="fade-modal m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-page p-0"
    >
      <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center gap-4 overflow-y-auto px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close"
          className="glass fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-ink"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <h1 className="text-[28px] font-bold tracking-[-0.02em] text-ink">
            SRC pass
          </h1>
          <BusyStatus open={open} />
        </div>
        <PassBody open={open} />
      </div>
    </dialog>
  );
}
