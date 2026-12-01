ALTER TABLE "dashboard_sources" ADD COLUMN "audience" text DEFAULT 'brothers' NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_sources" ADD CONSTRAINT "dashboard_sources_audience" CHECK ("dashboard_sources"."audience" in ('brothers', 'pnm', 'everyone'));
--> statement-breakpoint
-- The Potential New Member role (pnm). Brothers never hold it; see docs/potential-new-member-role-design.md.
INSERT INTO "roles" ("name") VALUES ('pnm') ON CONFLICT ("name") DO NOTHING;
