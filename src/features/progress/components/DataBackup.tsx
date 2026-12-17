"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";

import { buttonVariants } from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/utils";
import {
  backupFilename,
  buildBackup,
  parseBackup,
  restoreBackup,
  type BackupFile,
} from "@/lib/db/backup";

/**
 * Download my data, and put it back.
 *
 * It sits at the foot of Progress rather than in a Settings page because there
 * is no Settings page, deliberately (see docs/roadmap.md) — and building one
 * for a single feature is how settings pages start collecting things nobody
 * asked for. Progress is the only surface about your history rather than
 * today's work, which makes it the least wrong neighbour. When an account in
 * M8 gives a second thing a home, this moves there with it.
 *
 * Importing **replaces** everything, so it asks first, through the same dialog
 * a task deletion uses. See `restoreBackup` for why it cannot merge.
 */
export default function DataBackup() {
  const t = useTranslations("progress.data");
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);

  async function download() {
    try {
      const backup = await buildBackup();
      const total = Object.values(backup.counts).reduce((a, b) => a + b, 0);

      /*
        An object URL, revoked straight after: the blob is held in memory until
        it is, and this one holds a copy of the reader's whole database.
      */
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], {
          type: "application/json",
        })
      );

      const link = document.createElement("a");
      link.href = url;
      link.download = backupFilename();
      link.click();
      URL.revokeObjectURL(url);

      toast.success(t("exported", { count: total }));
    } catch (error) {
      console.error("FocusPond: export failed", error);
      toast.error(t("exportFailed"));
    }
  }

  async function choose(file: File | undefined) {
    // Cleared immediately so choosing the same file twice still fires a change
    // event — otherwise a failed import cannot be retried without picking a
    // different file first.
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;

    let text: string;
    try {
      // Reading can fail on its own — a file moved or unplugged between being
      // picked and being read. Rare, but silence here would look like a button
      // that does nothing.
      text = await file.text();
    } catch (error) {
      console.error("FocusPond: could not read the chosen file", error);
      toast.error(t("rejected.unreadable"));
      return;
    }

    const result = parseBackup(text);

    if (!result.ok) {
      toast.error(t(`rejected.${result.reason}`));
      return;
    }

    setPending(result.backup);
  }

  async function confirmRestore() {
    const backup = pending;
    setPending(null);
    if (!backup) return;

    try {
      await restoreBackup(backup);
      const total = Object.values(backup.counts).reduce((a, b) => a + b, 0);
      toast.success(t("imported", { count: total }));
    } catch (error) {
      console.error("FocusPond: import failed", error);
      toast.error(t("importFailed"));
    }
  }

  return (
    <section className="rounded-xl border border-line bg-surface-raised p-5 md:p-6">
      <h2 className="font-sora text-base font-semibold tracking-[-0.01em] text-ink">
        {t("heading")}
      </h2>
      <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-ink-muted">
        {t("body")}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void download()}
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
        >
          <Download
            className="size-3.5"
            aria-hidden
          />
          {t("export")}
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <Upload
            className="size-3.5"
            aria-hidden
          />
          {t("import")}
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          aria-label={t("import")}
          onChange={(event) => void choose(event.target.files?.[0])}
          className="hidden"
        />
      </div>

      <ConfirmDialog
        open={pending !== null}
        title={t("confirm.title")}
        body={t("confirm.body", {
          count: Object.values(pending?.counts ?? {}).reduce(
            (a, b) => a + b,
            0
          ),
        })}
        confirmLabel={t("confirm.confirm")}
        cancelLabel={t("confirm.cancel")}
        onCancel={() => setPending(null)}
        onConfirm={() => void confirmRestore()}
      />
    </section>
  );
}
