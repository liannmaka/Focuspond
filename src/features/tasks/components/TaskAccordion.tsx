"use client";

import {
  Plus,
  ChevronRight,
  Check,
  ClipboardList,
  Play,
  Timer,
} from "lucide-react";
import { useId, useState } from "react";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
// Direct paths, not the `@/components/ui` barrel — the barrel drags Card,
// Input and next/link into every app route that renders a task row.
import Checkbox from "@/components/ui/Checkbox";
import Button from "@/components/ui/Button";
import TaskComposer from "./TaskComposer";
import TaskPaste from "./TaskPaste";
import TaskRowMenu from "./TaskRowMenu";
import { useRunningSession } from "@/features/pomodoro/hooks/useRunningSession";
import { carriedLabel } from "../lib/planning";
import { energyTagKey } from "../lib/taskDisplay";
import type { Task, TaskGroup } from "../types/task";

type TaskAccordionProps = {
  /**
   * Translation key for the group heading — copy lives in `tasks.groups`.
   * "completed" is a heading, not a planning group, which is why it sits
   * alongside `TaskGroup` rather than inside it.
   */
  group: TaskGroup | "completed";
  /**
   * Open tasks in this group — `undefined` while the live query resolves.
   *
   * Pass it through rather than defaulting to `[]`: the two are different
   * answers, and collapsing them is what made every page load flash an empty
   * state over tasks that were about to appear.
   */
  tasks: Task[] | undefined;
  defaultOpen?: boolean;
  /**
   * Which group a task added here belongs to. Omit to hide the add affordances
   * entirely — which is what the Completed list wants, since you finish a task
   * rather than create a finished one.
   */
  addToGroup?: TaskGroup;
  /**
   * Tasks finished today that belong to this group, from `useDoneToday`. They
   * render behind a collapsed disclosure rather than vanishing to another tab:
   * the marketing promises "note your wins" and "see your completed Frogs", and
   * a different tab does not deliver that. Collapsed by default keeps the list
   * itself clean.
   */
  doneToday?: Task[];
  onToggleTask?: (id: number, completed: boolean) => void;
};

/** Width of each skeleton bar, so three loading rows look like a list. */
const SKELETON_WIDTHS = ["42%", "58%", "35%"] as const;

/**
 * The day a carried-over task was meant for.
 *
 * A weekday is calmer than a day count: "5d" is a score going up, which reads
 * more like an accusation each day, while "Friday" is a fact that does not
 * grow. Deliberately styled as quiet metadata rather than a warning — nothing
 * has gone wrong, and an app whose pitch is "no pressure, no hustle" states
 * this rather than scolds. It never escalates with age for the same reason.
 *
 * Weekday and date names come from the formatter, so they are correct in every
 * locale rather than hardcoded English.
 */
function CarriedPill({ task }: { task: Task }) {
  const t = useTranslations("tasks");
  const format = useFormatter();
  const label = carriedLabel(task);

  if (label.kind === "none") return null;

  const text =
    label.kind === "yesterday"
      ? t("list.carriedYesterday")
      : label.kind === "weekday"
        ? format.dateTime(label.date, { weekday: "short" })
        : format.dateTime(label.date, { day: "numeric", month: "short" });

  // The pill says *when*; the tooltip says *how long*. Complementary, so
  // hovering adds something rather than repeating the visible text.
  const full = t("list.carriedFor", { count: label.days });

  return (
    <span
      title={full}
      aria-label={full}
      className="shrink-0 rounded-full bg-surface-sunken px-1.5 py-0.5 font-sora text-[10px] font-semibold text-ink-subtle"
    >
      {text}
    </span>
  );
}

