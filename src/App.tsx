import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { DataProvider, useData } from "./lib/data";
import { PrefsProvider } from "./lib/prefs";
import { PatientsProvider } from "./lib/patients";
import { Shell, SHOW_ADMIN } from "./components/Shell";
import { EvidenceProvider } from "./components/evidence";
import { ToastProvider } from "./components/ui";
import { HomePage } from "./pages/Home";
import { SearchPage } from "./pages/Search";
import { DrugPage } from "./pages/Drug";
import { OptionPage } from "./pages/Option";
import { TrialPage } from "./pages/Trial";
import { ComparePage } from "./pages/Compare";
import { EditPatientPage, NewPatientPage, PatientPage, PatientsPage } from "./pages/Patients";
import { ReviewPage } from "./pages/Review";
import { DataPage } from "./pages/DataConsole";
import { CommunityPage, PostPage } from "./pages/Community";
import { SettingsPage } from "./pages/Settings";
import { NotFound } from "./pages/NotFound";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!window.location.hash.includes("#", 1)) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function WithState({ children }: { children: ReactNode }) {
  const { app, vault } = useData();
  return (
    <PrefsProvider seedHistory={app.user.history}>
      <PatientsProvider seed={vault}>{children}</PatientsProvider>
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
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/drug/:id" element={<DrugPage />} />
                <Route path="/option/:id" element={<OptionPage />} />
                <Route path="/trial/:id" element={<TrialPage />} />
                <Route path="/compare/alk-inhibitors" element={<ComparePage />} />
                <Route path="/patients" element={<PatientsPage />} />
                <Route path="/patients/new" element={<NewPatientPage />} />
                <Route path="/patients/:id" element={<PatientPage />} />
                <Route path="/patients/:id/edit" element={<EditPatientPage />} />
                <Route path="/patients/:id/review/:dp" element={<ReviewPage />} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/community/:id" element={<PostPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                {SHOW_ADMIN && <Route path="/admin/data" element={<DataPage />} />}
                <Route path="/about" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Shell>
          </EvidenceProvider>
        </ToastProvider>
      </WithState>
    </DataProvider>
  );
}
