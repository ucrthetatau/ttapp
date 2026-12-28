import { readError } from "./readError.ts";

// The server answered, but not with the data. `message` is ready to show.
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// GETs one address as JSON, or throws an error whose message can go straight on the screen.
export async function getJson<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("Can't reach the server.");
  }
  if (!res.ok) throw new HttpError(res.status, await readError(res));
  try {
    return (await res.json()) as T;
  } catch {
    throw new Error("Can't reach the server.");
  }
}
