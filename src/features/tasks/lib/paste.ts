/**
 * Turning a pasted list into tasks.
 *
 * The adoption problem this solves: FocusPond is a companion, not a
 * replacement. The work people actually owe lives in Todoist, a work tracker,
 * an email, or their head — and retyping six of them through a form every
 * morning, at the exact moment they are trying to start, is where companion
 * apps get abandoned in week two.
 *
 * Copy and paste is the one integration every source supports. No OAuth, no
 * server to hold a client secret, no per-app importer: whatever they can
 * select, they can bring. It does not remove double entry, it collapses it
 * from eight acts of typing into one, which is the difference between
 * annoying and fine.
 */

/** More than this from one paste is a mistake, not a plan. */
export const MAX_PASTED_TASKS = 50;

/**
 * Nobody's task is this long; a wall of text pasted by accident is. Shared
 * with the quick-add URL, where the same accident arrives from a clipboard.
 */
export const MAX_TITLE_LENGTH = 200;

/**
 * List markers people paste without meaning to, stripped from the front.
 *
 * Covers the shapes that arrive in practice: hyphen and asterisk bullets,
 * typographic bullets, `1.` and `1)` numbering, and markdown checkboxes from
 * a GitHub issue or a Notion export — on their own or stacked, as
 * `- [ ] thing` is.
 */
const LEADING_MARKER = /^\s*(?:[-*•‣▪–—]|\d+[.)])\s+/;
const LEADING_CHECKBOX = /^\s*\[[ xX]?\]\s*/;

/**
 * The titles in a pasted block, in the order they were written.
 *
 * Duplicates **within the paste** are dropped, ignoring case: a list copied
 * out of another app often repeats itself, and adding the same row twice is
 * never what was meant. Duplicates against tasks already on the board are
 * left alone — that is the reader's call to make from the preview, not ours
 * to make silently.
 */
export function parseTaskList(text: string): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    const title = cleanLine(line);
    if (!title) continue;

    const key = title.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);

    titles.push(title);

    if (titles.length === MAX_PASTED_TASKS) break;
  }

  return titles;
}

function cleanLine(line: string): string {
  // Markers can stack: "- [ ] Review the PR" is a bullet and a checkbox.
  const withoutMarkers = line
    .replace(LEADING_MARKER, "")
    .replace(LEADING_CHECKBOX, "")
    .trim();

  return withoutMarkers.slice(0, MAX_TITLE_LENGTH).trim();
}
