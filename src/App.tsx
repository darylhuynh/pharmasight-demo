import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { DataProvider, Loading, NeedsData, useData } from "./lib/data";
import { PrefsProvider } from "./lib/prefs";
import { PatientsProvider } from "./lib/patients";
import { Shell, SHOW_ADMIN } from "./components/Shell";
import { EvidenceProvider } from "./components/evidence";
import { ToastProvider } from "./components/ui";
import { HomePage } from "./pages/Home";
import type { LazyKey } from "./lib/types";

// Heavier pages load as separate chunks the first time they open.
const SearchPage = lazy(() => import("./pages/Search").then((m) => ({ default: m.SearchPage })));
const DrugPage = lazy(() => import("./pages/Drug").then((m) => ({ default: m.DrugPage })));
const OptionPage = lazy(() => import("./pages/Option").then((m) => ({ default: m.OptionPage })));
const ApprovedPage = lazy(() => import("./pages/Approved").then((m) => ({ default: m.ApprovedPage })));
const TrialPage = lazy(() => import("./pages/Trial").then((m) => ({ default: m.TrialPage })));
const SettingsPage = lazy(() => import("./pages/Settings").then((m) => ({ default: m.SettingsPage })));
const ComparePage = lazy(() => import("./pages/Compare").then((m) => ({ default: m.ComparePage })));
const PatientsPage = lazy(() => import("./pages/Patients").then((m) => ({ default: m.PatientsPage })));
const NewPatientPage = lazy(() => import("./pages/Patients").then((m) => ({ default: m.NewPatientPage })));
const PatientPage = lazy(() => import("./pages/Patients").then((m) => ({ default: m.PatientPage })));
const EditPatientPage = lazy(() => import("./pages/Patients").then((m) => ({ default: m.EditPatientPage })));
const ReviewPage = lazy(() => import("./pages/Review").then((m) => ({ default: m.ReviewPage })));
const DataPage = lazy(() => import("./pages/DataConsole").then((m) => ({ default: m.DataPage })));
const CommunityPage = lazy(() => import("./pages/Community").then((m) => ({ default: m.CommunityPage })));
const PostPage = lazy(() => import("./pages/Community").then((m) => ({ default: m.PostPage })));
const HowWeCheckPage = lazy(() => import("./pages/HowWeCheck").then((m) => ({ default: m.HowWeCheckPage })));

const VAULT: LazyKey[] = ["vault"];
const VAULT_REVIEWS: LazyKey[] = ["vault", "reviews"];
const ADMIN: LazyKey[] = ["sources", "ingestion", "conflicts"];
const CHECKS: LazyKey[] = ["sources", "conflicts"];

// A patient search waits for the vault so it starts from the profile, not from an empty query.
function SearchRoute() {
  const [params] = useSearchParams();
  return params.get("patient") ? (
    <NeedsData keys={VAULT}>
      <SearchPage />
    </NeedsData>
  ) : (
    <SearchPage />
  );
}
import { NotFound } from "./pages/NotFound";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!window.location.hash.includes("#", 1)) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function WithState({ children }: { children: ReactNode }) {
  const { app } = useData();
  return (
    <PrefsProvider seedHistory={app.user.history}>
      <PatientsProvider>{children}</PatientsProvider>
    </PrefsProvider>
  );
}

export function App() {
  return (
    <DataProvider>
      <WithState>
        <ToastProvider>
          <EvidenceProvider>
            <ScrollToTop />
            <Shell>
              <Suspense fallback={<Loading full={false} label="Loading…" />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/search" element={<SearchRoute />} />
                <Route path="/drug/:id" element={<DrugPage />} />
                <Route path="/option/:id" element={<OptionPage />} />
                <Route path="/approved/:id" element={<ApprovedPage />} />
                <Route path="/trial/:id" element={<TrialPage />} />
                <Route path="/compare/alk-inhibitors" element={<ComparePage />} />
                <Route path="/patients" element={<NeedsData keys={VAULT}><PatientsPage /></NeedsData>} />
                <Route path="/patients/new" element={<NeedsData keys={VAULT}><NewPatientPage /></NeedsData>} />
                <Route path="/patients/:id" element={<NeedsData keys={VAULT_REVIEWS}><PatientPage /></NeedsData>} />
                <Route path="/patients/:id/edit" element={<NeedsData keys={VAULT}><EditPatientPage /></NeedsData>} />
                <Route path="/patients/:id/review/:dp" element={<NeedsData keys={VAULT_REVIEWS}><ReviewPage /></NeedsData>} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/community/:id" element={<PostPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/how-we-check" element={<NeedsData keys={CHECKS}><HowWeCheckPage /></NeedsData>} />
                {SHOW_ADMIN && <Route path="/admin/data" element={<NeedsData keys={ADMIN}><DataPage /></NeedsData>} />}
                <Route path="/about" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
            </Shell>
          </EvidenceProvider>
        </ToastProvider>
      </WithState>
    </DataProvider>
  );
}
