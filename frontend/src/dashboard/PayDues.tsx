import { cashAppUrl } from "@ttapp/shared";
import type { DuesPayment } from "@ttapp/shared";
import { useState } from "react";
import { OpenAppIcon } from "../components/icons.tsx";
import { formatMoney, parseAmount } from "./format.ts";

// Paying what is owed, inside the dues pop-up. The amount starts at everything still owed and can
// be lowered, for someone paying in parts. Paying happens in Cash App: this only opens it, and
// never learns whether the payment went through, so it says when the balance will change.
export default function PayDues({
  owed,
  payment,
}: {
  owed: number;
  payment: DuesPayment;
}) {
  // Null until they type, so the field follows the balance if it refreshes underneath.
  const [typed, setTyped] = useState<string | null>(null);
  const text =
    typed ?? (Number.isInteger(owed) ? String(owed) : owed.toFixed(2));
  const amount = parseAmount(text);

  let problem: string | null = null;
  if (amount === null || amount === 0) problem = "Enter an amount to pay.";
  else if (amount > owed) problem = `You only owe ${formatMoney(owed)}.`;

  return (
    <div className="mt-5">
      <label
        htmlFor="pay-amount"
        className="flex items-center justify-between gap-3 text-sm text-ink/70"
      >
        Amount to pay
        <span className="relative w-36">
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-4 -translate-y-1/2 text-base text-ink/70"
          >
            $
          </span>
          <input
            id="pay-amount"
            value={text}
            onChange={(event) => setTyped(event.target.value)}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={problem !== null}
            aria-describedby="pay-help"
            className="field pl-8 text-right text-base font-semibold tabular-nums"
          />
        </span>
      </label>
      {problem === null && amount !== null ? (
        // A plain link, tapped directly: that is what makes a phone open the Cash App app.
        <a
          href={cashAppUrl(payment.cashtag, amount)}
          target="_blank"
          rel="noreferrer"
          className="btn-main mt-3 flex items-center justify-center gap-2 text-[17px]"
        >
          Pay {formatMoney(amount)} with Cash App
          <OpenAppIcon className="h-5 w-5" />
        </a>
      ) : (
        <button type="button" disabled className="btn-main mt-4 w-full">
          Pay with Cash App
        </button>
      )}
      {problem ? (
        <p id="pay-help" role="alert" className="mt-3 text-[13px] text-bad">
          {problem}
        </p>
      ) : (
        // The app can't see whose Cash App opens, so the member is the last check before sending.
        <div id="pay-help" className="mt-3 space-y-1 text-[13px]">
          <p className="text-ink">
            Check the name and <strong>${payment.cashtag}</strong> before
            paying.
          </p>
          <p className="text-ink/70">
            Balance updates once the treasurer records it.
          </p>
        </div>
      )}
    </div>
  );
}