export function TaskAccordion({
  group,
  tasks,
  defaultOpen = true,
  addToGroup,
  doneToday = [],
  onToggleTask,
}: TaskAccordionProps) {
  const t = useTranslations("tasks");
  // Read here rather than threaded down from each page: every list that
  // renders a row wants the same answer, and a prop would mean five pages
  // remembering to pass it.
  const session = useRunningSession();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isAdding, setIsAdding] = useState(false);
  const [isPasting, setIsPasting] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [showDone, setShowDone] = useState(false);
  const panelId = useId();
  const donePanelId = useId();

  const label = t(`groups.${group}`);
  const canAdd = addToGroup !== undefined;

  /**
   * **Three states, not two.** `undefined` is the live query still resolving;
   * an array is an answer, even an empty one.
   *
   * Pages used to collapse these with `?? []`, and the comment in `useTasks`
   * called that deliberate. It was not: a loading list and an empty one then
   * rendered identically, so every page load flashed "Still water — nothing
   * here yet" before the real tasks arrived. Telling someone their day is
   * empty when it is not is the worst thing this list can say, and it said it
   * on every refresh.
   */
  const isLoading = tasks === undefined;
  const rows = tasks ?? [];

  /**
   * The header counts what the list actually shows. A ratio against a different
   * number is how "4/4" ended up above an apparently empty group — the four
   * were real, but three of them were elsewhere.
   */
  const openCount = rows.length;

  /**
   * Nothing open splits into two very different states: a group nobody has
   * filled in, and one that has been finished today. Treating them alike told a
   * reader who had just completed four tasks that there was "nothing here yet".
   */
  const isCleared = !isLoading && openCount === 0 && doneToday.length > 0;
  const isEmpty = !isLoading && openCount === 0 && !isCleared;

  /** Adding into a collapsed group would write into something unseen. */
  function startAdding() {
    setIsOpen(true);
    setIsPasting(false);
    setIsAdding(true);
  }

  /** Pasting and the composer share the same slot, so only one is ever open. */
  function startPasting() {
    setIsOpen(true);
    setIsAdding(false);
    setIsPasting(true);
  }

  return (
    <section aria-label={label}>
      <div className="flex items-center gap-2.5 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="-ml-1.5 flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-ambient-soft"
        >
          <ChevronRight
            className={`size-4 shrink-0 text-ink-subtle transition-transform duration-200 ${
              isOpen ? "rotate-90" : ""
            }`}
            aria-hidden
          />
          <span className="font-sora text-sm font-semibold text-ink">
            {label}
          </span>
          <span className="sr-only">
            {t("list.toggleGroup", { group: label })}
          </span>
        </button>

        {openCount > 0 && (
          <span className="rounded-full bg-ambient-soft px-2 py-0.5 font-sora text-[11px] font-semibold tabular-nums text-ink-muted">
            {t("list.left", { count: openCount })}
          </span>
        )}

        {canAdd && (
          <Button
            variant="ghost"
            size="xs"
            onClick={startPasting}
            className="ml-auto"
            rightIcon={
              <ClipboardList
                className="size-3.5"
                aria-hidden
              />
            }
          >
            {t("list.pasteList")}
          </Button>
        )}

        {canAdd && (
          <Button
            variant="ghost"
            size="xs"
            onClick={startAdding}
            rightIcon={
              <Plus
                className="size-3.5"
                aria-hidden
              />
            }
          >
            {t("list.addTask")}
          </Button>
        )}
      </div>

      <div
        id={panelId}
        hidden={!isOpen}
        className="pt-1"
      >
        {/* Finished, not empty. Deliberately compact — a cleared group is a
            small reward, not a call to action, and it should not push the
            groups below it off the screen. */}
        {isCleared && !isAdding && (
          <div className="flex items-center justify-center gap-2 px-6 py-5 text-center">
            <Check
              className="size-3.5 shrink-0 text-success"
              aria-hidden
            />
            <p className="text-sm text-ink-muted">
              {t("list.cleared", { count: doneToday.length })}
            </p>
          </div>
        )}

        {/*
          Loading says nothing. Three quiet bars hold the space the list will
          take, so the page does not claim to know what is in it yet — and does
          not jump when it finds out.
        */}
        {isLoading && (
          <ul
            className="space-y-1 py-1"
            aria-hidden
          >
            {[0, 1, 2].map((row) => (
              <li
                key={row}
                className="-mx-2.5 flex items-center gap-3.5 rounded-lg px-2.5 py-2"
              >
                <span className="size-4 shrink-0 animate-pulse rounded-full bg-ambient-soft" />
                <span
                  className="h-3 animate-pulse rounded bg-ambient-soft"
                  style={{ width: SKELETON_WIDTHS[row] }}
                />
              </li>
            ))}
          </ul>
        )}

        {isEmpty && !isAdding && (
          <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
            {/* A still pond: concentric rings with nothing dropped in yet. */}
            <span
              className="mb-2 block size-10 rounded-full border border-line ring-6 ring-ambient-soft"
              aria-hidden
            />
            <p className="font-sora text-sm font-semibold text-ink">
              {t("list.empty.title")}
            </p>
            <p className="text-sm text-ink-subtle">{t("list.empty.body")}</p>
            {canAdd && (
              <Button
                variant="ghost"
                size="xs"
                onClick={startAdding}
                className="mt-2"
              >
                {t("list.empty.action")}
              </Button>
            )}
          </div>
        )}

        {!isEmpty && !isLoading && (
          <ul className="py-1">
            {rows.map((task) =>
              /* Editing replaces the row in place rather than opening a modal,
                 so the list stays the thing you are working in. */
              editingId !== undefined && task.id === editingId ? (
                <li
                  key={task.id}
                  className="py-1"
                >
                  <TaskComposer
                    group={addToGroup ?? "today"}
                    task={task}
                    onDone={() => setEditingId(undefined)}
                  />
                </li>
              ) : (
                <li
                  key={task.id}
                  className="group -mx-2.5 flex items-center gap-3.5 rounded-lg px-2.5 py-2.5 transition-colors not-first:shadow-[inset_0_1px_0_var(--line-soft)] hover:bg-ambient-soft"
                >
                  <Checkbox
                    checked={task.completed}
                    label={task.title}
                    onChange={(next) =>
                      task.id !== undefined && onToggleTask?.(task.id, next)
                    }
                  />

                  <span className="flex min-w-0 flex-1 flex-col">
                    <span
                      className={`truncate text-sm ${
                        task.completed
                          ? "text-ink-subtle line-through"
                          : "text-ink"
                      }`}
                    >
                      {task.title}
                    </span>

                    {/*
                      The note, which until now was written and never shown —
                      the same dead write the mood check-in was before M2. A
                      field you cannot read is not the Quick Notes downscope
                      the roadmap promised, it is a hole with a placeholder in
                      it.

                      One truncated line, in quiet ink: enough to recognise
                      what you wrote, not enough to turn a calm list into a
                      wall of text. Hiding it behind a second click is how it
                      got lost in the first place.
                    */}
                    {task.notes && (
                      <span
                        className="truncate text-xs text-ink-subtle"
                        title={task.notes}
                      >
                        {task.notes}
                      </span>
                    )}
                  </span>

                  {/*
                  Carrying over has to be visible — silently blending
                  yesterday's leftovers into today is how a Today list stops
                  meaning anything. But it sits with the other metadata, not
                  against the title, and it is deliberately *not* `warning`:
                  nothing has gone wrong, and an app whose pitch is "no
                  pressure, no hustle" should state this rather than scold.
                */}
                  <CarriedPill task={task} />

                  {/* Energy read as a tag, so the day's fit is legible per row. */}
                  <span className="hidden font-sora text-[10.5px] font-semibold tracking-[0.04em] text-ink-subtle uppercase sm:inline">
                    {t(energyTagKey(task.energyRequired))}
                  </span>
                  {task.estimatedMinutes > 0 && (
                    <span className="text-xs tabular-nums text-ink-subtle">
                      {task.estimatedMinutes}m
                    </span>
                  )}

                  {/*
                    Focus is the row's primary action, so it sits on the row
                    rather than inside the ⋯ menu: two clicks and a generic
                    icon to reach the thing the product is actually for is one
                    click too many. It is deliberately *not* also in the menu —
                    one action, one door.

                    Same reveal as the menu trigger, so a list at rest stays
                    calm — but only where there is a pointer to hover with. On
                    a touch device there is no hover, so hiding it until then
                    would mean a phone had no way to start focus at all. Gated
                    on pointer capability rather than screen width, because a
                    narrow laptop window still has a mouse and a large tablet
                    does not.

                    A real link, so it middle-clicks like any other navigation,
                    and it only ever navigates — nothing here reschedules the
                    task.
                  */}
                  {/*
                    A session already running on this row shows its clock
                    instead of an invitation to start one — and stays visible
                    rather than waiting for a hover, because it is information
                    now, not an affordance. Finding out that a task is being
                    worked on should not require pointing at it.
                  */}
                  {!task.completed &&
                    task.id !== undefined &&
                    (session?.kind === "focus" && session.taskId === task.id ? (
                      <Link
                        href={session.href}
                        aria-label={t("row.focusOn", { title: task.title })}
                        className="flex shrink-0 items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-accent-text transition-colors hover:bg-accent/20"
                      >
                        <Timer
                          className="size-3 shrink-0"
                          aria-hidden
                        />
                        <span className="font-sora text-[11px] font-semibold tabular-nums">
                          {session.display}
                        </span>
                      </Link>
                    ) : (
                      <Link
                        href={`/home/timer/${task.id}`}
                        aria-label={t("row.focusOn", { title: task.title })}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-subtle opacity-100 transition-opacity hover:bg-ambient-soft hover:text-ink focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
                      >
                        <Play
                          className="size-3.5 fill-current"
                          aria-hidden
                        />
                      </Link>
                    ))}

                  <TaskRowMenu
                    task={task}
                    onEdit={() => setEditingId(task.id)}
                  />
                </li>
              )
            )}
          </ul>
        )}

        {isAdding && addToGroup && (
          <div className="pt-1 pb-2">
            <TaskComposer
              group={addToGroup}
              onDone={() => setIsAdding(false)}
            />
          </div>
        )}

        {isPasting && addToGroup && (
          <div className="pt-1 pb-2">
            <TaskPaste
              group={addToGroup}
              onDone={() => setIsPasting(false)}
            />
          </div>
        )}

        {/* Today's wins, kept but folded away. Visible in one click, absent
            from the working list. */}
        {doneToday.length > 0 && !isCleared && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowDone((v) => !v)}
              aria-expanded={showDone}
              aria-controls={donePanelId}
              className="-ml-1.5 flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-ambient-soft"
            >
              <ChevronRight
                className={`size-3.5 shrink-0 text-ink-subtle transition-transform duration-200 ${
                  showDone ? "rotate-90" : ""
                }`}
                aria-hidden
              />
              <span className="font-sora text-xs font-semibold text-ink-subtle">
                {t("list.doneToday", { count: doneToday.length })}
              </span>
            </button>

            <ul
              id={donePanelId}
              hidden={!showDone}
              className="py-1"
            >
              {doneToday.map((task) => (
                <li
                  key={task.id}
                  className="-mx-2.5 flex items-center gap-3.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-ambient-soft"
                >
                  <Checkbox
                    checked
                    label={task.title}
                    onChange={() =>
                      task.id !== undefined && onToggleTask?.(task.id, false)
                    }
                  />
                  <span className="flex-1 text-sm text-ink-subtle line-through">
                    {task.title}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
