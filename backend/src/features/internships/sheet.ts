// Reading a member's internship sheet. The sheet is theirs and holds company names; we only
// ever pull out the four stage dates and drop everything else straight away.
import {
  COMPANY_HEADER,
  INTERNSHIP_STAGES,
  MAX_APPLICATIONS,
  SHEET_HEADERS,
} from "@ttapp/shared";
import type { InternshipStage, SkippedRow } from "@ttapp/shared";
import { GoogleError, googleGet } from "../dashboard/google.ts";
import { listTabs } from "../dashboard/sheets.ts";

/** One application as we keep it: a date (or null) for each stage. */
export type Application = Record<InternshipStage, string | null> & {
  applied: string;
};

export type SheetRead = { applications: Application[]; skipped: SkippedRow[] };

const EARLIEST = "2020-01-01";
const HEADER_SEARCH_ROWS = 10;
const MAX_SKIPPED_SHOWN = 20;

const norm = (text: unknown) =>
  String(text ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const pad = (n: number) => String(n).padStart(2, "0");

/** A cell as "YYYY-MM-DD", or null when it is empty, or "bad" when it is not a date. */
export function parseDate(cell: unknown): string | null | "bad" {
  if (cell === undefined || cell === null || cell === "") return null;
  if (typeof cell === "number") {
    // Google counts days from 1899-12-30. Whole days only; the time of day is ignored.
    const ms = Date.UTC(1899, 11, 30) + Math.floor(cell) * 86_400_000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime())
      ? "bad"
      : `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const text = String(cell).trim();
  if (text === "") return null;
  let y: number, m: number, d: number;
  let hit = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (hit) {
    [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  } else if ((hit = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text))) {
    m = Number(hit[1]);
    d = Number(hit[2]);
    y = Number(hit[3]);
    if (y < 100) y += 2000;
  } else {
    return "bad";
  }
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return "bad";
  }
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** The latest date a stage may have: today in Pacific time, plus a day for time zones. */
export function latestAllowed(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Turns the sheet's cells into applications. Pure, so it is easy to test. */
export function parseSheet(rows: unknown[][], today: string): SheetRead {
  // Find the row holding the column titles, and where each stage's column is.
  const wanted = Object.fromEntries(
    INTERNSHIP_STAGES.map((stage) => [stage, norm(SHEET_HEADERS[stage])]),
  ) as Record<InternshipStage, string>;
  let headerRow = -1;
  let columns: Record<InternshipStage, number> | null = null;
  let companyColumn = -1;
  for (let r = 0; r < Math.min(rows.length, HEADER_SEARCH_ROWS); r++) {
    const titles = rows[r].map(norm);
    if (titles.includes(wanted.applied)) {
      headerRow = r;
      const found = {} as Record<InternshipStage, number>;
      for (const stage of INTERNSHIP_STAGES)
        found[stage] = titles.indexOf(wanted[stage]);
      columns = found;
      companyColumn = titles.indexOf(norm(COMPANY_HEADER));
      break;
    }
  }
  if (!columns) {
    throw new GoogleError(
      `Couldn't find a column titled "${SHEET_HEADERS.applied}". Use the template's column titles`,
      "failed",
    );
  }
  const missing = INTERNSHIP_STAGES.filter((stage) => columns![stage] < 0);
  if (missing.length > 0) {
    throw new GoogleError(
      `The sheet is missing the column "${SHEET_HEADERS[missing[0]]}"`,
      "failed",
    );
  }

  if (companyColumn < 0) {
    throw new GoogleError(
      `The sheet is missing the column "${COMPANY_HEADER}"`,
      "failed",
    );
  }

  const limit = latestAllowed(today);
  const applications: Application[] = [];
  const skipped: SkippedRow[] = [];
  const skip = (row: number, reason: string) => {
    if (skipped.length < MAX_SKIPPED_SHOWN) skipped.push({ row, reason });
  };

  for (let r = headerRow + 1; r < rows.length; r++) {
    const rowNumber = r + 1;
    const cells = rows[r];
    const dates = {} as Record<InternshipStage, string | null | "bad">;
    for (const stage of INTERNSHIP_STAGES) {
      dates[stage] = parseDate(cells[columns[stage]]);
    }
    if (INTERNSHIP_STAGES.every((stage) => dates[stage] === null)) continue; // a blank row
    // Only whether a company is typed matters; the name itself is never kept.
    if (String(cells[companyColumn] ?? "").trim() === "") {
      skip(rowNumber, "No company typed");
      continue;
    }
    const badStage = INTERNSHIP_STAGES.find((stage) => dates[stage] === "bad");
    if (badStage) {
      skip(rowNumber, `${SHEET_HEADERS[badStage]} isn't a date`);
      continue;
    }
    if (dates.applied === null) {
      skip(rowNumber, `no "${SHEET_HEADERS.applied}" date`);
      continue;
    }
    const clean = dates as Record<InternshipStage, string | null>;
    const present = INTERNSHIP_STAGES.filter((stage) => clean[stage] !== null);
    const tooLate = present.find((stage) => clean[stage]! > limit);
    if (tooLate) {
      skip(rowNumber, `${SHEET_HEADERS[tooLate]} is in the future`);
      continue;
    }
    const tooEarly = present.find((stage) => clean[stage]! < EARLIEST);
    if (tooEarly) {
      skip(rowNumber, `${SHEET_HEADERS[tooEarly]} is before 2020`);
      continue;
    }
    let outOfOrder: InternshipStage | null = null;
    for (let i = 1; i < present.length; i++) {
      if (clean[present[i]]! < clean[present[i - 1]]!) {
        outOfOrder = present[i];
        break;
      }
    }
    if (outOfOrder) {
      skip(
        rowNumber,
        `${SHEET_HEADERS[outOfOrder]} is before an earlier stage`,
      );
      continue;
    }
    if (applications.length >= MAX_APPLICATIONS) {
      skip(rowNumber, `only the first ${MAX_APPLICATIONS} applications count`);
      break;
    }
    applications.push(clean as Application);
  }
  return { applications, skipped };
}

/** Reads the tab fresh from Google and parses it. Throws GoogleError with a message to show. */
export async function readInternshipSheet(
  sheetId: string,
  gid: number,
  today: string,
): Promise<SheetRead> {
  const tabs = await listTabs(sheetId);
  const tab = tabs.find((t) => t.gid === gid);
  if (!tab) {
    throw new GoogleError(
      "That tab wasn't found in your sheet (it may have been deleted). Paste the link again",
      "no_access",
    );
  }
  const range = encodeURIComponent(`'${tab.title.replace(/'/g, "''")}'`);
  const body = (await googleGet(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
  )) as { values?: unknown[][] };
  return parseSheet(body.values ?? [], today);
}
