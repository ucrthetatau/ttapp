CREATE TABLE "internship_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"applied_on" date NOT NULL,
	"assessment_on" date,
	"interview_on" date,
	"offer_on" date
);
--> statement-breakpoint
ALTER TABLE "internship_applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "internship_offer_shouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"offers_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "internship_offer_shouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "internship_trackers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"sheet_id" text NOT NULL,
	"sheet_gid" integer NOT NULL,
	"weekly_goal" integer DEFAULT 3 NOT NULL,
	"last_synced_at" timestamp with time zone,
	"last_error" text,
	"skipped" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "internship_trackers_one_per_member" UNIQUE("member_id"),
	CONSTRAINT "internship_trackers_goal" CHECK ("internship_trackers"."weekly_goal" between 1 and 25)
);
--> statement-breakpoint
ALTER TABLE "internship_trackers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "internship_applications" ADD CONSTRAINT "internship_applications_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internship_offer_shouts" ADD CONSTRAINT "internship_offer_shouts_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internship_trackers" ADD CONSTRAINT "internship_trackers_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internship_applications_by_member" ON "internship_applications" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "internship_offer_shouts_by_time" ON "internship_offer_shouts" USING btree ("created_at");