import { STUDY_LIBRARIES } from "@ttapp/shared";
import { Router } from "express";
import { z } from "zod";
import { requireLogin } from "../../common/auth.ts";
import { requirePermission } from "../../common/permissions.ts";
import { LibCalError, getStudyRooms } from "./libcal.ts";

export const studyRoomsRouter = Router();

// The library's local day today, as "YYYY-MM-DD" (the server may run in another time zone).
function libraryToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
  }).format(new Date());
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The grid shows a week; two weeks is allowed so a phone left open past midnight, or one in a
// different time zone, is not refused. This also keeps the number of cached days small.
const MAX_DAYS_AHEAD = 13;

const query = z.object({
  library: z.enum(STUDY_LIBRARIES),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

// GET /api/study-rooms?library=orbach&date=2026-12-01: which rooms are free in each 30-minute
// block that day. Every member can read it. The numbers come from UCR's LibCal (see libcal.ts).
studyRoomsRouter.get(
  "/",
  requireLogin,
  requirePermission("studyRooms.view"),
  async (req, res) => {
    const parsed = query.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Pick a library and a date" });
      return;
    }
    const { library, date } = parsed.data;
    const today = libraryToday();
    if (date < addDays(today, -1) || date > addDays(today, MAX_DAYS_AHEAD)) {
      res.status(400).json({ error: "That day is out of range" });
      return;
    }

    try {
      res.json(await getStudyRooms(library, date));
    } catch (error) {
      if (!(error instanceof LibCalError)) throw error;
      // The library's site is down or changed and there is no earlier copy to show.
      console.error("Study rooms:", error.message);
      res.status(502).json({
        error: "The library's booking site isn't answering right now",
      });
    }
  },
);
