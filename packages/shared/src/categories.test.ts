import { describe, expect, it } from "vitest";
import { CATEGORIES, normalizeCategoryName } from "./categories.ts";
import { categoriesSchema } from "./schemas.ts";

describe("normalizeCategoryName", () => {
  it.each([
    ["Kids", "Kids"],
    ["  Kids   and  pets ", "Kids and pets"],
    ["Cafe\u0301", "Caf\u00e9"],
    ["<img src=x>", "<img src=x>"],
    ["constructor", "constructor"],
    ["401k", "401k"],
    ["x".repeat(40), "x".repeat(40)],
  ])("stores %j as %j", (raw, name) => {
    expect(normalizeCategoryName(raw)).toBe(name);
    expect(normalizeCategoryName(name)).toBe(name);
  });

  it.each([
    "", "   ", "---", "x".repeat(41), "a\u0000b", "a\u202eb", "a\u200bb", "Unlabeled", "UNLABELED", "__proto__",
    "Dining", "card_payment", "Card Payment", "Loan  payment",
  ])("refuses %j", (raw) => {
    expect(normalizeCategoryName(raw)).toBeNull();
  });

  it("refuses every built-in name", () => {
    for (const category of CATEGORIES) expect(normalizeCategoryName(category.toUpperCase())).toBeNull();
  });
});

describe("categoriesSchema", () => {
  it("takes up to 50 different names", () => {
    const names = Array.from({ length: 50 }, (_, i) => `C${i}`);
    expect(categoriesSchema.safeParse(names).success).toBe(true);
    expect(categoriesSchema.safeParse([...names, "more"]).success).toBe(false);
    expect(categoriesSchema.safeParse(["Kids", "kids"]).success).toBe(false);
  });
});
