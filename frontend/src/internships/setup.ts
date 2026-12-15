// Progress through the setup steps, kept on this phone so the Home card and the Leaderboard
// page agree. Steps 1 and 2 are things the app cannot see happen (copying a sheet, sharing it),
// so the member ticks them; step 3 is done when the sheet connects.
const KEY = "trackerSetup";

export type SetupProgress = { copied: boolean; shared: boolean };

export function readSetup(): SetupProgress {
  try {
    const saved = JSON.parse(
      localStorage.getItem(KEY) ?? "{}",
    ) as Partial<SetupProgress>;
    return { copied: saved.copied === true, shared: saved.shared === true };
  } catch {
    return { copied: false, shared: false };
  }
}

export function saveSetup(progress: SetupProgress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage can be blocked; the steps simply don't stay ticked.
  }
}
