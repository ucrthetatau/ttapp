import type { GymPassResponse } from "@ttapp/shared";
import { Router } from "express";
import { z } from "zod";
import { requireLogin } from "../../common/auth.ts";
import { requirePermission } from "../../common/permissions.ts";
import { encryptSecret } from "../../common/crypto.ts";
import { validateBody } from "../../common/validate.ts";
import { getBusyStatus } from "./busyStatus.ts";
import {
  getGymPass,
  removeGymCredentials,
  saveGymCredentials,
} from "./gymPass.ts";

export const gymRouter = Router();

// GET /api/gym/busy: the busy status (SRC-South's Weights and Cardio rooms). Shared by every
// member, reused for a minute. See docs/gym-busy-status-design.md.
gymRouter.get(
  "/busy",
  requireLogin,
  requirePermission("gym.use"),
  async (_req, res) => {
    res.json(await getBusyStatus());
  },
);

// GET /api/gym/pass: this member's current gym barcode, signing in to the SRC system on
// their behalf as needed. See docs/gym-features-design.md -- this is a reverse-engineered,
// unofficial integration, so a "failed" status is expected sometimes, not a bug.
gymRouter.get(
  "/pass",
  requireLogin,
  requirePermission("gym.use"),
  async (req, res) => {
    const result = await getGymPass(req.auth!.member.id);
    const response: GymPassResponse =
      result.status === "ready"
        ? {
            status: "ready",
            barcode: result.barcode,
            username: result.username,
          }
        : result.status === "not_connected"
          ? { status: "not_connected" }
          : { status: "failed", reason: result.reason };
    res.json(response);
  },
);

const connectBody = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});

// POST /api/gym/connect: save (or replace) this member's own SRC username/password. The
// password is encrypted before it is stored; nothing here ever logs it.
gymRouter.post(
  "/connect",
  requireLogin,
  requirePermission("gym.use"),
  validateBody(connectBody),
  async (req, res) => {
    const { username, password } = req.body as z.infer<typeof connectBody>;
    await saveGymCredentials(
      req.auth!.member.id,
      username,
      encryptSecret(password),
    );
    res.status(204).end();
  },
);

// DELETE /api/gym/connect: forget this member's saved SRC sign-in.
gymRouter.delete(
  "/connect",
  requireLogin,
  requirePermission("gym.use"),
  async (req, res) => {
    await removeGymCredentials(req.auth!.member.id);
    res.status(204).end();
  },
);
