// A Potential New Member (role "pnm") is someone added to the app who is not yet initiated.
// Brothers never hold the role, and a Potential New Member never holds "member", so anything
// that counts or notifies "the chapter" has to leave them out on purpose. This is that rule as
// a database condition, once, for every query on the members table that needs it (who can
// vote, who gets a post notification, who owes dues, how many are present).
import { sql } from "drizzle-orm";
import { memberRoles, members, roles } from "./db/schema.ts";

export const notPotentialNewMember = sql`not exists (
  select 1 from ${memberRoles}
  join ${roles} on ${roles.id} = ${memberRoles.roleId}
  where ${memberRoles.memberId} = ${members.id} and ${roles.name} = 'pnm'
)`;
