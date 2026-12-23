import { describe, expect, it } from "vitest";
import { cleanMerchant, effectiveLabels, merchantChoices, ruleEffect, type LabelSources } from "./labels.ts";
import type { Category, Label, Transaction } from "./schemas.ts";

function tx(id: string, merchant: string | null): Transaction {
  return {
    id, accountId: "a", date: "2026-01-01", amountCents: -100, description: "D", merchant, pending: false,
    pendingTransactionId: null,
  };
}
const user = (category: Category): Label => ({ category, setBy: "user" });
const agent = (category: Category): Label => ({ category, setBy: "agent" });

function sources(
  transactions: Transaction[],
  labels: [string, Label][] = [],
  rules: [string, Category][] = [],
): LabelSources {
  return { transactions, labels: Object.fromEntries(labels), rules: Object.fromEntries(rules) };
}

describe("cleanMerchant", () => {
  it("cleans bank text and gives null for nothing", () => {
    expect(cleanMerchant(null)).toBeNull();
    expect(cleanMerchant("   ")).toBeNull();
    expect(cleanMerchant("Shop")).toBe("Shop");
    expect(cleanMerchant("Shop 1234567890123456")).toBe("Shop [number]");
  });
});

describe("effectiveLabels", () => {
  it("prefers the user, then a rule, then the agent, then nothing", () => {
    const s = sources(
      [tx("mine", "Shop"), tx("ruled", "Shop"), tx("agentRuled", "Shop"), tx("agentOnly", "Cafe"), tx("none", "Cafe")],
      [["mine", user("dining")], ["agentRuled", agent("travel")], ["agentOnly", agent("health")]],
      [["Shop", "shopping"]],
    );
    expect(effectiveLabels(s)).toEqual({
      mine: user("dining"),
      ruled: user("shopping"),
      agentRuled: user("shopping"),
      agentOnly: agent("health"),
    });
  });

  it("matches the whole cleaned merchant, with letter case", () => {
    const s = sources(
      [tx("a", "Shop 1234567890123456"), tx("b", "shop [number]"), tx("c", "Shop [number] Two"), tx("d", "  Shop [number] ")],
      [],
      [["Shop [number]", "fees"]],
    );
    expect(Object.keys(effectiveLabels(s)).sort()).toEqual(["a", "d"]);
  });

  it("matches no rule without a merchant", () => {
    const s = sources([tx("a", null), tx("b", "  ")], [["a", agent("fees")]], [["null", "dining"], ["", "travel"]]);
    expect(effectiveLabels(s)).toEqual({ a: agent("fees") });
  });

  it("is safe with ids and merchants named constructor", () => {
    expect(effectiveLabels(sources([tx("constructor", "constructor")]))).toEqual({});
    const s = sources([tx("constructor", "constructor"), tx("toString", "toString")], [], [["constructor", "dining"]]);
    expect(Object.entries(effectiveLabels(s))).toEqual([["constructor", user("dining")]]);
  });

  it("leaves out labels of missing transactions and changes no input", () => {
    const s = sources([tx("a", "Shop")], [["gone", user("fees")], ["a", agent("travel")]], [["Shop", "dining"]]);
    const before = structuredClone(s);
    expect(effectiveLabels(s)).toEqual({ a: user("dining") });
    expect(s).toEqual(before);
  });
});

describe("ruleEffect", () => {
  const s = sources(
    [tx("mine", "Shop"), tx("agentSame", "Shop"), tx("agentOther", "Shop"), tx("bare", "Shop"), tx("x", "shop"), tx("n", null)],
    [["mine", user("dining")], ["agentSame", agent("shopping")], ["agentOther", agent("travel")]],
  );

  it("counts matches and the ones that would change", () => {
    const before = structuredClone(s);
    expect(ruleEffect(s, "Shop", "shopping")).toEqual({ matching: 4, changing: 2 });
    expect(ruleEffect(s, "Shop", "dining")).toEqual({ matching: 4, changing: 3 });
    expect(s).toEqual(before);
  });

  it("counts against the current rules", () => {
    const ruled = { ...s, rules: Object.fromEntries([["Shop", "shopping" as const]]) };
    expect(ruleEffect(ruled, "Shop", "shopping")).toEqual({ matching: 4, changing: 0 });
    expect(ruleEffect(ruled, "Shop", "fees")).toEqual({ matching: 4, changing: 3 });
  });

  it("matches cleaned text, never a null merchant, and handles constructor", () => {
    expect(ruleEffect(s, "SHOP", "fees")).toEqual({ matching: 0, changing: 0 });
    expect(ruleEffect(s, "null", "fees")).toEqual({ matching: 0, changing: 0 });
    expect(ruleEffect(s, "constructor", "fees")).toEqual({ matching: 0, changing: 0 });
    const odd = sources([tx("constructor", "constructor"), tx("m", "A 1234567890123456")]);
    expect(ruleEffect(odd, "constructor", "fees")).toEqual({ matching: 1, changing: 1 });
    expect(ruleEffect(odd, "A [number]", "fees")).toEqual({ matching: 1, changing: 1 });
  });
});

describe("merchantChoices", () => {
  it("counts only the user's labels, and uses the single choice", () => {
    const s = sources(
      [tx("a", "Shop"), tx("b", "Shop 1"), tx("c", "Shop"), tx("d", "Shop"), tx("e", "Agent Only"), tx("f", null), tx("g", "Bare")],
      [["a", user("Kids")], ["b", user("fees")], ["c", user("Kids")], ["d", agent("travel")], ["e", agent("travel")], ["f", user("fees")]],
    );
    const before = structuredClone(s);
    expect(merchantChoices(s)).toEqual([
      { merchant: "Shop", use: "Kids", conflicting: false, rule: null, choices: [{ category: "Kids", count: 2 }] },
      { merchant: "Shop 1", use: "fees", conflicting: false, rule: null, choices: [{ category: "fees", count: 1 }] },
    ]);
    expect(s).toEqual(before);
  });

  it("gives no category when choices conflict, unless a rule decides", () => {
    const labels: [string, Label][] = [["a", user("travel")], ["b", user("Kids")], ["c", user("Kids")], ["d", user("dining")]];
    const txs = ["a", "b", "c", "d"].map((id) => tx(id, "Shop"));
    const choices = [{ category: "Kids", count: 2 }, { category: "dining", count: 1 }, { category: "travel", count: 1 }];
    expect(merchantChoices(sources(txs, labels))).toEqual([{ merchant: "Shop", use: null, conflicting: true, rule: null, choices }]);
    expect(merchantChoices(sources(txs, labels, [["Shop", "fees"]]))).toEqual([
      { merchant: "Shop", use: "fees", conflicting: false, rule: "fees", choices },
    ]);
  });

  it("lists rules, cleans merchants and is safe with constructor", () => {
    const s = sources(
      [tx("constructor", "constructor"), tx("x", "Pay 1234567890"), tx("y", "toString")],
      [["constructor", user("fees")], ["x", user("fees")], ["gone", user("fees")]],
      [["Zed", "dining"]],
    );
    expect(merchantChoices(s).map((m) => [m.merchant, m.use])).toEqual([
      ["Pay [number]", "fees"], ["Zed", "dining"], ["constructor", "fees"],
    ]);
  });
});
