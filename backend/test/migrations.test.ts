// setup.ts runs every migration on an empty database, so this file only checks the outcome.
import { sql } from "./setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

test("the roles the code relies on are in the database", async () => {
  const rows = await sql`select name from roles order by name`;
  assert.deepEqual(
    rows.map((r) => r.name),
    ["admin", "member", "officer", "pnm", "president"],
  );
});

// Without this, Supabase's public web API could read the table (see schema.ts).
test("every table has Row Level Security on", async () => {
  const rows = await sql`
    select tablename from pg_tables
    where schemaname = 'public' and not rowsecurity`;
  assert.deepEqual(
    rows.map((r) => r.tablename),
    [],
  );
});
