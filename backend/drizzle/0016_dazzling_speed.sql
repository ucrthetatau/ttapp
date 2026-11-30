CREATE TABLE "featured_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_by" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"image_data" "bytea",
	"image_type" text,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "featured_items_kind" CHECK ("featured_items"."kind" in ('link', 'image')),
	CONSTRAINT "featured_items_title_length" CHECK (length(trim("featured_items"."title")) between 1 and 80),
	CONSTRAINT "featured_items_https" CHECK ("featured_items"."url" is null or "featured_items"."url" like 'https://%'),
	CONSTRAINT "featured_items_image_type" CHECK (("featured_items"."image_data" is null) = ("featured_items"."image_type" is null)),
	CONSTRAINT "featured_items_shape" CHECK ("featured_items"."deleted_at" is not null
        or ("featured_items"."kind" = 'link' and "featured_items"."url" is not null)
        or ("featured_items"."kind" = 'image' and "featured_items"."url" is null and "featured_items"."image_data" is not null))
);
--> statement-breakpoint
ALTER TABLE "featured_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "featured_items" ADD CONSTRAINT "featured_items_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "featured_items_by_member" ON "featured_items" USING btree ("created_by","created_at");