// Spec 019: what differs between the Plaid sets.
import { describe, expect, it } from "vitest";
import { plaidEnvironment } from "./plaid-environment.ts";

describe("plaidEnvironment", () => {
  it("keeps the sandbox apart", () => {
    expect(plaidEnvironment("sandbox")).toStrictEqual({
      baseUrl: "https://sandbox.plaid.com", secretName: "PLAID_SECRET",
      itemsFile: "plaid-items.sandbox.json", slotsFile: null,
    });
  });

  it("names production's own address, secret and files", () => {
    expect(plaidEnvironment("production")).toStrictEqual({
      baseUrl: "https://production.plaid.com", secretName: "PLAID_PRODUCTION_SECRET",
      itemsFile: "plaid-items.production.json", slotsFile: "plaid-slots.production.json",
    });
  });
});
