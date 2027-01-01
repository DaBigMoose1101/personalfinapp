// 025 review round 1: spacing the DOM tests can't see.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");

describe("chart spacing", () => {
  it("keeps a gap below the add button and the notes above the first chart", () => {
    expect(styles).toMatch(
      /section\[aria-labelledby="charts-heading"\] > button,\s*section\[aria-labelledby="charts-heading"\] > p\.note \{\s*margin-bottom: 1rem;\s*\}/);
  });

  it("keeps the cash flow chart and table apart without a legend", () => {
    expect(styles).toMatch(
      /section\[aria-labelledby="cash-flow-heading"\] \.table-scroll \+ \.table-scroll \{\s*margin-top: 0\.75rem;\s*\}/);
  });

  it("puts the remove confirmation on its own row", () => {
    expect(styles).toMatch(/\.chart-actions \.bank-confirm \{\s*flex-basis: 100%;\s*margin-bottom: 0;\s*\}/);
  });
});
