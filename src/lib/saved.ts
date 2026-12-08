import { useCallback, useMemo } from "react";
import { useData } from "./data";
import { usePrefs } from "./prefs";

const TREAT_TYPES = ["treatment", "supportive-care", "local-treatment"];

// A treatment saved from a search result and from its own page must be the same saved item.
export function useSaved() {
  const { index } = useData();
  const prefs = usePrefs();
  const canonical = useCallback(
    (id: string) => {
      const doc = index.find((d) => d.id === id);
      return doc && TREAT_TYPES.includes(doc.type) && doc.drug ? doc.drug : id;
    },
    [index],
  );
  const ids = useMemo(() => [...new Set(prefs.saved.map(canonical))], [prefs.saved, canonical]);
  const isSaved = (id: string) => ids.includes(canonical(id));
  const toggle = (id: string) => {
    const c = canonical(id);
    prefs.set("saved", isSaved(id) ? prefs.saved.filter((s) => canonical(s) !== c) : [...prefs.saved.filter((s) => canonical(s) !== c), c]);
  };
  return { ids, isSaved, toggle };
}
