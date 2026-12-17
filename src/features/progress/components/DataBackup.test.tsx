import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";

import { renderWithIntl, screen, waitFor } from "@/test/renderWithIntl";
import { db, taskDB } from "@/lib/db/indexedDB";
import { buildBackup } from "@/lib/db/backup";
import { startOfToday } from "@/features/tasks/lib/planning";
import { Toaster } from "sonner";

import DataBackup from "./DataBackup";

beforeEach(async () => {
  await db.tasks.clear();
  await db.moods.clear();
  await db.pomodoros.clear();
  await db.reflections.clear();
  vi.restoreAllMocks();
});

const seedTask = (title: string) =>
  taskDB.add({
    title,
    plannedFor: startOfToday(),
    energyRequired: "high",
    estimatedMinutes: 25,
  });

/** A real backup of whatever is stored, as a file the input can accept. */
const backupFile = async () => {
  const backup = await buildBackup();
  return new File([JSON.stringify(backup)], "focuspond-backup.json", {
    type: "application/json",
  });
};

/** Toasts render into the Toaster, so the test has to mount one. */
const render = () =>
  renderWithIntl(
    <>
      <DataBackup />
      <Toaster />
    </>
  );

const fileInput = () =>
  screen.getByLabelText(/restore from a file/i) as HTMLInputElement;

describe("DataBackup", () => {
  it("offers both halves of taking your data with you", () => {
    render();

    expect(
      screen.getByRole("button", { name: /download my data/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /restore from a file/i })
    ).toBeInTheDocument();
  });

  it("says where the data actually lives", () => {
    render();

    expect(
      screen.getByText(/keeps everything in this browser/i)
    ).toBeInTheDocument();
  });

  /**
   * Importing replaces everything on the device, so it asks first — the same
   * rule as deleting a task, for the same reason: there is no undo, and no
   * server copy to fall back on.
   */
  it("asks before replacing anything", async () => {
    await seedTask("Already here");
    const file = await backupFile();
    render();

    await userEvent.upload(fileInput(), file);

    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(await db.tasks.count()).toBe(1);
  });

  /** "Undo": declining has to leave the device exactly as it was. */
  it("changes nothing when the question is declined", async () => {
    await seedTask("Already here");
    const file = await backupFile();
    await db.tasks.clear();
    await seedTask("Written since");

    render();
    await userEvent.upload(fileInput(), file);
    await userEvent.click(
      await screen.findByRole("button", { name: /cancel/i })
    );

    const tasks = await db.tasks.toArray();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe("Written since");
  });

  it("restores the file once the replacement is confirmed", async () => {
    await seedTask("From the backup");
    const file = await backupFile();
    await db.tasks.clear();
    await seedTask("Written since");

    render();
    await userEvent.upload(fileInput(), file);
    await userEvent.click(
      await screen.findByRole("button", { name: /^replace$/i })
    );

    await waitFor(async () => {
      const tasks = await db.tasks.toArray();
      expect(tasks).toHaveLength(1);
      expect(tasks[0].title).toBe("From the backup");
    });
  });

  it("says how much came back", async () => {
    await seedTask("One");
    const file = await backupFile();
    render();

    await userEvent.upload(fileInput(), file);
    await userEvent.click(
      await screen.findByRole("button", { name: /^replace$/i })
    );

    expect(await screen.findByText(/1 item restored/i)).toBeInTheDocument();
  });

  /** A rejected file never reaches the dialog: there is nothing to confirm. */
  it("turns away a file that is not a backup, without asking", async () => {
    await seedTask("Already here");
    render();

    await userEvent.upload(
      fileInput(),
      new File([JSON.stringify({ tasks: [] })], "other.json", {
        type: "application/json",
      })
    );

    expect(
      await screen.findByText(/not a FocusPond backup/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(await db.tasks.count()).toBe(1);
  });

  it("explains an unreadable file differently", async () => {
    render();

    await userEvent.upload(
      fileInput(),
      new File(["definitely not json"], "backup.json", {
        type: "application/json",
      })
    );

    expect(await screen.findByText(/is not readable/i)).toBeInTheDocument();
  });

  /**
   * "Twice": the input is cleared after each pick, so choosing the same file
   * again still fires. Without it a failed import could not be retried without
   * picking a different file first.
   */
  it("lets the same file be chosen again after a refusal", async () => {
    render();
    const bad = new File(["nope"], "backup.json", {
      type: "application/json",
    });

    await userEvent.upload(fileInput(), bad);
    await screen.findByText(/is not readable/i);

    expect(fileInput().value).toBe("");
  });
});
