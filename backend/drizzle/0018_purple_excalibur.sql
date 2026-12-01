CREATE TABLE "gym_credentials" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"encrypted_password" text NOT NULL,
	"last_failure_at" timestamp with time zone,
	"last_failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gym_credentials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gym_credentials" ADD CONSTRAINT "gym_credentials_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;