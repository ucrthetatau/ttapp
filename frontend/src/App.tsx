import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "./auth/auth.ts";
import type { AuthState } from "./auth/auth.ts";
import Layout from "./components/Layout.tsx";
import { isPotentialNewMember } from "./members/access.ts";
import HomePage from "./pages/HomePage.tsx";
import { VOTING_ONLY } from "./features.ts";
import DashboardSetupPage from "./pages/DashboardSetupPage.tsx";
import MembersPage from "./pages/MembersPage.tsx";
import LibraryPage from "./pages/LibraryPage.tsx";
import PostsPage from "./pages/PostsPage.tsx";
import SignInPage from "./pages/SignInPage.tsx";
import VotesPage from "./pages/VotesPage.tsx";

// While we don't know yet, or the backend is unreachable, no screen should guess.
function waitingScreen(auth: AuthState): ReactNode {
  if (auth.status === "loading") return <p>Loading…</p>;
  if (auth.status === "error") {
    return <p>Can't reach the server. Try again in a moment.</p>;
  }
  return null;
}

// Wraps a screen that needs a signed-in member. Signed-out visitors go to /sign-in.
function RequireSignIn({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const waiting = waitingScreen(auth);
  if (waiting) return waiting;
  if (auth.status === "signedOut") return <Navigate to="/sign-in" replace />;
  return children;
}

// Screens only a brother may open. A Potential New Member who types the address (or follows an
// old link) lands on Home instead. The backend refuses their requests as well.
function BrotherOnly({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.status === "signedIn" && isPotentialNewMember(auth.me.roles)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

// The sign-in screen is for signed-out visitors only. Someone already signed in goes home.
function SignedOutOnly({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const waiting = waitingScreen(auth);
  if (waiting) return waiting;
  if (auth.status === "signedIn") return <Navigate to="/" replace />;
  return children;
}

// Each screen gets a route here. Feature screens (dashboard) get added as they're built.
export default function App() {
  return (
    <Routes>
      <Route
        element={
          <RequireSignIn>
            <Layout />
          </RequireSignIn>
        }
      >
        {VOTING_ONLY ? (
          <>
            {/* Only voting is shown: the other screens lead to Votes. */}
            <Route path="/" element={<Navigate to="/votes" replace />} />
            <Route path="/posts" element={<Navigate to="/votes" replace />} />
            <Route path="/links" element={<Navigate to="/votes" replace />} />
            <Route
              path="/productivity"
              element={<Navigate to="/votes" replace />}
            />
            <Route path="/library" element={<Navigate to="/votes" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/posts"
              element={
                <BrotherOnly>
                  <PostsPage />
                </BrotherOnly>
              }
            />
            {/* Links is hidden for now: no tab, and its old address leads to Library.
                To bring it back, point this route at <LinksPage /> again and add a tab. */}
            <Route path="/links" element={<Navigate to="/library" replace />} />
            {/* Productivity was renamed to Library; keep the old address working for anyone
                with it bookmarked or still installed from before the rename. */}
            <Route
              path="/productivity"
              element={<Navigate to="/library" replace />}
            />
            <Route path="/library" element={<LibraryPage />} />
          </>
        )}
        <Route
          path="/votes"
          element={
            <BrotherOnly>
              <VotesPage />
            </BrotherOnly>
          }
        />
        <Route path="/admin/members" element={<MembersPage />} />
        <Route path="/admin/dashboard" element={<DashboardSetupPage />} />
      </Route>
      <Route
        path="/sign-in"
        element={
          <SignedOutOnly>
            <SignInPage />
          </SignedOutOnly>
        }
      />
    </Routes>
  );
}
