import { useEffect, useRef } from "react";
import type { ComponentType } from "react";
import { NavLink } from "react-router";
import NotificationSwitch from "../push/NotificationSwitch.tsx";
import Avatar from "./Avatar.tsx";
import { ChevronRightIcon, CloseIcon } from "./icons.tsx";

// A row is either a link to a page (`to`) or a button that runs something (`onSelect`), like
// opening a pop-up that is not a page of its own.
export type MenuItem = {
  label: string;
  Icon: ComponentType<{ className?: string }>;
} & ({ to: string; onSelect?: never } | { onSelect: () => void; to?: never });

// A round icon, the name and an arrow: the same row as the lists on the other screens. The icon's
// circle fills with gold on the page you are on.
function RowContent({
  label,
  Icon,
  current,
}: {
  label: string;
  Icon: ComponentType<{ className?: string }>;
  current: boolean;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
          current ? "bg-gold-400 text-maroon-900" : "bg-gold-tint text-gold-400"
        }`}
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1 text-[17px] font-bold text-ink">
        {label}
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-ink/50" />
    </>
  );
}

const ROW =
  "flex w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition-colors duration-150";

// The panel that slides in from the right when the avatar in the top bar is pressed: the same
// frosted glass as the tab bar. A tap on the dark area, the X, Escape, or any link inside closes
// it. While closed it is "inert", so it can't be tabbed to or read out by a screen reader. Every
// member has this menu: the links are whatever their roles allow (maybe none), and the
// notifications switch and Sign out are at the bottom.
export default function SideMenu({
  open,
  onClose,
  items,
  name,
  email,
<<<<<<< HEAD
  picture,
=======
>>>>>>> origin/main
  onSignOut,
  signingOut,
  signOutFailed,
}: {
  open: boolean;
  onClose: () => void;
  items: MenuItem[];
  name: string | null;
  email: string;
<<<<<<< HEAD
  picture: string | null;
=======
>>>>>>> origin/main
  onSignOut: () => void;
  signingOut: boolean;
  signOutFailed: boolean;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // preventScroll: on iPhone, focusing a button inside the sliding panel can scroll the page.
    closeButton.current?.focus({ preventScroll: true });
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-page/70 transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <nav
        aria-label="Menu"
        inert={!open}
        // More solid than the tab bar (80%, not 55%): this panel holds text and switches, so
        // what scrolls behind it must not show through enough to hurt reading.
        className={`glass fixed inset-y-0 right-0 z-40 flex w-72 flex-col rounded-l-3xl supports-[backdrop-filter]:bg-bar/80 transition-transform duration-300 ease-(--ease-out-strong) motion-reduce:transition-none ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-2">
          {/* Who is signed in: the same round avatar as the top bar, the name and the email. */}
          <div className="flex min-w-0 items-center gap-3">
<<<<<<< HEAD
            <Avatar name={name ?? email} picture={picture} size={48} />
=======
            <Avatar name={name ?? email} size={48} />
>>>>>>> origin/main
            <div className="min-w-0">
              <p className="truncate text-lg leading-tight font-bold text-ink">
                {name ?? email}
              </p>
              {name && (
                <p className="truncate text-[13px] text-muted">{email}</p>
              )}
            </div>
          </div>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="grid h-11 w-11 place-items-center rounded-full text-ink/70 transition-colors hover:bg-gold-tint hover:text-ink"
          >
            <CloseIcon />
          </button>
        </div>
        <ul className="space-y-1 px-3 pt-2">
          {items.map(({ to, onSelect, label, Icon }) => (
            <li key={label}>
              {to !== undefined ? (
                <NavLink
                  to={to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `${ROW} ${
                      isActive
                        ? "bg-gold-tint"
                        : "hover:bg-gold-tint/50 active:bg-gold-tint"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <RowContent label={label} Icon={Icon} current={isActive} />
                  )}
                </NavLink>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelect();
                  }}
                  className={`${ROW} hover:bg-gold-tint/50 active:bg-gold-tint`}
                >
                  <RowContent label={label} Icon={Icon} current={false} />
                </button>
              )}
            </li>
          ))}
        </ul>
        <NotificationSwitch />
        {/* Last, out of the way: a tap here ends the session on this device. */}
        <div className="border-t border-ink/10 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            className="min-h-11 w-full rounded-full bg-gold-tint py-3.5 font-semibold text-ink transition duration-150 hover:brightness-110 active:brightness-125 disabled:opacity-60"
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          {signOutFailed && (
            <p role="alert" className="mt-2 text-center text-sm text-bad">
              Couldn’t sign out. Try again.
            </p>
          )}
        </div>
      </nav>
    </>
  );
}
