import type { MeResponse, MemberSummary } from "@ttapp/shared";
import { useState } from "react";
import { useAuth } from "../auth/auth.ts";
import Avatar from "../components/Avatar.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { ListSkeleton } from "../components/Skeleton.tsx";
import { canManageMembers, canRemoveMember } from "../members/access.ts";
import AddMemberForm from "../members/AddMemberForm.tsx";
import BulkAddMembersForm from "../members/BulkAddMembersForm.tsx";
import NotificationPromptCard from "../members/NotificationPromptCard.tsx";
import {
  addMember,
  eraseMember,
  grantRole,
  initiateMember,
  removeMember,
  revokeRole,
  setCanVote,
} from "../members/api.ts";
import type { GrantableRole } from "../members/api.ts";
import RoleChips from "../members/RoleChips.tsx";
import { useMembers } from "../members/useMembers.ts";
import { useMembersDoorbell } from "../members/useMembersDoorbell.ts";
import type { MembersState } from "../members/useMembers.ts";

type ActionResult = { ok: true } | { ok: false; message: string };

// The small outlined pills on a member's row. Tall enough to tap (44px).
const smallButton =
  "min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors disabled:opacity-60";

function MemberList({
  state,
  viewer,
  onChanged,
}: {
  state: MembersState;
  viewer: MeResponse;
  onChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === "loading") {
    return <ListSkeleton count={6} label="Loading members" />;
  }
  if (state.status === "error") {
    return (
      <p role="alert" className="px-1 text-bad">
        {state.message}
      </p>
    );
  }

  const isAdmin = viewer.roles.includes("admin");
  const active = state.members.filter((member) => !member.removedAt);
  const removed = state.members.filter((member) => member.removedAt);

  // Runs one remove or restore. Success reloads the list; failure shows the server's message.
  async function run(
    member: MemberSummary,
    action: () => Promise<ActionResult>,
    changesOwnRoles = false,
  ) {
    setBusyId(member.id);
    setError(null);
    const result = await action();
    setBusyId(null);
    if (!result.ok) {
      setError(result.message);
    } else if (changesOwnRoles) {
      // The header and this page were built from the old roles, so start fresh.
      window.location.reload();
    } else {
      onChanged();
    }
  }

  function handleRemove(member: MemberSummary) {
    const label = member.name ?? member.email;
    if (!window.confirm(`Remove ${label}? They'll be signed out right away.`)) {
      return;
    }
    void run(member, () => removeMember(member.id));
  }

  function handleGrant(member: MemberSummary, role: GrantableRole) {
    const isMe = member.email === viewer.email;
    void run(member, () => grantRole(member.id, role), isMe);
  }

  function handleRevoke(member: MemberSummary, role: GrantableRole) {
    const isMe = member.email === viewer.email;
    if (role === "admin") {
      const who = isMe ? "your own" : `${member.name ?? member.email}'s`;
      const warning = isMe ? " You will lose admin access." : "";
      if (!window.confirm(`Remove ${who} admin role?${warning}`)) return;
    }
    void run(member, () => revokeRole(member.id, role), isMe);
  }

  // The switch only reloads the list; the backend decides, and refuses with a message if not.
  function handleCanVote(member: MemberSummary) {
    void run(member, () => setCanVote(member.id, !member.canVote));
  }

  // Initiating takes away the Potential New Member role: they become a brother and get every
  // brother screen. The backend refuses if they already are one.
  function handleInitiate(member: MemberSummary) {
    const label = member.name ?? member.email;
    const ok = window.confirm(
      `Initiate ${label}? They become a brother right away, with access to everything a brother has, including votes.`,
    );
    if (ok) void run(member, () => initiateMember(member.id));
  }

  // Restoring is adding the same email again. The backend brings the person back.
  function handleRestore(member: MemberSummary) {
    void run(member, () => addMember(member.email));
  }

  // Permanent. Their email and name are deleted and can't be brought back.
  function handleErase(member: MemberSummary) {
    const label = member.name ?? member.email;
    const ok = window.confirm(
      `Permanently erase ${label}? Their email and name are deleted and this can't be undone. ` +
        `Anything they posted or voted stays, under "Former member".`,
    );
    if (ok) void run(member, () => eraseMember(member.id));
  }

  return (
    <>
      {error && (
        <p role="alert" className="mb-3 px-1 text-sm text-bad">
          {error}
        </p>
      )}

      {active.length === 0 ? (
        <p className="panel text-ink/70">No members yet.</p>
      ) : (
        <ul className="panel divide-y divide-ink/10 py-2">
          {active.map((member) => (
            <li key={member.id} className="py-4">
              {/* Who, and the Remove button if the backend would allow it. */}
              <div className="flex items-center gap-3.5">
                <Avatar name={member.name ?? member.email} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[18px] leading-snug font-bold text-ink">
                    {member.name ?? member.email}
                  </p>
                  <p className="truncate text-[15px] text-ink/70">
                    {member.name ? member.email : "Hasn't signed in yet"}
                  </p>
                </div>
                {member.roles.includes("pnm") && (
                  <button
                    type="button"
                    onClick={() => handleInitiate(member)}
                    disabled={busyId !== null}
                    className={`${smallButton} shrink-0 border-gold-400 text-gold-400 hover:bg-gold-tint`}
                  >
                    Initiate
                  </button>
                )}
                {canRemoveMember(viewer, member) && (
                  <button
                    type="button"
                    onClick={() => handleRemove(member)}
                    disabled={busyId !== null}
                    className={`${smallButton} shrink-0 border-ink/20 text-bad hover:bg-gold-tint`}
                  >
                    Remove
                  </button>
                )}
              </div>
              {/* Their roles, and whether they can vote, lined up under the name. */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pl-14.5">
                <RoleChips
                  roles={member.roles}
                  editable={isAdmin}
                  busy={busyId !== null}
                  onGrant={(role) => handleGrant(member, role)}
                  onRevoke={(role) => handleRevoke(member, role)}
                />
                {!member.roles.includes("pnm") && (
                  <label className="flex min-h-11 items-center gap-2.5 text-[15px] text-ink/80">
                    <input
                      className="h-5 w-5 accent-gold-400"
                      type="checkbox"
                      checked={member.canVote}
                      onChange={() => handleCanVote(member)}
                      disabled={busyId !== null}
                    />
                    Can vote
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {removed.length > 0 && (
        <details className="mt-6">
          <summary className="flex min-h-11 cursor-pointer items-center px-1 text-[15px] font-semibold text-ink/70">
            Removed ({removed.length})
          </summary>
          <ul className="panel mt-2 divide-y divide-ink/10 py-1">
            {removed.map((member) => (
              <li
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="text-[17px] font-bold text-ink">
                    {member.erased
                      ? "Former member"
                      : (member.name ?? member.email)}
                  </p>
                  <p className="text-[14px] text-ink/70">
                    {member.erased
                      ? "Personal data erased · "
                      : member.name
                        ? `${member.email} · `
                        : ""}
                    Removed{" "}
                    {member.removedAt &&
                      new Date(member.removedAt).toLocaleDateString()}
                  </p>
                </div>
                {!member.erased && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleRestore(member)}
                      disabled={busyId !== null}
                      className={`${smallButton} border-gold-400 text-gold-400 hover:bg-gold-tint`}
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleErase(member)}
                      disabled={busyId !== null}
                      className={`${smallButton} border-ink/20 text-bad hover:bg-gold-tint`}
                    >
                      Erase
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

// The form and the list share one loaded list. This is its own component so the request
// only goes out for people allowed to see it.
function MembersAdmin({ viewer }: { viewer: MeResponse }) {
  const { state, reload } = useMembers();
  // Other officers' changes show up here by themselves.
  useMembersDoorbell(reload);
  return (
    <>
      <SectionTitle>Add members</SectionTitle>
      <AddMemberForm onChanged={reload} />
      <BulkAddMembersForm onChanged={reload} />
      <SectionTitle>Notifications</SectionTitle>
      <NotificationPromptCard />
      <SectionTitle>All members</SectionTitle>
      <MemberList state={state} viewer={viewer} onChanged={reload} />
    </>
  );
}

// /admin/members: the chapter's member list. Officers and admins only.
export default function MembersPage() {
  const auth = useAuth();
  const me = auth.status === "signedIn" ? auth.me : null;

  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title level with the floating menu button, kept clear of it on the right. */}
      <header className="pr-14 pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Members
        </h1>
      </header>
      {me && canManageMembers(me.roles) ? (
        <MembersAdmin viewer={me} />
      ) : (
        <p className="mt-8 px-1 text-ink/70">
          You don&apos;t have access to this page.
        </p>
      )}
    </main>
  );
}
