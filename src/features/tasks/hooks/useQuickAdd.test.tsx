import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { Toaster } from "sonner";

import { renderWithIntl, screen, waitFor } from "@/test/renderWithIntl";
import { db } from "@/lib/db/indexedDB";
import { viewFor } from "../lib/planning";
import { useQuickAdd } from "./useQuickAdd";
import type { TaskGroup } from "../types/task";

beforeEach(async () => {
  await db.tasks.clear();
  window.history.replaceState({}, "", "/home/today");
});

function Capture({ group = "today" as TaskGroup }) {
  useQuickAdd(group);
  return null;
}

/** Arrive at the page as a shortcut or a bookmarklet would. */
const arriveWith = (search: string, path = "/home/today") =>
  window.history.replaceState({}, "", `${path}${search}`);

const render = (group: TaskGroup = "today") =>
  renderWithIntl(
    <>
      <Capture group={group} />
      <Toaster />
    </>
  );

describe("useQuickAdd", () => {
  it("captures a task from the address bar", async () => {
    arriveWith("?add=Call%20the%20bank");
    render();

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(task.title).toBe("Call the bank");
  });

  it("puts it in the list the page is showing", async () => {
    arriveWith("?add=Someday%20thing", "/home/backlog");
    render("backlog");

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(viewFor(task.plannedFor)).toBe("backlog");
  });

  it("says what it captured", async () => {
    arriveWith("?add=Call%20the%20bank");
    render();

    expect(await screen.findByText(/Call the bank/)).toBeInTheDocument();
  });

  /**
   * The whole hazard of a URL that writes. Browsers revisit URLs freely —
   * refresh, Back, a restored tab, a bookmark clicked next week — so the
   * parameter is stripped the moment it is used.
   */
  it("takes the parameter out of the address bar", async () => {
    arriveWith("?add=Call%20the%20bank");
    render();

    await waitFor(() => expect(window.location.search).toBe(""));
    expect(window.location.pathname).toBe("/home/today");
  });

  it("strips the parameter even when there is nothing to add", async () => {
    arriveWith("?add=%20%20");
    render();

    await waitFor(() => expect(window.location.search).toBe(""));
    expect(await db.tasks.count()).toBe(0);
  });

  /**
   * "Twice": React runs effects twice under StrictMode in development. Without
   * the guard every captured task would arrive in pairs on a dev machine and
   * singly in production, which is the worst way to meet a bug.
   */
  it("captures once however often the effect runs", async () => {
    arriveWith("?add=Call%20the%20bank");
    const { rerender } = render();

    rerender(
      <>
        <Capture />
        <Toaster />
      </>
    );

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    expect(await db.tasks.count()).toBe(1);
  });

  /**
   * What StrictMode actually does: run the effect twice before anything it
   * started has finished. Two instances mounting in one commit is the same
   * shape, and it is the test that holds the ordering in place — stripping
   * the parameter *after* the await passes every other test in this file
   * and captures the task twice here.
   */
  it("captures once when the effect runs twice in one commit", async () => {
    arriveWith("?add=Call%20the%20bank");

    renderWithIntl(
      <>
        <Capture />
        <Capture />
        <Toaster />
      </>
    );

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    expect(await db.tasks.count()).toBe(1);
  });

  it("does nothing at all without the parameter", async () => {
    render();

    await waitFor(() => expect(window.location.search).toBe(""));
    expect(await db.tasks.count()).toBe(0);
  });

  it("keeps the punctuation people actually type", async () => {
    arriveWith(`?add=${encodeURIComponent("Reply to Ada — re: Q4 (urgent)")}`);
    render();

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(task.title).toBe("Reply to Ada — re: Q4 (urgent)");
  });

  /** A clipboard accident arrives here as readily as it does in the paste box. */
  it("truncates a title long enough to be an accident", async () => {
    arriveWith(`?add=${encodeURIComponent("x".repeat(500))}`);
    render();

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(task.title.length).toBeLessThanOrEqual(200);
  });

  it("leaves effort and estimate at their plain defaults", async () => {
    arriveWith("?add=Unweighed%20work");
    render();

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(task.energyRequired).toBe("medium");
    expect(task.estimatedMinutes).toBe(25);
    expect(task.isFrog).toBe(false);
  });
});
