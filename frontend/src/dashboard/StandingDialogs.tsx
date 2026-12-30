import type { MyDuesResponse, MyRequirementsResponse } from "@ttapp/shared";
import type { ReactNode } from "react";
import { useSettled } from "../common/useSettled.ts";
import RollNumber from "../components/RollNumber.tsx";
import DetailsDialog from "./DetailsDialog.tsx";
import { formatMoney, formatNumber, lineCaption } from "./format.ts";
import { MeterBar } from "./MeterBar.tsx";
import PayDues from "./PayDues.tsx";
import type { CardState } from "./useCard.ts";

// `quiet` steps it back when the pop-up already has a more important button (Pay).
function SheetLink({
  href,
  label,
  quiet = false,
}: {
  href: string;
  label: string;
  quiet?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`block text-center ${quiet ? "btn-soft mt-3" : "btn-main mt-6"}`}
    >
      {label}
    </a>
  );
}

// The small label at the top of a pop-up. The big number below it says the rest.
function Heading({ children }: { children: ReactNode }) {
  return <h2 className="mb-1 pr-10 text-sm text-ink/70">{children}</h2>;
}

// A label and its value on one line. No divider lines: the spacing groups them.
function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-sm text-ink/70">{label}</dt>
      <dd className="text-right font-medium text-ink tabular-nums">{value}</dd>
    </div>
  );
}

// What the pop-up says when there is no number: the problem, in the words the backend chose.
function Problem({ children }: { children: ReactNode }) {
  return <p className="text-ink/70">{children}</p>;
}

export function DuesDialog({
  open,
  onClose,
  state,
}: {
  open: boolean;
  onClose: () => void;
  state: CardState<MyDuesResponse>;
}) {
  let body: ReactNode = null;
  if (state.status === "error") {
    body = <Problem>{state.message}</Problem>;
  } else if (state.status === "loaded" && state.data.configured) {
    const data = state.data;
    if (!data.found) {
      body = (
        <>
          <Problem>
            You aren’t on the dues sheet. If you should be, ask an officer.
          </Problem>
          <SheetLink href={data.sheetUrl} label="Open dues sheet" />
        </>
      );
    } else {
      const owed = data.stillToPay;
      body = (
        <>
          <p className="text-5xl leading-none font-bold text-ink tabular-nums">
            {formatMoney(owed)}
          </p>
          <p
            className={`mt-2 text-sm font-medium ${owed > 0 ? "text-bad" : "text-ok"}`}
          >
            {owed > 0 ? "Still to pay" : "Paid up"}
          </p>
          {data.payment && <PayDues owed={owed} payment={data.payment} />}
          <dl className="mt-5">
            <Row label="Status" value={data.status || "—"} />
            <Row label="Charged" value={formatMoney(data.charged)} />
            <Row label="Paid" value={formatMoney(data.paid)} />
          </dl>
          <SheetLink
            href={data.sheetUrl}
            label="Open dues sheet"
            quiet={Boolean(data.payment)}
          />
        </>
      );
    }
  }
  return (
    <DetailsDialog open={open} title="Dues" onClose={onClose}>
      <Heading>Dues</Heading>
      {body}
    </DetailsDialog>
  );
}

// The number and bar for a member who is on the sheet. Its own component because the number
// rolls up each time the pop-up opens, which needs a hook.
function RequirementsBody({
  percent,
  threshold,
  onTrack,
  sheetUrl,
}: {
  percent: number;
  threshold: number;
  onTrack: boolean;
  sheetUrl: string;
}) {
  // No key: the number rolls in from 0 each time the pop-up opens.
  const shown = useSettled(Math.max(0, Math.min(100, percent)));
  return (
    <>
      <p className="text-5xl leading-none font-bold text-ink tabular-nums">
        <RollNumber value={shown} text={formatNumber(shown)} />%
      </p>
      <div
        className="mt-5"
        role="img"
        aria-label={`${formatNumber(percent)} percent, ${threshold} percent needed`}
      >
        <MeterBar shown={shown} threshold={threshold} />
      </div>
      <p
        className={`mt-3 text-sm font-medium ${onTrack ? "text-ok" : "text-bad"}`}
      >
        {lineCaption(percent, threshold)}
      </p>
      <SheetLink href={sheetUrl} label="Open requirements sheet" />
    </>
  );
}

export function RequirementsDialog({
  open,
  onClose,
  state,
}: {
  open: boolean;
  onClose: () => void;
  state: CardState<MyRequirementsResponse>;
}) {
  let body: ReactNode = null;
  if (state.status === "error") {
    body = <Problem>{state.message}</Problem>;
  } else if (state.status === "loaded" && state.data.configured) {
    const data = state.data;
    if (!data.found) {
      body = (
        <>
          <Problem>
            You aren’t on the requirements sheet. If you should be, ask an
            officer.
          </Problem>
          <SheetLink href={data.sheetUrl} label="Open requirements sheet" />
        </>
      );
    } else {
      body = (
        <RequirementsBody
          percent={data.percent}
          threshold={data.threshold}
          onTrack={data.onTrack}
          sheetUrl={data.sheetUrl}
        />
      );
    }
  }
  return (
    <DetailsDialog open={open} title="Voting" onClose={onClose}>
      <Heading>Voting</Heading>
      {body}
    </DetailsDialog>
  );
}
