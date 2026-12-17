import { describe, expect, it } from "vitest";

import { MAX_PASTED_TASKS, parseTaskList } from "./paste";

describe("parseTaskList", () => {
  it("takes one task per line", () => {
    expect(parseTaskList("Finish the deck\nCall the supplier")).toEqual([
      "Finish the deck",
      "Call the supplier",
    ]);
  });

  it("keeps the order they were written in", () => {
    expect(parseTaskList("Third\nFirst\nSecond")).toEqual([
      "Third",
      "First",
      "Second",
    ]);
  });

  /** Nobody means to paste the bullet. */
  it("strips the list markers people paste without noticing", () => {
    const pasted = [
      "- Hyphen bullet",
      "* Asterisk bullet",
      "• Typographic bullet",
      "1. Numbered",
      "2) Also numbered",
    ].join("\n");

    expect(parseTaskList(pasted)).toEqual([
      "Hyphen bullet",
      "Asterisk bullet",
      "Typographic bullet",
      "Numbered",
      "Also numbered",
    ]);
  });

  /** Markers stack: a GitHub issue or Notion export gives both at once. */
  it("strips a checkbox, with or without a bullet in front of it", () => {
    expect(
      parseTaskList("- [ ] Review the PR\n[x] Ship it\n[] Tidy up")
    ).toEqual(["Review the PR", "Ship it", "Tidy up"]);
  });

  it("ignores blank lines and stray whitespace", () => {
    expect(parseTaskList("  Finish the deck  \n\n\n   \nCall back")).toEqual([
      "Finish the deck",
      "Call back",
    ]);
  });

  it("handles the line endings a Windows clipboard produces", () => {
    expect(parseTaskList("First\r\nSecond")).toEqual(["First", "Second"]);
  });

  /**
   * A list copied out of another app often repeats itself, and adding the same
   * row twice is never what was meant. Duplicates *against the board* are left
   * alone — that is the reader's call from the preview.
   */
  it("drops repeats within the paste, ignoring case", () => {
    expect(
      parseTaskList("Email Ada\nemail ada\nEMAIL ADA\nSomething else")
    ).toEqual(["Email Ada", "Something else"]);
  });

  it("leaves punctuation inside a title alone", () => {
    expect(parseTaskList("Reply to Ada — re: Q4 (urgent)")).toEqual([
      "Reply to Ada — re: Q4 (urgent)",
    ]);
  });

  /** A hyphen mid-sentence is not a bullet. */
  it("only strips a marker at the start of the line", () => {
    expect(parseTaskList("Plan the off-site")).toEqual(["Plan the off-site"]);
  });

  it("gives nothing back for an empty paste", () => {
    expect(parseTaskList("")).toEqual([]);
    expect(parseTaskList("   \n\n  ")).toEqual([]);
  });

  /** A whole document pasted by mistake is a mistake, not a plan. */
  it("stops at the limit rather than adding hundreds of rows", () => {
    const many = Array.from({ length: 200 }, (_, i) => `Task ${i}`).join("\n");

    expect(parseTaskList(many)).toHaveLength(MAX_PASTED_TASKS);
  });

  it("truncates a line long enough to be an accident", () => {
    const [title] = parseTaskList("x".repeat(500));

    expect(title.length).toBeLessThanOrEqual(200);
  });
});
