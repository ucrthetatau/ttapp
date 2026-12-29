// The Express app, without starting it. index.ts starts it; the tests in backend/test/ use it
// directly, so they exercise the same routes as the live backend.
import cookieParser from "cookie-parser";
import express from "express";
import type { Router } from "express";
import { healthRouter } from "./common/health.ts";
import { authRouter } from "./features/auth/routes.ts";
import { dashboardRouter } from "./features/dashboard/routes.ts";
import { driveLinksRouter } from "./features/drive-links/routes.ts";
import { gymRouter } from "./features/gym/routes.ts";
import { featuredRouter } from "./features/featured/routes.ts";
import { internshipsRouter } from "./features/internships/routes.ts";
import { jobsRouter } from "./features/jobs/routes.ts";
import { membersRouter } from "./features/members/routes.ts";
import { postsRouter } from "./features/posts/routes.ts";
import { pushRouter } from "./features/push/routes.ts";
import { studyRoomsRouter } from "./features/study-rooms/routes.ts";
import { votesRouter } from "./features/votes/routes.ts";

// Each feature folder in src/features/ exports a router; add a new one here. This is a list
// (not separate app.use lines) so a test can walk every route and check that it needs a login.
export const apiRouters: Record<string, Router> = {
  "/api/featured": featuredRouter,
  "/api/health": healthRouter,
  "/api/auth": authRouter,
  "/api/dashboard": dashboardRouter,
  "/api/drive-links": driveLinksRouter,
  "/api/gym": gymRouter,
  "/api/internships": internshipsRouter,
  "/api/jobs": jobsRouter,
  "/api/members": membersRouter,
  "/api/posts": postsRouter,
  "/api/push": pushRouter,
  "/api/study-rooms": studyRoomsRouter,
  "/api/votes": votesRouter,
};

export const app = express();
app.use(cookieParser());
// Featured takes pictures (as base64 text), which are bigger than the default 100 KB limit, so
// it gets its own larger limit. It must come before the general parser below, which would turn
// those requests away; a body already read is skipped by the next parser.
app.use("/api/featured", express.json({ limit: "1200kb" }));
app.use(express.json());

for (const [path, router] of Object.entries(apiRouters)) app.use(path, router);
