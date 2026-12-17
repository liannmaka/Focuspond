# Getting tasks in

FocusPond is a companion, not a replacement. The work people owe lives in
Todoist, a work tracker, an email, or their head — and retyping six of those
through a form every morning, at the moment they are trying to start, is where
companion apps get abandoned in week two.

Two routes in, aimed at two different moments. Neither needs an API key, an
OAuth secret or a server, which is the point: there is nothing to keep running.

## Paste a list — "set up my day"

Beside **Add task** on every list. One task per line:

```
Finish the Q4 deck
- [ ] Review Tunde's PR
1. Book the flights
```

`parseTaskList` (`src/features/tasks/lib/paste.ts`) strips bullets, numbering
and markdown checkboxes, including stacked ones; skips blank lines; handles
Windows line endings; drops repeats **within the paste**, ignoring case; and
caps at 50.

Duplicates against tasks already on the board are left alone. That is the
reader's call to make from the preview, not ours to make silently.

Effort and estimate stay at their plain defaults. A pasted line says nothing
about how heavy the work is, and a guess would be read back later as a
judgement the reader made — which the frog ranking then acts on.

## A URL that adds a task — "capture this now"

```
/home/today?add=Call%20the%20bank
/home/backlog?add=Look%20into%20the%20new%20API
```

Because it is only a URL, anything that can open one becomes a capture tool:

| Tool               | How                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| iOS Shortcut       | Takes text (or shared text) and opens the URL. Put it in the share sheet and any app can send a task. |
| Chrome address bar | Settings → Search engines → add a site search with `%s`. Keyword `fp`, then `fp finish the deck`.     |
| Bookmarklet        | One click turns the current page title into a task.                                                   |
| Raycast / Alfred   | A keyword command that opens the URL.                                                                 |

Later it is also what Android's `share_target` needs, so a PWA share sheet
entry is a manifest change rather than a feature.

### The hazard, and the two lines that handle it

**A URL that writes is unusual, and browsers revisit URLs freely** — refresh,
Back, a tab restored after a crash, a bookmark clicked next week. Each of those
would add the task again, and the reader would collect duplicates without doing
anything wrong.

So `useQuickAdd` strips the parameter the moment it reads it:

- `replaceState`, not push, so the writing URL never enters history where Back
  could find it.
- **Synchronously, before anything is awaited.** This is what makes a second
  run of the effect harmless, which matters because React runs effects twice
  under StrictMode in development: the second pass reads a clean address bar
  and returns.

Move that strip after the `await` and every captured task arrives in pairs on a
dev machine and singly in production. `useQuickAdd.test.tsx` holds the ordering
with a test that mounts two instances in one commit — the same shape as a
double invocation, and the only test in the file that fails when the order is
wrong.
