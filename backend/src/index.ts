import cookieParser from "cookie-parser";
import express from "express";
import { healthRouter } from "./common/health.ts";
import { assertVotePrivacy } from "./common/permissions.ts";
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

assertVotePrivacy();

const app = express();
app.use(cookieParser());
// Featured takes pictures (as base64 text), which are bigger than the default 100 KB limit, so
// it gets its own larger limit. It must come before the general parser below, which would turn
// those requests away; a body already read is skipped by the next parser.
app.use("/api/featured", express.json({ limit: "1200kb" }), featuredRouter);
app.use(express.json());

// Each feature folder in src/features/ exports a router that gets mounted here.
app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/drive-links", driveLinksRouter);
app.use("/api/gym", gymRouter);
app.use("/api/internships", internshipsRouter);
app.use("/api/jobs", jobsRouter);
app.use("/api/members", membersRouter);
app.use("/api/posts", postsRouter);
app.use("/api/push", pushRouter);
app.use("/api/study-rooms", studyRoomsRouter);
app.use("/api/votes", votesRouter);

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Backend running on http://localhost:${port}`);
});
