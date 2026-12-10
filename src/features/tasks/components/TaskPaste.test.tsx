import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";

import { renderWithIntl, screen, waitFor } from "@/test/renderWithIntl";
import { db, taskDB } from "@/lib/db/indexedDB";
import { viewFor } from "../lib/planning";
import TaskPaste from "./TaskPaste";

beforeEach(async () => {
  await db.tasks.clear();
});

const box = () => screen.getByRole("textbox");

describe("TaskPaste", () => {
  /**
   * The preview is the point: a paste can go wrong in ways typing cannot —
   * the wrong clipboard, a whole document — and forty rows of nonsense is
   * tedious to undo one at a time.
   */
  it("says how many will be added before anything is written", async () => {
    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={() => {}}
      />
    );

    await userEvent.type(box(), "First{enter}Second{enter}Third");

    expect(screen.getByRole("status")).toHaveTextContent("3 tasks ready");
    expect(await db.tasks.count()).toBe(0);
  });

  it("counts what will really be added, not the lines typed", async () => {
    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={() => {}}
      />
    );

    // Two blanks, a bullet, and a repeat.
    await userEvent.type(box(), "- First{enter}{enter}first{enter}Second");

    expect(screen.getByRole("status")).toHaveTextContent("2 tasks ready");
  });

  it("adds the list in one go", async () => {
    const onDone = vi.fn();
    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={onDone}
      />
    );

    await userEvent.type(box(), "Finish the deck{enter}Call the supplier");
    await userEvent.click(screen.getByRole("button", { name: /add 2 tasks/i }));

    await waitFor(async () => expect(await db.tasks.count()).toBe(2));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("puts them in the list that was being pasted into", async () => {
    renderWithIntl(
      <TaskPaste
        group="backlog"
        onDone={() => {}}
      />
    );

    await userEvent.type(box(), "Someday thing");
    await userEvent.click(screen.getByRole("button", { name: /add 1 task/i }));

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(viewFor(task.plannedFor)).toBe("backlog");
  });

  /**
   * A pasted line says nothing about effort. Guessing would put a verdict on
   * work the reader never weighed, and the frog ranking reads that verdict.
   */
  it("leaves effort and estimate at their plain defaults", async () => {
    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={() => {}}
      />
    );

    await userEvent.type(box(), "Unweighed work");
    await userEvent.click(screen.getByRole("button", { name: /add 1 task/i }));

    await waitFor(async () => expect(await db.tasks.count()).toBe(1));
    const [task] = await db.tasks.toArray();
    expect(task.energyRequired).toBe("medium");
    expect(task.estimatedMinutes).toBe(25);
    expect(task.isFrog).toBe(false);
  });

  it("offers nothing to add from an empty box", () => {
    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={() => {}}
      />
    );

    expect(screen.getByRole("button", { name: /add tasks/i })).toBeDisabled();
  });

  /** "Undo": backing out writes nothing. */
  it("adds nothing when it is cancelled", async () => {
    const onDone = vi.fn();
    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={onDone}
      />
    );

    await userEvent.type(box(), "Typed but not kept");
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(await db.tasks.count()).toBe(0);
    expect(onDone).toHaveBeenCalledOnce();
  });

  /** "Twice": pasting the same list again is the reader's call, not ours. */
  it("does not silently skip a task already on the board", async () => {
    await taskDB.add({
      title: "Finish the deck",
      plannedFor: new Date(),
      energyRequired: "medium",
      estimatedMinutes: 25,
    });

    renderWithIntl(
      <TaskPaste
        group="today"
        onDone={() => {}}
      />
    );

    await userEvent.type(box(), "Finish the deck");
    expect(screen.getByRole("status")).toHaveTextContent("1 task ready");

    await userEvent.click(screen.getByRole("button", { name: /add 1 task/i }));
    await waitFor(async () => expect(await db.tasks.count()).toBe(2));
  });
});
