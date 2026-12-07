import { useEffect, type ReactNode } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { DataProvider, useData } from "./lib/data";
import { PrefsProvider } from "./lib/prefs";
import { Layout } from "./components/Layout";
import { EvidenceProvider } from "./components/evidence";
import { ToastProvider } from "./components/ui";
import { HomePage } from "./pages/Home";
import { SearchPage } from "./pages/Search";
import { DrugPage } from "./pages/Drug";
import { OptionPage } from "./pages/Option";
import { TrialPage } from "./pages/Trial";
import { ComparePage } from "./pages/Compare";
import { PatientPage } from "./pages/Patient";
import { ReviewPage } from "./pages/Review";
import { DataPage } from "./pages/DataConsole";
import { CommunityPage } from "./pages/Community";
import { SettingsPage } from "./pages/Settings";
import { AboutPage } from "./pages/About";
import { NotFound } from "./pages/NotFound";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function WithPrefs({ children }: { children: ReactNode }) {
  const { app } = useData();
  return <PrefsProvider seedHistory={app.user.history}>{children}</PrefsProvider>;
}

export function App() {
  return (
    <DataProvider>
      <WithPrefs>
        <ToastProvider>
          <EvidenceProvider>
            <ScrollToTop />
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/drug/:id" element={<DrugPage />} />
                <Route path="/option/:id" element={<OptionPage />} />
                <Route path="/trial/:id" element={<TrialPage />} />
                <Route path="/compare/alk-inhibitors" element={<ComparePage />} />
                <Route path="/patients/mom" element={<PatientPage />} />
                <Route path="/patients/mom/review/:dp" element={<ReviewPage />} />
                <Route path="/data" element={<DataPage />} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Layout>
          </EvidenceProvider>
        </ToastProvider>
      </WithPrefs>
    </DataProvider>
  );
}
