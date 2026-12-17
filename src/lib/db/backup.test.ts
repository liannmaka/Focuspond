import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";

import { startOfToday } from "@/features/tasks/lib/planning";
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupFilename,
  buildBackup,
  parseBackup,
  restoreBackup,
} from "./backup";
import { db, moodDB, pomodoroDB, reflectionDB, taskDB } from "./indexedDB";

beforeEach(async () => {
  await db.tasks.clear();
  await db.moods.clear();
  await db.pomodoros.clear();
  await db.reflections.clear();
});

/** One of everything, so a round trip has every table to lose. */
const seedEverything = async () => {
  const taskId = await taskDB.add({
    title: "Ship the plan",
    plannedFor: startOfToday(),
    energyRequired: "high",
    estimatedMinutes: 50,
    notes: "Ask for the figures first",
  });
  await taskDB.setFrog(taskId);

  await moodDB.add({ level: "high", label: "Good", energyLevel: "high" });

  const session = await pomodoroDB.start(taskId, 25);
  await pomodoroDB.complete(session);

  await reflectionDB.save("Two blocks, no phone");

  return { taskId, session };
};

/** The file as it exists on disk: a string, with no Dates left in it. */
const asFile = async () => JSON.stringify(await buildBackup());

describe("buildBackup", () => {
  it("takes everything, not just the tasks", async () => {
    await seedEverything();

    const backup = await buildBackup();

    expect(backup.counts).toEqual({
      tasks: 1,
      moods: 1,
      pomodoros: 1,
      reflections: 1,
    });
  });

  it("marks the file as ours and says which schema wrote it", async () => {
    const backup = await buildBackup();

    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
  });

  it("exports an empty device without complaint", async () => {
    const backup = await buildBackup();

    expect(backup.counts.tasks).toBe(0);
    expect(backup.data.tasks).toEqual([]);
  });
});

describe("backupFilename", () => {
  it("is dated, sortable, and obvious in a downloads folder", () => {
    expect(backupFilename(new Date(2026, 11, 3, 15, 0))).toBe(
      "focuspond-backup-2026-12-03.json"
    );
  });
});

describe("parseBackup", () => {
  /**
   * The failure this guards is silent, which is what makes it dangerous.
   * `JSON.stringify` turns every `Date` into a string, and a restored task
   * whose `plannedFor` is `"2026-12-03T…"` throws nothing — comparisons just
   * stop matching, so the streak reads zero and carried-over labels vanish.
   */
  it("brings the dates back as dates", async () => {
    await seedEverything();
    const file = await asFile();

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");

    const task = result.backup.data.tasks[0] as Record<string, unknown>;
    expect(task.plannedFor).toBeInstanceOf(Date);
    expect(task.createdAt).toBeInstanceOf(Date);

    const session = result.backup.data.pomodoros[0] as Record<string, unknown>;
    expect(session.startTime).toBeInstanceOf(Date);
    expect(session.endTime).toBeInstanceOf(Date);

    const note = result.backup.data.reflections[0] as Record<string, unknown>;
    expect(note.date).toBeInstanceOf(Date);
  });

  it("leaves everything that is not a date alone", async () => {
    await seedEverything();

    const result = parseBackup(await asFile());
    if (!result.ok) throw new Error("expected a readable backup");

    const task = result.backup.data.tasks[0] as Record<string, unknown>;
    expect(task.title).toBe("Ship the plan");
    expect(task.notes).toBe("Ask for the figures first");
    expect(task.isFrog).toBe(true);
  });

  it("refuses something that is not JSON at all", () => {
    expect(parseBackup("not a file")).toEqual({
      ok: false,
      reason: "unreadable",
    });
  });

  /** Somebody else's JSON needs different advice from a corrupt file. */
  it("refuses JSON that is not a FocusPond backup", () => {
    expect(parseBackup(JSON.stringify({ tasks: [] }))).toEqual({
      ok: false,
      reason: "foreign",
    });
  });

  /**
   * A newer file could hold fields this build has never heard of, and
   * half-importing those is worse than refusing.
   */
  it("refuses a backup from a newer version of the app", async () => {
    const backup = await buildBackup();
    backup.schemaVersion = BACKUP_SCHEMA_VERSION + 1;

    expect(parseBackup(JSON.stringify(backup))).toEqual({
      ok: false,
      reason: "newer",
    });
  });

  /** An older one is the reader's own data. Refusing it would be the wrong trade. */
  it("accepts a backup from an older version", async () => {
    const backup = await buildBackup();
    backup.schemaVersion = 1;

    expect(parseBackup(JSON.stringify(backup)).ok).toBe(true);
  });

  it("treats a missing table as empty rather than failing", () => {
    const file = JSON.stringify({
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      data: { tasks: [] },
    });

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");
    expect(result.backup.data.reflections).toEqual([]);
  });

  /** A wrong date is worse than an odd one; `Invalid Date` poisons comparisons. */
  it("leaves an unparseable date string as it found it", () => {
    const file = JSON.stringify({
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      data: { tasks: [{ title: "x", createdAt: "not a date" }] },
    });

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");
    expect(
      (result.backup.data.tasks[0] as Record<string, unknown>).createdAt
    ).toBe("not a date");
  });
});

describe("restoreBackup", () => {
  it("puts a device back exactly as it was", async () => {
    const { taskId } = await seedEverything();
    const file = await asFile();
    const before = await taskDB.get(taskId);

    await db.tasks.clear();
    await db.moods.clear();
    await db.pomodoros.clear();
    await db.reflections.clear();

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");
    await restoreBackup(result.backup);

    const after = await taskDB.get(taskId);
    expect(after?.title).toBe(before?.title);
    expect(after?.plannedFor).toEqual(before?.plannedFor);
    expect(after?.isFrog).toBe(true);
    expect(await db.moods.count()).toBe(1);
    expect(await db.pomodoros.count()).toBe(1);
    expect((await reflectionDB.getForDay())?.note).toBe("Two blocks, no phone");
  });

  /**
   * A restored date has to work, not merely exist: the whole point of reviving
   * it is that the queries which read it keep matching.
   */
  it("restores dates the app can still query by", async () => {
    await seedEverything();
    const file = await asFile();
    await db.tasks.clear();

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");
    await restoreBackup(result.backup);

    expect(await taskDB.getByGroup("today")).toHaveLength(1);
  });

  /**
   * It replaces rather than merges, and cannot do otherwise: ids are Dexie
   * auto-increment, so two devices both have a task `1` that are different
   * tasks. See the note on `restoreBackup`.
   */
  it("replaces what is there rather than adding to it", async () => {
    await seedEverything();
    const file = await asFile();

    await db.tasks.clear();
    await taskDB.add({
      title: "Written on the other laptop",
      plannedFor: startOfToday(),
      energyRequired: "low",
      estimatedMinutes: 25,
    });

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");
    await restoreBackup(result.backup);

    const tasks = await db.tasks.toArray();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe("Ship the plan");
  });

  /** "Twice": importing the same file again is not importing it twice. */
  it("leaves one copy however many times a file is restored", async () => {
    await seedEverything();
    const file = await asFile();

    const result = parseBackup(file);
    if (!result.ok) throw new Error("expected a readable backup");
    await restoreBackup(result.backup);
    await restoreBackup(result.backup);

    expect(await db.tasks.count()).toBe(1);
    expect(await db.pomodoros.count()).toBe(1);
  });

  it("restores an empty backup as an empty device", async () => {
    const empty = await buildBackup();
    await seedEverything();

    await restoreBackup(empty);

    expect(await db.tasks.count()).toBe(0);
    expect(await db.reflections.count()).toBe(0);
  });
});
