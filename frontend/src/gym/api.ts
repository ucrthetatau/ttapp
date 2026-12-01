import type { GymBusyStatusResponse, GymPassResponse } from "@ttapp/shared";
import { readError } from "../common/readError.ts";

/** GET /api/gym/pass. Null on a network error (shown as "can't reach the server"). */
export async function getGymPass(): Promise<GymPassResponse | null> {
  try {
    const res = await fetch("/api/gym/pass");
    if (!res.ok) return null;
    return (await res.json()) as GymPassResponse;
  } catch {
    return null;
  }
}

export type ConnectResult = { ok: true } | { ok: false; message: string };

/** POST /api/gym/connect: save (or replace) this member's SRC username/password. */
export async function connectGym(
  username: string,
  password: string,
): Promise<ConnectResult> {
  try {
    const res = await fetch("/api/gym/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) return { ok: true };
    return { ok: false, message: await readError(res) };
  } catch {
    return { ok: false, message: "Can't reach the server." };
  }
}

/** DELETE /api/gym/connect: forget this member's saved SRC sign-in. */
export async function disconnectGym(): Promise<ConnectResult> {
  try {
    const res = await fetch("/api/gym/connect", { method: "DELETE" });
    if (res.ok) return { ok: true };
    return { ok: false, message: await readError(res) };
  } catch {
    return { ok: false, message: "Can't reach the server." };
  }
}

/** GET /api/gym/busy. Null on a network error (shown as "can't reach the server"). */
export async function getGymBusyStatus(): Promise<GymBusyStatusResponse | null> {
  try {
    const res = await fetch("/api/gym/busy");
    if (!res.ok) return null;
    return (await res.json()) as GymBusyStatusResponse;
  } catch {
    return null;
  }
}
