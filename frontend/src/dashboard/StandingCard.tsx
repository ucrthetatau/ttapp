import type { MyDuesResponse, MyRequirementsResponse } from "@ttapp/shared";
import { useState } from "react";
import type { ReactNode } from "react";
import { useSettled } from "../common/useSettled.ts";
import { ChevronRightIcon } from "../components/icons.tsx";
import RollNumber from "../components/RollNumber.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { formatMoney, formatNumber, gapText, lineCaption } from "./format.ts";
import { MeterBar } from "./MeterBar.tsx";
import { DuesDialog, RequirementsDialog } from "./StandingDialogs.tsx";
import { useCard } from "./useCard.ts";
import type { CardState } from "./useCard.ts";

// One requirement: its name, the big percentage, where you stand against its line, and the
// segmented bar (see MeterBar). It takes its own label and threshold, so a second requirement is
// just a second block. The name sits above the number, so a long name never crowds the status
// on the right. Spans, not divs, because a button may only hold inline content.
function Meter({
  label,
  percent,
  threshold,
  onTrack,
  onOpen,
}: {
  label: string;
  percent: number;
  threshold: number;
  onTrack: boolean;
  onOpen: () => void;
}) {
  const shown = useSettled(percent, `meter:${label}`);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${label}: ${formatNumber(percent)}%, ${threshold}% needed. ${lineCaption(percent, threshold)}. Show details`}
      className="-mx-2 block w-[calc(100%+1rem)] rounded-2xl px-3 py-2 text-left transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint"
    >
      <span className="block text-[17px] leading-6 font-semibold text-ink">
        {label}
      </span>
      <span className="mt-1.5 flex items-end justify-between gap-3">
        <span className="text-[52px] leading-[0.9] font-bold tracking-[-0.03em] text-ink tabular-nums">
          <RollNumber value={shown} text={String(Math.round(shown))} />%
        </span>
        <span className="text-right">
          <span className="block text-[17px] leading-6 font-bold text-ink">
            {threshold}% line
          </span>
          <span
            className={`block text-base leading-6 font-medium ${onTrack ? "text-ok" : "text-bad"}`}
          >
            {gapText(percent, threshold)}
          </span>
        </span>
      </span>
      <span className="mt-[18px] block">
        <MeterBar shown={shown} threshold={threshold} />
      </span>
    </button>
  );
}

// Dues as one row: a round icon, the label with whether it is settled, and the amount. When it can
// be paid here, the right side is a gold "Pay" pill instead, so it plainly looks like a button.
// The pill is only drawn: the whole row is the button, which opens the pop-up with the payment.
function DuesRow({
  owed,
  payable,
  onOpen,
}: {
  owed: number;
  payable: boolean;
  onOpen: () => void;
}) {
  const paid = owed <= 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Dues: ${formatMoney(owed)}, ${paid ? "paid up" : "owed"}. ${payable ? "Pay" : "Show details"}`}
      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-2xl px-3 py-2 text-left transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint"
    >
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-tint text-gold-400"
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3v18M16.5 7.5C15.7 6.5 14 6 12 6c-2.5 0-4 1.2-4 3s1.5 2.6 4 3 4 1.2 4 3-1.5 3-4 3c-2 0-3.8-.6-4.7-1.8" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-bold text-ink">
          Dues
        </span>
        <span
          className={`block text-[15px] font-medium ${paid ? "text-ok" : "text-bad"}`}
        >
          {paid ? "Paid up" : payable ? `${formatMoney(owed)} owed` : "Owed"}
        </span>
      </span>
      {payable ? (
        <span className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-gold-400 pr-3.5 pl-5 text-base font-bold text-maroon-900">
          Pay
          <ChevronRightIcon className="h-4 w-4" />
        </span>
      ) : (
        <span className="text-lg font-bold text-ink tabular-nums">
          {formatMoney(owed)}
        </span>
      )}
    </button>
  );
}

