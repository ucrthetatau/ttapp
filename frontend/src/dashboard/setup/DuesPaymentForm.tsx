import { CASHTAG_PATTERN, cashAppUrl } from "@ttapp/shared";
import type { DuesPaymentResponse } from "@ttapp/shared";
import { useState } from "react";
import type { FormEvent } from "react";
import { LineSkeleton } from "../../components/Skeleton.tsx";
import { useCard } from "../useCard.ts";
import { removePayment, savePayment } from "./api.ts";

type Saved = DuesPaymentResponse["payment"];

// The lower half of the dues card: where the Pay button in the dues pop-up sends money. The app can't tell whose Cash App a name
// belongs to, so a new name can only be saved after the officer has opened it and looked.
export default function DuesPaymentForm() {
  const { state, reload } = useCard<DuesPaymentResponse>(
    "/api/dashboard/payment",
  );
  if (state.status === "loading") return <LineSkeleton label="Loading" />;
  if (state.status === "error") {
    return (
      <p role="alert" className="text-sm text-bad">
        {state.message}
      </p>
    );
  }
  const { payment } = state.data;
  // The key starts the form fresh when what is saved changes.
  return (
    <PaymentForm
      key={payment?.updatedAt ?? "none"}
      saved={payment}
      onChanged={reload}
    />
  );
}

function PaymentForm({
  saved,
  onChanged,
}: {
  saved: Saved;
  onChanged: () => void;
}) {
  const [cashtag, setCashtag] = useState(saved ? `$${saved.cashtag}` : "");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = cashtag.trim().replace(/^\$/, "");
  const valid = CASHTAG_PATTERN.test(name);
  const newName = name !== saved?.cashtag;

  async function run(action: () => ReturnType<typeof savePayment>) {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) setError(result.message);
    else onChanged();
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(() => savePayment(name));
  }

  function handleRemove() {
    const ok = window.confirm(
      "Remove the Pay button? Members will see what they owe, but not how to pay.",
    );
    if (ok) void run(removePayment);
  }

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div>
        <p className="font-bold text-ink">Cash App</p>
        <p className="mt-1 text-sm text-ink/70">
          {saved
            ? `Dues go to $${saved.cashtag}. Changed ${new Date(
                saved.updatedAt,
              ).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })} by ${saved.updatedBy ?? "a former member"}.`
            : "Not set up. Members who owe dues get a Pay button once you add the treasurer’s $cashtag."}
        </p>
      </div>
      <input
        aria-label="Treasurer’s $cashtag"
        value={cashtag}
        onChange={(event) => {
          setCashtag(event.target.value);
          setChecked(false); // a different name has not been looked at yet
        }}
        placeholder="$cashtag"
        required
        maxLength={22}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        disabled={busy}
        className="field rounded-2xl border-transparent disabled:opacity-60"
      />
      {newName && name !== "" && !valid && (
        <p className="text-[13px] text-bad">
          A $cashtag is up to 20 letters and numbers, with at least one letter.
        </p>
      )}
      {newName && valid && (
        <div className="space-y-1">
          <a
            href={cashAppUrl(name)}
            target="_blank"
            rel="noreferrer"
            className="btn-small"
          >
            Open ${name} in Cash App
          </a>
          <label className="flex min-h-11 items-center gap-2.5 text-[15px] text-ink/80">
            <input
              className="h-5 w-5 shrink-0 accent-gold-400"
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
              disabled={busy}
            />
            I opened it, and it’s the treasurer’s name
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy || !valid || !newName || !checked}
          className="btn-main px-6 py-3"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        {saved && (
          <button
            type="button"
            onClick={handleRemove}
            disabled={busy}
            className="btn-small"
          >
            Remove
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}
