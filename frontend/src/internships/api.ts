import type { MyInternships, WinStage } from "@ttapp/shared";
import { readError } from "../common/readError.ts";

export type Result =
  { ok: true; me: MyInternships } | { ok: false; message: string };

async function send(
  method: string,
  path: string,
  body?: unknown,
): Promise<Result> {
  try {
    const res = await fetch(`/api/internships${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    return { ok: true, me: (await res.json()) as MyInternships };
  } catch {
    return { ok: false, message: "Can't reach the server." };
  }
}

// Each answers with your tracker as it is afterwards.
export const connectSheet = (link: string) =>
  send("PUT", "/me/sheet", { link });
/** "Make my tracker": the app makes a sheet, shares it with you and connects it. */
export const createSheet = () => send("POST", "/me/create-sheet");
export const disconnectSheet = () => send("DELETE", "/me/sheet");
export const setFeedVisibility = (show: boolean) =>
  send("PUT", "/me/feed", { show });
export const refreshSheet = () => send("POST", "/me/refresh");
export const setGoal = (goal: number) => send("PUT", "/me/goal", { goal });
/** Answer "share it with the chapter?" for a new stage. */
export const answerWin = (stage: WinStage, share: boolean) =>
  send("POST", "/me/wins", { stage, share });
