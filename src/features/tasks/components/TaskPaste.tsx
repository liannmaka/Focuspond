"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ClipboardList } from "lucide-react";

import Button from "@/components/ui/Button";
import { addManyTasks } from "../hooks/useTasks";
import { MAX_PASTED_TASKS, parseTaskList } from "../lib/paste";
import { plannedForView } from "../lib/planning";
import type { TaskGroup } from "../types/task";

/**
 * Bringing a list in from wherever the work actually lives.
 *
 * Sits beside "Add task" rather than in a settings page, because this is a
 * **daily** act for the people it is for: open the app, paste the three or
 * six things pulled out of Todoist or a standup note, start. Buried behind a
 * menu it would be an import feature; here it is how the day gets set up.
 *
 * The preview is the point of the whole screen. A paste can go wrong in ways
 * typing cannot — the wrong clipboard, a whole document, a table — and
 * forty rows of nonsense is tedious to undo one row at a time. So the count
 * is shown before anything is written, and the button says the number.
 */
export default function TaskPaste({
  group,
  onDone,
}: {
  group: TaskGroup;
  onDone: () => void;
}) {
  const t = useTranslations("tasks.paste");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const titles = parseTaskList(text);
  const atLimit = titles.length === MAX_PASTED_TASKS;

  async function save() {
    if (titles.length === 0) return;
    setSaving(true);

    await addManyTasks(
      titles.map((title) => ({
        title,
        // The view being pasted into becomes a date, exactly as the composer
        // does it. Which list they land in is derived from that date.
        plannedFor: plannedForView(group),
        // Deliberately plain: a pasted line says nothing about effort, and
        // guessing would put a verdict on work the reader never weighed. They
        // are editable, and the frog picker ranks what it is given.
        energyRequired: "medium" as const,
        estimatedMinutes: 25,
      }))
    );

    setSaving(false);
    onDone();
  }

  return (
    <div className="rounded-xl border border-line bg-surface-sunken p-4">
      <label
        htmlFor="task-paste"
        className="flex items-center gap-2 font-sora text-xs font-semibold text-ink"
      >
        <ClipboardList
          className="size-3.5 shrink-0 text-ink-subtle"
          aria-hidden
        />
        {t("heading")}
      </label>

      <p className="mt-1 text-xs text-ink-subtle">{t("hint")}</p>

      <textarea
        id="task-paste"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={5}
        autoFocus
        placeholder={t("placeholder")}
        className="mt-2.5 w-full resize-y rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-ink-subtle focus-visible:border-accent"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <Button
          size="xs"
          onClick={() => void save()}
          disabled={titles.length === 0 || saving}
        >
          {t("action", { count: titles.length })}
        </Button>

        <Button
          size="xs"
          variant="ghost"
          onClick={onDone}
        >
          {t("cancel")}
        </Button>

        <p
          role="status"
          className="text-xs text-ink-subtle"
        >
          {text.trim().length === 0
            ? t("empty")
            : atLimit
              ? t("limit", { count: MAX_PASTED_TASKS })
              : t("preview", { count: titles.length })}
        </p>
      </div>
    </div>
  );
}
