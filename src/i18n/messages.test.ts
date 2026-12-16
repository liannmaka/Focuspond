import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { locales, defaultLocale, namespaces } from "@/i18n/config";

const MESSAGES_DIR = join(process.cwd(), "src", "i18n", "messages");

type Json = Record<string, unknown>;

function readNamespace(locale: string, ns: string): Json {
  const file = join(MESSAGES_DIR, locale, `${ns}.json`);
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, "utf8")) as Json;
}

/** Flatten a nested message object into dot-separated leaf keys. */
function flatten(obj: Json, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return flatten(value as Json, path);
    }
    return [path];
  });
}

function keysFor(locale: string): Set<string> {
  return new Set(
    namespaces.flatMap((ns) => flatten(readNamespace(locale, ns), ns))
  );
}

const englishKeys = keysFor(defaultLocale);
const otherLocales = locales.filter((l) => l !== defaultLocale);

describe("i18n message catalogs", () => {
  it("English (source of truth) defines keys for every namespace", () => {
    expect(englishKeys.size).toBeGreaterThan(0);
  });

  // Non-English locales may omit keys (they fall back to English), but must not
  // introduce keys that don't exist in English — that would be a typo/stale key.
  it.each(otherLocales)(
    "locale '%s' has no keys missing from English",
    (locale) => {
      const extra = [...keysFor(locale)].filter((k) => !englishKeys.has(k));
      expect(extra, `Unknown keys in ${locale}: ${extra.join(", ")}`).toEqual(
        []
      );
    }
  );

  // Missing keys fall back to English silently, which is the right runtime
  // behaviour and the wrong development one: the Pidgin catalogs sat 193
  // strings short while the app rendered English in their place and said
  // nothing. With two locales the debt is payable, so it is not allowed to
  // accrue. Adding an English string means adding its Pidgin string.
  it.each(otherLocales)(
    "locale '%s' translates every English key",
    (locale) => {
      const theirs = keysFor(locale);
      const missing = [...englishKeys].filter((k) => !theirs.has(k));
      expect(
        missing,
        `${missing.length} key(s) missing from ${locale}: ${missing.join(", ")}`
      ).toEqual([]);
    }
  );
});

/**
 * Every message is rendered through the real next-intl runtime, in every
 * locale, at three plural counts.
 *
 * A translation can be present, spelled correctly and still broken: drop the
 * `{count}` from a plural, write `{tittle}`, or lose a closing brace, and
 * next-intl does not throw — it reports an error and renders the raw key path.
 * On screen that reads as a blank or a stray `tasks.list.left`, which is
 * exactly what a reader cannot report usefully. Key-presence checks cannot see
 * any of it, because the key is present.
 */
describe("i18n message rendering", () => {
  interface Message {
    key: string;
    text: string;
    /** Array members are read with `t.raw()`, which never formats ICU. */
    raw: boolean;
  }

  function entriesFor(locale: string, ns: string): Message[] {
    const walk = (value: unknown, path: string, raw: boolean): Message[] => {
      if (Array.isArray(value)) {
        // An array reaches the screen through t.raw(), element by element.
        return value.flatMap((item, i) => walk(item, `${path}.${i}`, true));
      }
      if (value && typeof value === "object") {
        return Object.entries(value as Json).flatMap(([key, child]) =>
          walk(child, path ? `${path}.${key}` : key, raw)
        );
      }
      return [{ key: path, text: String(value), raw }];
    };
    return walk(readNamespace(locale, ns), "", false);
  }

  // Numbers satisfy both plural selectors and plain placeholders, so one bag
  // covers every argument. The names come from ENGLISH, never from the locale
  // under test: harvesting them from the translation would hand `{titel}` a
  // value of its own and render the typo as "1" instead of failing. Names the
  // regex picks up from inside a plural branch are unused extras, which
  // next-intl ignores.
  function valuesFor(ns: string, count: number) {
    const bag: Record<string, number> = {};
    for (const { text } of entriesFor(defaultLocale, ns)) {
      for (const [, name] of text.matchAll(/\{\s*([A-Za-z][A-Za-z0-9_]*)/g)) {
        bag[name] = 1;
      }
    }
    bag.count = count;
    return bag;
  }

  it.each(locales.flatMap((l) => namespaces.map((ns) => [l, ns] as const)))(
    "%s/%s renders every message",
    (locale, ns) => {
      const messages = entriesFor(locale, ns);
      if (messages.length === 0) return; // namespace legitimately absent
      const failures: string[] = [];

      // t.raw() hands the string straight to React, so a placeholder written
      // into one is not substituted — it reaches the reader as "{count}".
      for (const { key, text, raw } of messages) {
        if (raw && text.includes("{")) {
          failures.push(`${ns}.${key} is read raw but holds a placeholder`);
        }
      }

      for (const count of [0, 1, 5]) {
        const t = createTranslator({
          locale,
          namespace: ns,
          messages: { [ns]: readNamespace(locale, ns) },
          onError: (error) => failures.push(`${error.code}: ${error.message}`),
        });

        for (const { key, raw } of messages) {
          if (raw) continue;
          // @ts-expect-error -- keys are read from disk, not the typed union
          const rendered = String(t(key, valuesFor(ns, count)));
          if (rendered.includes("{")) {
            failures.push(`${ns}.${key} left a placeholder: ${rendered}`);
          }
          if (rendered === `${ns}.${key}`) {
            failures.push(`${ns}.${key} rendered as its own key path`);
          }
        }
      }

      expect(failures, failures.join("\n")).toEqual([]);
    }
  );
});
