ALTER TABLE "featured_items" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "featured_items" f SET "position" = r.n FROM (SELECT id, row_number() OVER (ORDER BY created_at) AS n FROM "featured_items") r WHERE f.id = r.id;
