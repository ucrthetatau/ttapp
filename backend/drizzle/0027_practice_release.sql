-- A rehearsal of the release pipeline: adds a note to the table and touches no data.
COMMENT ON TABLE "members" IS 'Everyone who can sign in. Database changes reach prod through the release pipeline (docs/ship-a-change.md).';
