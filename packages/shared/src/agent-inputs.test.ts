import { describe, expect, it } from "vitest";
import { accountsInput, cashFlowInput, moneyFlowInput, transactionsInput } from "./agent-inputs.ts";
import { AGENT_SESSION_NAME, agentSessionSchema } from "./agent-session.ts";

const paths = (schema: { safeParse(value: unknown): { error?: { issues: { path: PropertyKey[] }[] } } }, value: unknown) =>
  schema.safeParse(value).error?.issues.map((issue) => issue.path.join("."));

describe("input schemas", () => {
  it("fill in defaults", () => {
    expect(accountsInput.parse({})).toEqual({});
    expect(transactionsInput.parse({})).toEqual({ limit: 25, offset: 0 });
    expect(cashFlowInput.parse({})).toEqual({ months: 12 });
    expect(moneyFlowInput.parse({})).toEqual({ groupBy: "category", limit: 20 });
  });

  it.each([accountsInput, transactionsInput, cashFlowInput, moneyFlowInput])("reject unknown fields", (schema) => {
    expect(schema.safeParse({ extra: 1 }).success).toBe(false);
  });

  it.each([
    [transactionsInput, "limit", 0],
    [transactionsInput, "limit", 101],
    [transactionsInput, "limit", 1.5],
    [transactionsInput, "offset", -1],
    [transactionsInput, "offset", 1_000_001],
    [transactionsInput, "accountId", ""],
    [transactionsInput, "accountId", "a".repeat(201)],
    [transactionsInput, "search", ""],
    [transactionsInput, "search", "a".repeat(101)],
    [transactionsInput, "category", "Card payment"],
    [transactionsInput, "from", "2026-02-29"],
    [transactionsInput, "to", "2026-13-01"],
    [cashFlowInput, "months", 0],
    [cashFlowInput, "months", 37],
    [cashFlowInput, "toMonth", "2026-13"],
    [cashFlowInput, "toMonth", "2026-00"],
    [cashFlowInput, "toMonth", "2026-1"],
    [moneyFlowInput, "limit", 0],
    [moneyFlowInput, "limit", 101],
    [moneyFlowInput, "groupBy", "account"],
    [moneyFlowInput, "from", "2026-04-31"],
  ] as const)("reject %#: %s out of range", (schema, key, value) => {
    expect(paths(schema, { [key]: value })).toEqual([key]);
  });

  it.each([transactionsInput, moneyFlowInput])("reject from after to", (schema) => {
    expect(paths(schema, { from: "2026-02-02", to: "2026-02-01" })).toEqual(["from"]);
    expect(schema.safeParse({ from: "2026-02-01", to: "2026-02-01" }).success).toBe(true);
  });
});

describe("agent session", () => {
  const good = { port: 4827, token: "0a".repeat(32) };

  it("accepts a port and a 64 character lowercase hex token", () => {
    expect(AGENT_SESSION_NAME).toBe("agent-session.json");
    expect(agentSessionSchema.parse(good)).toEqual(good);
  });

  it.each([
    { ...good, port: 0 },
    { ...good, port: 65536 },
    { ...good, port: "4827" },
    { ...good, token: "0A".repeat(32) },
    { ...good, token: "a".repeat(63) },
    { ...good, token: "a".repeat(65) },
    { ...good, host: "evil.example" },
    {},
  ])("rejects %#", (value) => {
    expect(agentSessionSchema.safeParse(value).success).toBe(false);
  });
});
