"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { addTask } from "./useTasks";
import { MAX_TITLE_LENGTH } from "../lib/paste";
import { plannedForView } from "../lib/planning";
import type { TaskGroup } from "../types/task";

/** The query parameter that carries a task in from somewhere else. */
export const QUICK_ADD_PARAM = "add";

/**
 * Capturing one task from outside the app: `/home/today?add=Call%20the%20bank`.
 *
 * The second route in, aimed at a different moment from pasting a list. Paste
 * is "set up my day"; this is "I have thought of a thing and I am not in
 * FocusPond". Because it is only a URL, anything that can open one becomes a
 * capture tool — an iOS Shortcut in the share sheet, a Chrome address-bar
 * keyword, a bookmarklet, a Raycast command — and none of it needs an
 * integration, an API key or a server.
 *
 * **A URL that writes is unusual, and browsers assume URLs are safe to revisit.**
 * Refresh, Back, a restored tab after a crash, or a bookmark clicked next week
 * would each add the task again, and the reader would collect duplicates
 * without doing anything wrong. Two guards:
 *
 * 1. The parameter is stripped the moment it is used, with `replaceState` — so
 *    a refresh re-requests a clean URL, and `replace` rather than push keeps
 *    the writing URL out of history where Back could find it.
 * 2. **That strip happens synchronously, before the write.** It is what makes
 *    a second run of this effect harmless: React runs effects twice under
 *    StrictMode in development, and the second pass reads an address bar with
 *    no parameter in it and returns. Move the strip after the `await` and
 *    every captured task arrives in pairs on a dev machine and singly in
 *    production, which is the worst possible way to meet a bug.
 */
export function useQuickAdd(group: TaskGroup): void {
  const t = useTranslations("tasks.quickAdd");
  useEffect(() => {
    /*
      Read from the address bar rather than `useSearchParams`, which forces the
      page into a Suspense boundary to stay statically renderable. The capture
      always arrives as a fresh navigation from outside, so reading once on
      mount is the whole requirement.
    */
    const params = new URLSearchParams(window.location.search);
    const raw = params.get(QUICK_ADD_PARAM);
    if (raw === null) return;

    const title = raw.trim().slice(0, MAX_TITLE_LENGTH).trim();
    const url = window.location.pathname;

    // Strip it here, synchronously, before anything is awaited — see the note
    // above. Either way: an empty `?add=` is still a URL that must not sit in
    // the bar waiting to be refreshed.
    window.history.replaceState({}, "", url);
    if (!title) return;

    void (async () => {
      await addTask({
        title,
        plannedFor: plannedForView(group),
        // Plain defaults, as a pasted line gets: a captured title says nothing
        // about effort, and a guess would be read later as a judgement the
        // reader made.
        energyRequired: "medium",
        estimatedMinutes: 25,
      });

      toast.success(t("added", { title }));
    })();
  }, [group, t]);
}
