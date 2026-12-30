CREATE TABLE "dues_payment" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"cashtag" text NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dues_payment_one_row" CHECK ("dues_payment"."id" = 1),
	CONSTRAINT "dues_payment_cashtag" CHECK ("dues_payment"."cashtag" ~ '^[A-Za-z0-9_-]{1,20}$' and "dues_payment"."cashtag" ~ '[A-Za-z]')
);
--> statement-breakpoint
ALTER TABLE "dues_payment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dues_payment" ADD CONSTRAINT "dues_payment_updated_by_members_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;