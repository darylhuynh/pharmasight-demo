// Links into the pipeline repository, set in .env. The public demo build has no .env,
// so these are empty and the UI shows a note instead of a link.
export const ARCHIVE_BASE: string = import.meta.env.VITE_ARCHIVE_BASE || "";

export const DESIGN_DOC_URL: string = import.meta.env.VITE_DESIGN_DOC_URL || "";
