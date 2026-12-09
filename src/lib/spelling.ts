import type { SearchVocabulary } from "./types";

// Typo tolerance (design 5.6): a word search does not recognize is corrected to the nearest word in the vocabulary
// (conditions, medicine types, drug names and brands), so "caner", "cancre", or "atorvastin" still find something. The
// vocabulary is the dictionary, so drug names are spelled as FDA labels and RxNorm spell them. English words close to a
// vocabulary word ("could" and "cold") are never corrected; the build lists them (spelling.py).

const MIN_LENGTH = 4;

// Must match allowed_edits in poc/pipeline/spelling.py.
export function allowedEdits(n: number): number {
  return n < MIN_LENGTH ? 0 : n <= 6 ? 1 : n <= 10 ? 2 : 3;
}

// Optimal string alignment distance: insertions, deletions, substitutions, and swaps of two neighbouring letters each
// count as one edit ("cancre" is one edit from "cancer"). Stops early once the distance must exceed max.
export function osa(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

interface Dictionary {
  words: Set<string>;
  byLength: Map<number, string[]>;
  protect: Set<string>;
  frequency: Record<string, number>;
}

const cache = new WeakMap<SearchVocabulary, Dictionary>();

function dictionary(vocab: SearchVocabulary): Dictionary {
  let d = cache.get(vocab);
  if (!d) {
    const words = new Set<string>();
    for (const e of vocab.entries) for (const s of e.synonyms) for (const w of s.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? []) if (w.length >= MIN_LENGTH) words.add(w);
    for (const f of Object.values(vocab.facets)) for (const t of f.terms ?? []) for (const w of t.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? []) if (w.length >= MIN_LENGTH) words.add(w);
    const byLength = new Map<number, string[]>();
    for (const w of words) byLength.set(w.length, [...(byLength.get(w.length) ?? []), w]);
    d = { words, byLength, protect: new Set(vocab.spelling?.protect ?? []), frequency: vocab.spelling?.frequency ?? {} };
    cache.set(vocab, d);
  }
  return d;
}

// The vocabulary word a typed word most likely meant, or null: the nearest word within the edits its length allows. When
// several are equally near, the one far more common in English wins ("cholesterol" over "colestipol"); otherwise none.
export function nearestWord(word: string, vocab: SearchVocabulary): string | null {
  const d = dictionary(vocab);
  const w = word.toLowerCase();
  const max = allowedEdits(w.length);
  if (!max || d.words.has(w) || d.protect.has(w)) return null;
  let best = max + 1;
  let found: string[] = [];
  for (let n = w.length - max; n <= w.length + max; n++) {
    for (const v of d.byLength.get(n) ?? []) {
      const dist = osa(w, v, Math.min(best, max));
      if (dist < best) {
        best = dist;
        found = [v];
      } else if (dist === best && dist <= max) found.push(v);
    }
  }
  if (best > max || !found.length) return null;
  if (found.length === 1) return found[0];
  const ranked = [...found].sort((a, b) => (d.frequency[b] ?? 0) - (d.frequency[a] ?? 0));
  return (d.frequency[ranked[0]] ?? 0) >= 10 * Math.max(1, d.frequency[ranked[1]] ?? 0) ? ranked[0] : null;
}

export interface Correction {
  from: string;
  to: string;
}

// Corrects the words of a search the vocabulary does not recognize. Words the reader already understood are left as they
// are, so "lung" in "lung caner" is never touched.
export function correctTypos(raw: string, vocab: SearchVocabulary, recognized: (text: string) => string): { text: string; corrections: Correction[] } {
  const rest = recognized(` ${raw.toLowerCase()} `);
  const corrections: Correction[] = [];
  let text = raw;
  for (const m of rest.matchAll(/[a-z][a-z-]*/g)) {
    const to = nearestWord(m[0], vocab);
    if (to && !corrections.some((c) => c.from === m[0])) {
      corrections.push({ from: m[0], to });
      text = text.replace(new RegExp(`(?<![a-z])${m[0].replace(/[-]/g, "\\-")}(?![a-z])`, "i"), to);
    }
  }
  return { text, corrections };
}
