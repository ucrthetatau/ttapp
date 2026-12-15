// "Make my tracker": the chapter's Google account copies the master template, shares the copy
// with the member by email (as an editor) and with the app's robot (so the app can read it), and
// the app connects it. The chapter account owns the copy, so the member does no sharing at all.
import {
  GoogleError,
  googleDrive,
  serviceAccountEmail,
} from "../dashboard/google.ts";
import { listTabs } from "../dashboard/sheets.ts";

/** The master template's file ID, taken from INTERNSHIP_TEMPLATE_URL. Null if not set up. */
export function templateId(): string | null {
  const url = process.env.INTERNSHIP_TEMPLATE_URL ?? "";
  return (
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(
      url,
    )?.[1] ?? null
  );
}

/** Removes a sheet the app made. Best effort: a failure is logged, never thrown. */
export async function deleteOwnedSheet(sheetId: string): Promise<void> {
  try {
    await googleDrive("DELETE", `/files/${encodeURIComponent(sheetId)}`);
  } catch (error) {
    console.error(
      "Internships: could not delete a tracker sheet:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}

/** Moves a sheet the app made to the member's trash (recoverable for 30 days). Never throws. */
export async function trashOwnedSheet(sheetId: string): Promise<void> {
  try {
    await googleDrive("PATCH", `/files/${encodeURIComponent(sheetId)}`, {
      trashed: true,
    });
  } catch (error) {
    console.error(
      "Internships: could not trash a tracker sheet:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}

/**
 * Copies the template, shares the copy with the member (an editor, told by email) and with the
 * robot (a viewer, no email), and returns the new file's ID and first tab. If anything after
 * the copy fails, the copy is deleted so nothing is left behind.
 */
export async function makeTrackerSheet(
  memberEmail: string,
  memberName: string | null,
): Promise<{ sheetId: string; gid: number }> {
  const source = templateId();
  const robot = serviceAccountEmail();
  if (!source || !robot) {
    throw new GoogleError(
      "The tracker template isn't set up on this server yet",
      "not_set_up",
    );
  }
  const copy = (await googleDrive("POST", `/files/${source}/copy`, {
    name: `Internship Tracker${memberName ? ` - ${memberName}` : ""}`,
  })) as { id?: string };
  if (!copy.id)
    throw new GoogleError("Google had a problem. Try again", "failed");

  try {
    const message = encodeURIComponent(
      "Your internship tracker for the chapter app. Add a row for each job you apply to.",
    );
    // The robot first, quietly: the app reads the sheet as the robot.
    await googleDrive(
      "POST",
      `/files/${copy.id}/permissions?sendNotificationEmail=false`,
      {
        type: "user",
        role: "reader",
        emailAddress: robot,
      },
    );
    await googleDrive(
      "POST",
      `/files/${copy.id}/permissions?sendNotificationEmail=true&emailMessage=${message}`,
      { type: "user", role: "writer", emailAddress: memberEmail },
    );
    const tabs = await listTabs(copy.id);
    if (tabs.length === 0)
      throw new GoogleError("The template has no tab", "not_set_up");
    return { sheetId: copy.id, gid: tabs[0].gid };
  } catch (error) {
    await deleteOwnedSheet(copy.id);
    throw error;
  }
}
