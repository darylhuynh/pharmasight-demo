import { Archive, ArchiveRestore, Lock } from "lucide-react";
import { isArchived, PATIENT_LIMIT, usePatients, type PatientRecord } from "../lib/patients";
import { useToast } from "./ui";

// Archive and restore, each behind a confirmation that says what changes.
export function useArchiveActions() {
  const { active, archive, unarchive } = usePatients();
  const toast = useToast();
  const full = active.length >= PATIENT_LIMIT;
  return {
    full,
    archive: (rec: PatientRecord) => {
      const name = rec.patient.nickname;
      if (
        !confirm(
          `Archive ${name}?\n\nThe record becomes read-only: details, treatments, decision stories, and notes can't be changed. You can still open it, read its reviews, and search with it.\n\n${name} moves to the Archived list and no longer counts toward your ${PATIENT_LIMIT} patients. You can restore it later.`,
        )
      )
        return false;
      archive(rec.id);
      toast(`${name} archived`);
      return true;
    },
    restore: (rec: PatientRecord) => {
      const name = rec.patient.nickname;
      if (full) {
        toast(`You already have ${PATIENT_LIMIT} patients. Archive or remove one to restore ${name}.`);
        return false;
      }
      if (!confirm(`Restore ${name} from the archive?\n\n${name} returns to your patient list, can be edited again, and counts toward your ${PATIENT_LIMIT} patients.`)) return false;
      unarchive(rec.id);
      toast(`${name} restored`);
      return true;
    },
  };
}

export function ArchiveButton({ rec, className = "btn-outline" }: { rec: PatientRecord; className?: string }) {
  const { archive } = useArchiveActions();
  return (
    <button onClick={() => archive(rec)} className={className}>
      <Archive className="h-4 w-4" /> Archive
    </button>
  );
}

export function RestoreButton({ rec, className = "btn-outline" }: { rec: PatientRecord; className?: string }) {
  const { restore, full } = useArchiveActions();
  return (
    <button onClick={() => restore(rec)} className={className} title={full ? `You already have ${PATIENT_LIMIT} patients` : undefined}>
      <ArchiveRestore className="h-4 w-4" /> Restore
    </button>
  );
}

// Shown at the top of every page of an archived record.
export function ArchivedNotice({ rec, restore = true }: { rec: PatientRecord; restore?: boolean }) {
  if (!isArchived(rec)) return null;
  return (
    <div data-archived-notice className="mb-4 flex flex-wrap items-start gap-2 rounded-xl bg-slate-100 p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
      <Archive className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">
        Archived on {rec.patient.archived_at}. This record is read-only: details, treatments, decision stories, and notes can't be changed. Reviews and searches still work.
      </span>
      {restore && <RestoreButton rec={rec} className="action" />}
    </div>
  );
}

// In place of an edit control on an archived record.
export function ReadOnly({ what = "Read-only" }: { what?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-500" title="This record is archived. Restore it to make changes.">
      <Lock className="h-3 w-3" /> {what}: archived
    </span>
  );
}
