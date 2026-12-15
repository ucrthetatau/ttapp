CREATE TABLE "internship_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "internship_activity_count" CHECK ("internship_activity"."count" > 0)
);
--> statement-breakpoint
ALTER TABLE "internship_activity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "internship_trackers" ADD COLUMN "show_in_feed" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "internship_activity" ADD CONSTRAINT "internship_activity_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internship_activity_by_time" ON "internship_activity" USING btree ("created_at");