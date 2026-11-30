import type { DriveLink } from "@ttapp/shared";
import { useState } from "react";
import { useAuth } from "../auth/auth.ts";
import { ChevronRightIcon, LinkIcon } from "../components/icons.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { ListSkeleton } from "../components/Skeleton.tsx";
import { canManageLinks } from "../links/access.ts";
import AddLinkForm from "../links/AddLinkForm.tsx";
import { removeLink } from "../links/api.ts";
import { accountChooserUrl, isGoogleLink } from "../links/googleAccount.ts";
import { useLinks } from "../links/useLinks.ts";
import { useLinksDoorbell } from "../links/useLinksDoorbell.ts";

// Where a link goes, in a few words under its name: "docs.google.com", not the whole address.
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// /links: the chapter's shared links. Everyone can open them; officers and admins can add
// and remove. Whether someone can OPEN a file is decided by Google Drive's sharing settings,
// not by this app.
export default function LinksPage() {
  const auth = useAuth();
  const canManage = auth.status === "signedIn" && canManageLinks(auth.me.roles);
  const { state, reload } = useLinks();
  // Links added or removed by an officer show up here by themselves.
  useLinksDoorbell(reload);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRemove(link: DriveLink) {
    const ok = window.confirm(
      `Remove "${link.label}"? This only removes the link here. It doesn't change who can open the file in Google Drive.`,
    );
    if (!ok) return;
    setBusyId(link.id);
    setError(null);
    const result = await removeLink(link.id);
    setBusyId(null);
    if (result.ok) reload();
    else setError(result.message);
  }

  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title level with the floating menu button, kept clear of it on the right. */}
      <header className="pr-14 pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Links
        </h1>
      </header>

      {canManage && (
        <>
          <SectionTitle>Add a link</SectionTitle>
          <AddLinkForm onChanged={reload} />
          <SectionTitle>All links</SectionTitle>
        </>
      )}
      {!canManage && <div className="mt-6" />}

      {error && (
        <p role="alert" className="mb-3 px-1 text-sm text-bad">
          {error}
        </p>
      )}

      {state.status === "loading" && (
        <ListSkeleton count={4} label="Loading links" />
      )}
      {state.status === "error" && (
        <p role="alert" className="px-1 text-bad">
          {state.message}
        </p>
      )}
      {state.status === "loaded" && state.links.length === 0 && (
        <p className="panel text-ink/70">No links yet.</p>
      )}
      {state.status === "loaded" && state.links.length > 0 && (
        <ul className="panel divide-y divide-ink/10 py-2">
          {state.links.map((link) => {
            const google = isGoogleLink(link.url);
            return (
              <li key={link.id} className="py-2">
                {/* The row is the link. "Another account" is a separate link underneath, since
                    one link cannot sit inside another. */}
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="-mx-3 flex items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-tint text-gold-400"
                  >
                    <LinkIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[18px] leading-snug font-bold text-ink">
                      {link.label}
                    </span>
                    <span className="block truncate text-[15px] text-ink/70">
                      {hostOf(link.url)}
                    </span>
                  </span>
                  <ChevronRightIcon className="h-5 w-5 shrink-0 text-ink/50" />
                </a>
                {(google || canManage) && (
                  <div className="flex items-center justify-between gap-3 pl-13.5">
                    {google ? (
                      <a
                        href={accountChooserUrl(link.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center text-[15px] text-ink/70 underline-offset-2 hover:underline"
                      >
                        Another account
                      </a>
                    ) : (
                      <span />
                    )}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void handleRemove(link)}
                        disabled={busyId !== null}
                        className="min-h-11 rounded-full border border-ink/20 px-4 text-sm font-semibold text-bad transition-colors hover:bg-gold-tint disabled:opacity-60"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 px-1 text-[14px] text-ink/70">
        Can&apos;t open one? Try &quot;Another account&quot; next to a Google
        link.
      </p>
    </main>
  );
}
