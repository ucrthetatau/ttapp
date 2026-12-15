import { useCallback, useState } from "react";
import { Outlet } from "react-router";
import { useAuth } from "../auth/auth.ts";
import { canManageDashboard } from "../dashboard/access.ts";
import RemindersDialog from "../dashboard/setup/RemindersDialog.tsx";
import TrackerNotice, {
  trackerNoticeSeen,
} from "../internships/TrackerNotice.tsx";
import { canManageMembers, isPotentialNewMember } from "../members/access.ts";
import { forgetThisDevice } from "../push/push.ts";
import PushBanner from "../push/PushBanner.tsx";
import PushProvider from "../push/PushProvider.tsx";
import { BellIcon, LinkIcon, MenuIcon, UsersIcon } from "./icons.tsx";
import SideMenu from "./SideMenu.tsx";
import type { MenuItem } from "./SideMenu.tsx";
import TabBar from "./TabBar.tsx";

// The frame around every screen that needs a signed-in member: the current screen, a small
// floating menu button in the top-right corner, the tab bar along the bottom, and the side
// menu (which slides in from the right and also holds Sign out). There is no top bar: each
// page's title sits level with the menu button instead, so the screen starts higher up.
export default function Layout() {
  const auth = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  async function handleSignOut() {
    setSigningOut(true);
    setFailed(false);
    // First, while the session still works: stop notifications on this device, so a signed-out
    // phone does not keep buzzing about chapter business. It never blocks the sign-out.
    await forgetThisDevice();
    const ok = await auth.signOut();
    // On success the app redirects to /sign-in, so only a failure needs the button back.
    if (!ok) {
      setFailed(true);
      setSigningOut(false);
    }
  }

  // The links in the side menu. Only officers and admins have any for now; everyone still
  // gets the menu, because the notifications switch and Sign out live at the bottom of it.
  const menuItems: MenuItem[] = [];
  if (auth.status === "signedIn" && canManageMembers(auth.me.roles)) {
    menuItems.push({ to: "/admin/members", label: "Admin", Icon: UsersIcon });
    menuItems.push({
      to: "/admin/dashboard",
      label: "Dashboard setup",
      Icon: LinkIcon,
    });
  }
  const canRemind =
    auth.status === "signedIn" && canManageDashboard(auth.me.roles);
  if (canRemind) {
    menuItems.push({
      label: "Dues reminder",
      Icon: BellIcon,
      onSelect: () => setRemindersOpen(true),
    });
  }

  // Brothers see the "tracker emailed" pop-up once; Potential New Members have no tracker.
  const showTrackerNotice =
    auth.status === "signedIn" &&
    !isPotentialNewMember(auth.me.roles) &&
    !trackerNoticeSeen(auth.me.email);

  return (
    <PushProvider>
      {/* The bottom padding keeps the end of every screen clear of the floating tab bar (about
          68px tall, floating 12px above the bottom edge). */}
      <div className="pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          // Fixed, so the menu is always one tap away. 44px is a comfortable thumb target;
          // right-4 lines it up with the page's own 16px side margin. z-20 keeps it under the
          // menu panel (z-30 and z-40) and the pop-ups.
          className="glass fixed top-3 right-4 z-20 flex h-11 w-11 items-center justify-center rounded-full text-gold-400 transition-transform duration-150 active:scale-[0.97]"
        >
          <MenuIcon />
        </button>
        <PushBanner />
        <Outlet />
      </div>
      <TabBar />
      {showTrackerNotice && auth.status === "signedIn" && (
        <TrackerNotice email={auth.me.email} />
      )}
      {canRemind && (
        <RemindersDialog
          open={remindersOpen}
          onClose={() => setRemindersOpen(false)}
        />
      )}
      <SideMenu
        open={menuOpen}
        onClose={closeMenu}
        items={menuItems}
        onSignOut={() => void handleSignOut()}
        signingOut={signingOut}
        signOutFailed={failed}
      />
    </PushProvider>
  );
}
