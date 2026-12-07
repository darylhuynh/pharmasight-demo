// Link into the pipeline repository, set in .env. The public demo build has no .env,
// so it is empty and the UI shows a note instead of a link.
export const ARCHIVE_BASE: string = import.meta.env.VITE_ARCHIVE_BASE || "";
