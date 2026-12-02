import type { Role } from "@ttapp/shared";

// Who sees the SRC gym pass. TEMPORARY: admins only, while the sign-in to UCR's login page is
// debugged. Mirrors the backend permission gym.use (backend/src/common/permissions.ts); it only
// decides what to show, and the backend refuses everyone else. To bring the pass back for
// everyone, change this to return true and move gym.use back into the member and Potential New
// Member action lists.
export function canUseGymPass(roles: Role[]): boolean {
  return roles.includes("admin");
}
