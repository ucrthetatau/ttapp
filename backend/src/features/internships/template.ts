// "Make my tracker": the chapter's robot account copies the master template, shares the copy
// with the member by email, and the app connects it for them. The robot owns the copy (so there
// is no "share it with the app" step), and the member can edit it.
import { GoogleError, googleDrive } from "../dashboard/google.ts";
import { listTabs } from "../dashboard/sheets.ts";

/** The master template's file ID, taken from INTERNSHIP_TEMPLATE_URL. Null if not set up. */
export function templateId(): string | null {
  const url = process.env.INTERNSHIP_TEMPLATE_URL ?? "";
  return /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(url)?.[1] ?? null;
}

/**
 * The shared drive the copies are made in (INTERNSHIP_DRIVE_ID). Google does not let a robot
 * account own files in its own Drive, but a file in a shared drive belongs to the drive, so the
 * robot (a Content manager of it) can make them there. Null if not set up.
 */
export function driveId(): string | null {
  const id = (process.env.INTERNSHIP_DRIVE_ID ?? "").trim();
  return /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null;
}

/** Removes a sheet the robot made. Best effort: a failure is logged, never thrown. */
export async function deleteOwnedSheet(sheetId: string): Promise<void> {
  try {
    await googleDrive("DELETE", `/files/${encodeURIComponent(sheetId)}?supportsAllDrives=true`);
  } catch (error) {
    console.error(
      "Internships: could not delete a tracker sheet:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}

/**
 * Copies the template and shares the copy with the member as an editor. Returns the new file's
 * ID and its first tab. If the sharing fails, the copy is deleted so nothing is left behind.
 */
export async function makeTrackerSheet(
  memberEmail: string,
  memberName: string | null,
): Promise<{ sheetId: string; gid: number }> {
  const source = templateId();
  const drive = driveId();
  if (!source || !drive) {
    throw new GoogleError("The tracker template isn't set up on this server yet", "not_set_up");
  }
  const copy = (await googleDrive("POST", `/files/${source}/copy?supportsAllDrives=true`, {
    name: `Internship Tracker${memberName ? ` - ${memberName}` : ""}`,
    parents: [drive],
  })) as { id?: string };
  if (!copy.id) throw new GoogleError("Google had a problem. Try again", "failed");

  try {
    await googleDrive(
      "POST",
      `/files/${copy.id}/permissions?supportsAllDrives=true&sendNotificationEmail=true&emailMessage=${encodeURIComponent(
        "Your internship tracker for the chapter app. Add a row for each job you apply to.",
      )}`,
      { type: "user", role: "writer", emailAddress: memberEmail },
    );
    const tabs = await listTabs(copy.id);
    if (tabs.length === 0) throw new GoogleError("The template has no tab", "failed");
    return { sheetId: copy.id, gid: tabs[0].gid };
  } catch (error) {
    await deleteOwnedSheet(copy.id);
    throw error;
  }
}
