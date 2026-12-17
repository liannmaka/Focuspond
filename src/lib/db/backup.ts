import { db } from "./indexedDB";

/**
 * Taking your data with you.
 *
 * FocusPond keeps everything in IndexedDB on one device, which means that until
 * now there was **no copy of anything**: clear site data, reset the browser or
 * lose the laptop and the lot is gone. Browsers evict storage on their own too
 * — Safari clears IndexedDB after about a week of not visiting, Chrome under
 * storage pressure — so for an app whose point is building a streak, "the
 * browser quietly deleted it" was a real ending with no recourse.
 *
 * A file is the whole answer. No account, no server, no network: the browser
 * writes it, the reader keeps it, and importing it somewhere else is as close
 * to sync as this app gets before M9.
 */

/** Everything the app stores, in the order it is written and read back. */
const TABLES = ["tasks", "moods", "pomodoros", "reflections"] as const;

type TableName = (typeof TABLES)[number];

/**
 * Which fields hold dates, per table.
 *
 * Named explicitly rather than sniffed. `JSON.stringify` turns every `Date`
 * into a string, and a restored task whose `plannedFor` is `"2026-12-03T…"`
 * breaks **silently**: comparisons stop matching, so the streak quietly reads
 * zero and carried-over labels vanish, with nothing thrown anywhere. Guessing
 * by regex would also convert a note that happens to look like a timestamp.
 */
const DATE_FIELDS: Record<TableName, readonly string[]> = {
  tasks: ["plannedFor", "createdAt", "completedAt"],
  moods: ["createdAt"],
  pomodoros: ["startTime", "endTime", "breakEndedAt"],
  reflections: ["date", "createdAt", "updatedAt"],
};

/** Marks the file as ours, so another app's JSON is refused rather than read. */
export const BACKUP_FORMAT = "focuspond.backup";

/** The Dexie version this app writes. Keep in step with `FocusPondDB`. */
export const BACKUP_SCHEMA_VERSION = 5;

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  counts: Record<TableName, number>;
  data: Record<TableName, unknown[]>;
};

/** Reads every table and returns the file's contents. */
export async function buildBackup(now: Date = new Date()): Promise<BackupFile> {
  const [tasks, moods, pomodoros, reflections] = await Promise.all([
    db.tasks.toArray(),
    db.moods.toArray(),
    db.pomodoros.toArray(),
    db.reflections.toArray(),
  ]);

  const data = { tasks, moods, pomodoros, reflections };

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    counts: {
      tasks: tasks.length,
      moods: moods.length,
      pomodoros: pomodoros.length,
      reflections: reflections.length,
    },
    data,
  };
}

/** `focuspond-backup-2026-12-03.json` — sortable, and obvious in a downloads folder. */
export function backupFilename(now: Date = new Date()): string {
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  return `focuspond-backup-${date}.json`;
}

export type ParseResult =
  | { ok: true; backup: BackupFile }
  | { ok: false; reason: "unreadable" | "foreign" | "newer" };

/**
 * Reads a file back, with the dates revived.
 *
 * Three ways to say no, because they need different advice: it is not JSON at
 * all, it is somebody else's JSON, or it was written by a later version of
 * FocusPond than this one — which could hold fields this build has never heard
 * of, and half-importing those is worse than refusing.
 *
 * An **older** file is accepted. Every schema change so far has added or
 * rewritten fields that the app already tolerates missing, and refusing a
 * reader their own older backup to avoid a hypothetical is the wrong trade.
 */
export function parseBackup(text: string): ParseResult {
  let raw: unknown;

  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: "unreadable" };
  }

  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT || !isRecord(raw.data)) {
    return { ok: false, reason: "foreign" };
  }

  const schemaVersion = Number(raw.schemaVersion);
  if (!Number.isFinite(schemaVersion)) return { ok: false, reason: "foreign" };
  if (schemaVersion > BACKUP_SCHEMA_VERSION)
    return { ok: false, reason: "newer" };

  const data = {} as Record<TableName, unknown[]>;
  const counts = {} as Record<TableName, number>;

  for (const table of TABLES) {
    const rows = (raw.data as Record<string, unknown>)[table];
    // A table missing entirely is fine: an older file, or a reader who never
    // used that part of the app. An empty table is a true answer.
    const list = Array.isArray(rows) ? rows : [];

    data[table] = list.map((row) => reviveDates(row, DATE_FIELDS[table]));
    counts[table] = data[table].length;
  }

  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      schemaVersion,
      exportedAt: String(raw.exportedAt ?? ""),
      counts,
      data,
    },
  };
}

/**
 * Writes a backup over everything currently stored. **Replaces, never merges.**
 *
 * Merging would have to answer "is this task the same as that one?" across two
 * devices, and it cannot: ids are Dexie auto-increment, so both laptops have a
 * task `1` that are different tasks. That is the same defect
 * `docs/features/sync.md` records about `client_id`, and fixing it properly
 * means stable ids on every row — a schema change, and the first real step
 * into sync rather than a backup button.
 *
 * One transaction across all four tables, so a failure half way leaves the
 * device as it was rather than holding a part of each.
 */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await db.transaction(
    "rw",
    db.tasks,
    db.moods,
    db.pomodoros,
    db.reflections,
    async () => {
      await Promise.all([
        db.tasks.clear(),
        db.moods.clear(),
        db.pomodoros.clear(),
        db.reflections.clear(),
      ]);

      await Promise.all([
        db.tasks.bulkAdd(backup.data.tasks as never[]),
        db.moods.bulkAdd(backup.data.moods as never[]),
        db.pomodoros.bulkAdd(backup.data.pomodoros as never[]),
        db.reflections.bulkAdd(backup.data.reflections as never[]),
      ]);
    }
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Turns the named fields back into `Date`s, leaving everything else alone. */
function reviveDates(row: unknown, fields: readonly string[]): unknown {
  if (!isRecord(row)) return row;

  const revived: Record<string, unknown> = { ...row };

  for (const field of fields) {
    const value = revived[field];
    if (typeof value !== "string") continue;

    const date = new Date(value);
    // An unparseable string is left as it was: a wrong date is worse than an
    // odd one, and `Invalid Date` poisons every comparison it touches.
    if (!Number.isNaN(date.getTime())) revived[field] = date;
  }

  return revived;
}
