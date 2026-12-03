import { Router } from "express";
import { requireLogin } from "../../common/auth.ts";
import { requirePermission } from "../../common/permissions.ts";
import { getBusyStatus } from "./busyStatus.ts";

export const gymRouter = Router();

// GET /api/gym/busy: the busy status (SRC-South's Weights and Cardio rooms). Shared by every
// member, reused for a minute. Reads a public feed; no member's SRC login is involved.
gymRouter.get(
  "/busy",
  requireLogin,
  requirePermission("gym.use"),
  async (_req, res) => {
    res.json(await getBusyStatus());
  },
);