// What a half shows when it fails or when the member isn't on that sheet. It still opens the
// pop-up, which says the same thing in full and links to the sheet.
function MessageRow({
  children,
  bad,
  onOpen,
}: {
  children: ReactNode;
  bad?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full rounded-2xl bg-gold-tint px-4 py-3.5 text-left text-sm transition duration-150 hover:brightness-110 active:brightness-125 ${bad ? "text-bad" : "text-ink/80"}`}
    >
      {children}
    </button>
  );
}

function Dues({
  state,
  onOpen,
}: {
  state: CardState<MyDuesResponse>;
  onOpen: () => void;
}) {
  if (state.status === "loading") {
    return (
      <div role="status" aria-label="Loading dues">
        {/* The same height as the real row (60px), so nothing jumps when it loads. */}
        <Skeleton className="h-[60px] w-full rounded-2xl" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <MessageRow bad onOpen={onOpen}>
        Dues: {state.message}
      </MessageRow>
    );
  }
  const data = state.data;
  if (!data.configured) return null;
  if (!data.found) {
    return (
      <MessageRow onOpen={onOpen}>
        You aren’t on the dues sheet. If you should be, ask an officer.
      </MessageRow>
    );
  }
  return (
    <DuesRow
      owed={data.stillToPay}
      payable={Boolean(data.payment)}
      onOpen={onOpen}
    />
  );
}

function Requirements({
  state,
  onOpen,
}: {
  state: CardState<MyRequirementsResponse>;
  onOpen: () => void;
}) {
  if (state.status === "loading") {
    return (
      <div
        role="status"
        aria-label="Loading requirements"
        className="-mx-2 px-3 py-2"
      >
        {/* Same boxes as the real block (name 24, number row 50, bar 12), so nothing jumps. */}
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="mt-1.5 h-[50px] w-full" />
        <Skeleton className="mt-[18px] h-3 w-full rounded-full" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <MessageRow bad onOpen={onOpen}>
        Requirements: {state.message}
      </MessageRow>
    );
  }
  const data = state.data;
  if (!data.configured) return null;
  if (!data.found) {
    return (
      <MessageRow onOpen={onOpen}>
        You aren’t on the requirements sheet. If you should be, ask an officer.
      </MessageRow>
    );
  }
  // Today the sheet gives one requirement. With more, this becomes one Meter per requirement,
  // each with its own label and threshold.
  return (
    <Meter
      label="Voting"
      percent={Math.max(0, Math.min(100, data.percent))}
      threshold={Math.max(0, Math.min(100, data.threshold))}
      onTrack={data.onTrack}
      onOpen={onOpen}
    />
  );
}

const notSetUp = (state: CardState<{ configured: boolean }>) =>
  state.status === "loaded" && !state.data.configured;

// "Requirements and dues": a section title, then one card with the requirement meter(s) on top
// and the dues row under them. Each opens its own details pop-up. A half that isn't set up is
// left out (the other one fills the card), and the whole section hides until officers have
// chosen at least one sheet.
export default function StandingCard() {
  const requirements = useCard<MyRequirementsResponse>(
    "/api/dashboard/me/requirements",
  );
  const dues = useCard<MyDuesResponse>("/api/dashboard/me/dues");
  const [open, setOpen] = useState<"dues" | "requirements" | null>(null);

  const showDues = !notSetUp(dues.state);
  const showRequirements = !notSetUp(requirements.state);
  if (!showDues && !showRequirements) return null;

  return (
    <>
      <SectionTitle>Requirements and dues</SectionTitle>
      <section aria-label="Requirements and dues" className="panel">
        {showRequirements && (
          <div className="space-y-6">
            <Requirements
              state={requirements.state}
              onOpen={() => setOpen("requirements")}
            />
          </div>
        )}
        {showDues && (
          <div
            className={
              showRequirements ? "mt-5 border-t border-ink/10 pt-3" : undefined
            }
          >
            <Dues state={dues.state} onOpen={() => setOpen("dues")} />
          </div>
        )}
      </section>
      <DuesDialog
        open={open === "dues"}
        onClose={() => setOpen(null)}
        state={dues.state}
      />
      <RequirementsDialog
        open={open === "requirements"}
        onClose={() => setOpen(null)}
        state={requirements.state}
      />
    </>
  );
}
