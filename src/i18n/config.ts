/**
 * Central locale configuration for FocusPond's i18n ("Vibe Switcher").
 *
 * Two languages, deliberately. English is the calm default and Nigerian Pidgin
 * carries the relaxed vibe — the pair the Vibe Switcher was actually for.
 *
 * Igbo, Yoruba, Hausa and French were cut. They were written without fluent
 * speakers and nobody could verify them, which made them a liability wearing a
 * feature's clothes: an English interface tells a Yoruba speaker nothing bad
 * about this app, while unchecked Yoruba tells them it shipped unread. They
 * also made every copy change a silent debt — a hero rewrite once left five
 * locales still selling the previous positioning.
 *
 * The machinery stays, and adding a locale back is a folder plus two lines, so
 * this is a decision about what can be *maintained*, not about reach. Locale
 * codes are BCP-47 so they map directly onto the <html lang> attribute.
 */

export const locales = ["en", "pcm"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/**
 * Message namespaces, each a JSON file per locale
 * (`src/i18n/messages/{locale}/{namespace}.json`). Add new surfaces here as the
 * app grows; the loader merges them into one message tree per request.
 */
export const namespaces = [
  "common",
  "nav",
  "marketing",
  "mood",
  "tasks",
  "focus",
  "progress",
] as const;

export type Namespace = (typeof namespaces)[number];

/** Cookie that persists the reader's chosen locale (read server-side to avoid a flash). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

export interface LanguageConfig {
  /** BCP-47 code, also the messages folder name and <html lang> value. */
  code: Locale;
  /** English display name. */
  name: string;
  /** Endonym — how the language names itself; used as the switcher label. */
  nativeName: string;
  /** On-brand "Vibe Switcher" descriptor shown alongside select locales. */
  vibeLabel?: string;
}

/** Drives the LanguageSwitcher dropdown (nativeName is the label). */
export const SUPPORTED_LANGUAGES: LanguageConfig[] = [
  { code: "en", name: "English", nativeName: "English", vibeLabel: "Calm" },
  {
    code: "pcm",
    name: "Nigerian Pidgin",
    nativeName: "Naijá",
    vibeLabel: "Relaxed",
  },
];

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}
