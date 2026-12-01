import type { MeResponse, MemberSummary, Role } from "@ttapp/shared";

// Who may open the members screen. This mirrors the backend (members.manage in
// backend/src/common/permissions.ts: officers, and admins who inherit it). It only decides
// what to show; the backend is what actually refuses everyone else.
export function canManageMembers(roles: Role[]): boolean {
  return roles.includes("officer") || roles.includes("admin");
}

// A Potential New Member is not initiated yet. They hold only the "pnm" role (never "member"),
// so the app shows them a limited view. It only decides what to show; the backend refuses
// everything outside their short list of actions.
export function isPotentialNewMember(roles: Role[]): boolean {
  return roles.includes("pnm");
}

// Mirrors the removal rules in DELETE /api/members/:id: nobody removes themselves, officers
// remove plain members only, and removing an officer, president or admin takes an admin.
// It only decides whether to show the Remove button; the backend enforces the rules.
export function canRemoveMember(
  viewer: MeResponse,
  target: MemberSummary,
): boolean {
  if (target.email === viewer.email) return false;
  // "pnm" is not an officer-level role: officers can remove a Potential New Member.
  const holdsRole = target.roles.some(
    (role) => role !== "member" && role !== "pnm",
  );
  return holdsRole
    ? viewer.roles.includes("admin")
    : canManageMembers(viewer.roles);
}
