// The inputs of the read tools, checked by both the MCP server and the local server.
import { z } from "zod";
import { CATEGORIES } from "./schemas.ts";

const date = z.iso.date();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const fromNotAfterTo = (value: { from?: string; to?: string }) =>
  value.from === undefined || value.to === undefined || value.from <= value.to;
const FROM_AFTER_TO = { path: ["from"], message: "from must not be later than to" };

export const accountsInput = z.strictObject({});

export const transactionsInput = z
  .strictObject({
    from: date.optional().describe("First date to include, YYYY-MM-DD"),
    to: date.optional().describe("Last date to include, YYYY-MM-DD"),
    accountId: z.string().min(1).max(200).optional().describe("An account id from get_accounts"),
    category: z.enum([...CATEGORIES, "unlabeled"]).optional(),
    search: z.string().min(1).max(100).optional().describe("Words to find in the merchant or description"),
    limit: z.int().min(1).max(100).default(25),
    offset: z.int().min(0).max(1_000_000).default(0),
  })
  .refine(fromNotAfterTo, FROM_AFTER_TO);

export const cashFlowInput = z.strictObject({
  toMonth: month.optional().describe("Newest month to include, YYYY-MM"),
  months: z.int().min(1).max(36).default(12),
});

export const moneyFlowInput = z
  .strictObject({
    from: date.optional().describe("First date to include, YYYY-MM-DD"),
    to: date.optional().describe("Last date to include, YYYY-MM-DD"),
    groupBy: z.enum(["category", "merchant"]).default("category").describe("How to group money going out"),
    limit: z.int().min(1).max(100).default(20).describe("Most groups to list on each side"),
  })
  .refine(fromNotAfterTo, FROM_AFTER_TO);

export type TransactionsInput = z.output<typeof transactionsInput>;
export type CashFlowInput = z.output<typeof cashFlowInput>;
export type MoneyFlowInput = z.output<typeof moneyFlowInput>;
