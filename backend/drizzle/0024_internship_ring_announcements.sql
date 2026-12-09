CREATE TABLE "internship_ring_announcements" (
	"week_start" date PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "internship_ring_announcements" ENABLE ROW LEVEL SECURITY;