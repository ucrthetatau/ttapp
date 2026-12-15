CREATE TABLE "scheduled_sends" (
	"key" text PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scheduled_sends" ENABLE ROW LEVEL SECURITY;