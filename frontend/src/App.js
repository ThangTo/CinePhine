import React, { Suspense, lazy, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "contexts/AuthContext";
import { NotificationProvider } from "contexts/NotificationContext";
import { ThemeProvider } from "contexts/ThemeContext";
import { VoiceProvider, useVoice } from "contexts/VoiceContext";
import ErrorBoundary from "components/common/ErrorBoundary";
import LoadingState from "components/common/LoadingState";
import { initUserInteractionListener } from "utils/userInteraction";
import "styles/themes.css";
import "styles/christmas.css";
import "styles/tet.css";
import ProtectedRoute from "./components/general/ProtectedRoute";
import ScrollToTop from "components/common/ScrollToTop";
import SeasonWelcome from "components/common/SeasonWelcome";

const HomePage = lazy(() => import("./pages/HomePage"));
const MovieDetail = lazy(() => import("./pages/MovieDetail"));
const WatchPage = lazy(() => import("./pages/WatchPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const GenrePage = lazy(() => import("./pages/GenrePage"));
const CountryPage = lazy(() => import("./pages/CountryPage"));
const SearchResults = lazy(() => import("./pages/SearchResults"));
const MovieTypePage = lazy(() => import("./pages/MovieTypePage"));
const BrowsePage = lazy(() => import("./pages/BrowsePage"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const PremiumPage = lazy(() => import("./pages/PremiumPage"));
const RechargeCoinPage = lazy(() => import("./pages/RechargeCoinPage"));
const CastDetailPage = lazy(() => import("./pages/CastDetailPage"));
const MainLayout = lazy(() => import("layouts/MainLayout"));
const ThemePreview = process.env.NODE_ENV === "development" ? lazy(() => import("pages/ThemePreview")) : null;
const NotFoundPage = lazy(() => import("./pages/NotFound"));
const GoogleAuthHandler = lazy(() => import("pages/GoogleAuthHandler"));
const GoogleAuthHandlerWrapper = lazy(() => import("components/common/GoogleAuthHandlerWrapper"));
const CursorEffects = lazy(() => import("components/common/CursorEffects"));
const VoiceIndicator = lazy(() => import("components/common/VoiceIndicator"));
const TimiPointer = lazy(() => import("components/common/TimiPointer"));
const TimiOnboarding = lazy(() => import("components/common/TimiOnboarding"));

function RouteLoading() {
  return <LoadingState />;
}

function CursorEffectsSlot({ activeEffectId }) {
  if (!activeEffectId || activeEffectId === "none") return null;

  return (
    <Suspense fallback={null}>
      <CursorEffects activeEffectId={activeEffectId} />
    </Suspense>
  );
}

function VoiceWidgets() {
  const { isEnabled, showOnboarding } = useVoice();

  if (!isEnabled && !showOnboarding) return null;

  return (
    <Suspense fallback={null}>
      {isEnabled && <VoiceIndicator />}
      {isEnabled && <TimiPointer />}
      {showOnboarding && <TimiOnboarding />}
    </Suspense>
  );
}

// Work and sign-in pages open straight away.
const NO_WELCOME = /^\/(admin|auth)(\/|$)/;

function AppInner() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  return (
    <>
      <CursorEffectsSlot activeEffectId={user?.cursorEffectId || "none"} />
      <>
        <ScrollToTop />
        {!NO_WELCOME.test(pathname) && <SeasonWelcome />}
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/auth/google/callback" element={<GoogleAuthHandler />} />
            <Route
              path="/"
              element={
                <GoogleAuthHandlerWrapper>
                  <MainLayout />
                </GoogleAuthHandlerWrapper>
              }
            >
              <Route index element={<HomePage />} />
              {ThemePreview && <Route path="/theme-preview" element={<ThemePreview />} />}
              <Route path="/genre/:slug" element={<GenrePage />} />
              <Route path="/movie/:id" element={<MovieDetail />} />
              <Route path="/cast/:id" element={<CastDetailPage />} />
              <Route path="/country/:slug" element={<CountryPage />} />
              <Route path="/type/:slug" element={<MovieTypePage />} />
              <Route path="/search" element={<SearchResults />} />
              <Route path="/filter" element={<BrowsePage />} />
              <Route path="/watch/:id" element={<WatchPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/premium" element={<PremiumPage />} />
              <Route path="/recharge" element={<RechargeCoinPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route
              path="/admin"
              element={
                <ProtectedRoute requiredRole="admin">
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </Suspense>
      </>
      <VoiceWidgets />
    </>
  );
}

function App() {
  useEffect(() => {
    initUserInteractionListener();
  }, []);

  return (
    <ErrorBoundary>
      <Router>
        <ThemeProvider>
          <AuthProvider>
            <VoiceProvider>
              <NotificationProvider>
                <AppInner />
              </NotificationProvider>
            </VoiceProvider>
          </AuthProvider>
        </ThemeProvider>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
