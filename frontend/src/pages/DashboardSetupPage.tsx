import type { ReactNode } from "react";
import { useAuth } from "../auth/auth.ts";
import SectionTitle from "../components/SectionTitle.tsx";
import { canManageDashboard } from "../dashboard/access.ts";
import CalendarsCard from "../dashboard/setup/CalendarsCard.tsx";
import DuesPaymentForm from "../dashboard/setup/DuesPaymentForm.tsx";
import SheetSourceCard from "../dashboard/setup/SheetSourceCard.tsx";
import { useSources } from "../dashboard/setup/useSources.ts";
import { LineSkeleton } from "../components/Skeleton.tsx";

// A group of cards under a bold title, so the page reads as a few sections instead of one long
// stack of cards. The cards inside space themselves apart.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <SectionTitle>{title}</SectionTitle>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

// The cards share one loaded list. This is its own component so the request only goes out for
// people allowed to see it.
function SetupCards() {
  const { state, reload } = useSources();
  if (state.status === "loading") {
    return (
      <div className="mt-8">
        <LineSkeleton label="Loading" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <p role="alert" className="mt-8 px-1 text-bad">
        {state.message}
      </p>
    );
  }

  const { sources, serviceAccountEmail } = state.data;
  const dues = sources.find((s) => s.kind === "dues");
  const requirements = sources.find((s) => s.kind === "requirements");
  return (
    <>
      <Section title="Google access">
        <div className="panel text-[15px] text-ink">
          {serviceAccountEmail ? (
            <>
              <p className="text-base font-bold">
                Share each sheet and calendar with:
              </p>
              <p className="mt-1 break-all select-all">{serviceAccountEmail}</p>
              <p className="mt-1 text-ink/70">
                Sheets: Viewer. Calendars: See all event details.
              </p>
            </>
          ) : (
            <p role="alert" className="text-bad">
              Google isn’t set up on the server yet.
            </p>
          )}
        </div>
      </Section>

      <Section title="Sheets">
        {/* The key makes a card start fresh (empty box, new threshold) when its source changes. */}
        <SheetSourceCard
          key={`dues-${dues?.id ?? "none"}`}
          kind="dues"
          source={dues}
          onChanged={reload}
        >
          <DuesPaymentForm />
        </SheetSourceCard>
        <SheetSourceCard
          key={`req-${requirements?.id ?? "none"}`}
          kind="requirements"
          source={requirements}
          onChanged={reload}
        />
      </Section>

      <Section title="Calendars">
        <CalendarsCard
          calendars={sources.filter((s) => s.kind === "calendar")}
          onChanged={reload}
        />
      </Section>
    </>
  );
}

// /admin/dashboard: choose the sheets and calendars the dashboard reads. Officers and admins.
export default function DashboardSetupPage() {
  const auth = useAuth();
  const me = auth.status === "signedIn" ? auth.me : null;
  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title level with the floating menu button, kept clear of it on the right. */}
      <header className="pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Dashboard setup
        </h1>
      </header>
      {me && canManageDashboard(me.roles) ? (
        <SetupCards />
      ) : (
        <p className="mt-8 px-1 text-ink/70">
          You don&apos;t have access to this page.
        </p>
      )}
    </main>
  );
}
