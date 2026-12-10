import { Main, RecentRows, SavedRows } from "../components/Shell";
import { usePrefs } from "../lib/prefs";

// Saved items and recent searches on their own page, for layouts without the left menu.
export function SavedPage() {
  const prefs = usePrefs();
  return (
    <Main narrow>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Saved</h1>
      <section className="side-card mt-4 !px-0 !py-2">
        <SavedRows full />
      </section>
      {prefs.history.length > 0 && (
        <>
          <h2 className="mt-6 text-sm font-bold text-slate-900 dark:text-white">Recent searches</h2>
          <section className="side-card mt-2 !px-0 !py-2">
            <RecentRows full />
          </section>
        </>
      )}
    </Main>
  );
}
