import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { DataProvider, Loading, NeedsData, useData } from "./lib/data";
import { PrefsProvider } from "./lib/prefs";
import { PatientsProvider } from "./lib/patients";
import { Shell, SHOW_ADMIN } from "./components/Shell";
import { EvidenceProvider } from "./components/evidence";
import { ToastProvider } from "./components/ui";
import { HomePage } from "./pages/Home";
import type { LazyKey } from "./lib/types";

// Heavier pages load as separate chunks the first time they open. Chunk names change with every build and a deploy
// removes the old ones, so a tab opened before a deploy can ask for a chunk that no longer exists; it then reloads once to
// get the current build instead of going blank.
const RELOADED_AT = "pharmasight-chunk-reload";
function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(
    (): Promise<{ default: T }> =>
      load().catch((err) => {
        const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
        if (Date.now() - last < 10_000) throw err;
        sessionStorage.setItem(RELOADED_AT, String(Date.now()));
        window.location.reload();
        return new Promise<never>(() => {});
      }),
  );
}
const SearchPage = lazyPage(() => import("./pages/Search").then((m) => ({ default: m.SearchPage })));
const DrugPage = lazyPage(() => import("./pages/Drug").then((m) => ({ default: m.DrugPage })));
const OptionPage = lazyPage(() => import("./pages/Option").then((m) => ({ default: m.OptionPage })));
const ApprovedPage = lazyPage(() => import("./pages/Approved").then((m) => ({ default: m.ApprovedPage })));
const TrialPage = lazyPage(() => import("./pages/Trial").then((m) => ({ default: m.TrialPage })));
const SettingsPage = lazyPage(() => import("./pages/Settings").then((m) => ({ default: m.SettingsPage })));
const ComparePage = lazyPage(() => import("./pages/Compare").then((m) => ({ default: m.ComparePage })));
const PatientsPage = lazyPage(() => import("./pages/Patients").then((m) => ({ default: m.PatientsPage })));
const NewPatientPage = lazyPage(() => import("./pages/Patients").then((m) => ({ default: m.NewPatientPage })));
const PatientPage = lazyPage(() => import("./pages/Patients").then((m) => ({ default: m.PatientPage })));
const EditPatientPage = lazyPage(() => import("./pages/Patients").then((m) => ({ default: m.EditPatientPage })));
const ReviewPage = lazyPage(() => import("./pages/Review").then((m) => ({ default: m.ReviewPage })));
const DataPage = lazyPage(() => import("./pages/DataConsole").then((m) => ({ default: m.DataPage })));
const CommunityPage = lazyPage(() => import("./pages/Community").then((m) => ({ default: m.CommunityPage })));
const PostPage = lazyPage(() => import("./pages/Community").then((m) => ({ default: m.PostPage })));
const SavedPage = lazyPage(() => import("./pages/Saved").then((m) => ({ default: m.SavedPage })));
const HowWeCheckPage = lazyPage(() => import("./pages/HowWeCheck").then((m) => ({ default: m.HowWeCheckPage })));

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
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/compare/alk-inhibitors" element={<Navigate to="/compare?drugs=alectinib,lorlatinib" replace />} />
                <Route path="/patients" element={<NeedsData keys={VAULT}><PatientsPage /></NeedsData>} />
                <Route path="/patients/new" element={<NeedsData keys={VAULT}><NewPatientPage /></NeedsData>} />
                <Route path="/patients/:id" element={<NeedsData keys={VAULT_REVIEWS}><PatientPage /></NeedsData>} />
                <Route path="/patients/:id/edit" element={<NeedsData keys={VAULT}><EditPatientPage /></NeedsData>} />
                <Route path="/patients/:id/review/:dp" element={<NeedsData keys={VAULT_REVIEWS}><ReviewPage /></NeedsData>} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/community/:id" element={<PostPage />} />
                <Route path="/saved" element={<SavedPage />} />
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
