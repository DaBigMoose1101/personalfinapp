// The inputs of the tools and of the dashboard's changes. The MCP server and the local server
// check the tools' inputs with the same schemas.
import { z } from "zod";
import { MAX_CHAT_TEXT } from "./chat.ts";
import { categorySchema, chartFields, checkChartFields } from "./schemas.ts";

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
    category: z.union([z.literal("unlabeled"), categorySchema]).optional().describe('A category name from get_categories, or "unlabeled"'),
    search: z.string().min(1).max(100).optional().describe("Words to find in the merchant or description"),
    limit: z.int().min(1).max(100).default(25),
    offset: z.int().min(0).max(1_000_000).default(0),
  })
  .refine(fromNotAfterTo, FROM_AFTER_TO);

export const categoriesInput = z.strictObject({
  merchant: z.string().min(1).max(240).optional().describe("Only the user's choices for this merchant, copied exactly"),
});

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

/** A name that can't be used as an object key without surprises. */
const notProto = (value: string) => value !== "__proto__";
const transactionId = z.string().min(1).max(200).refine(notProto).describe("A transaction id from list_transactions");
const merchant = z.string().min(1).max(240).refine(notProto).describe("A merchant, copied exactly from list_transactions");
const oneLabel = z.strictObject({ transactionId, category: categorySchema });

export const labelTransactionsInput = z.strictObject({
  labels: z
    .array(oneLabel)
    .min(1)
    .max(100)
    .refine((items) => new Set(items.map((item) => item.transactionId)).size === items.length, {
      message: "Each transactionId may appear only once",
    }),
});
export const proposeRuleInput = z.strictObject({ merchant, category: categorySchema });
export const setLabelInput = oneLabel;
/** The name is checked further by addCategory, which can say what is wrong with it. */
export const addCategoryInput = z.strictObject({ name: z.string().min(1).max(200) });
export const proposalIdInput = z.strictObject({ id: z.uuid() });
export const removeRuleInput = z.strictObject({ merchant });

/** What the dashboard chat's requests carry. */
export const chatSendInput = z.strictObject({ text: z.string().trim().min(1).max(MAX_CHAT_TEXT) });
export const chatEmptyInput = z.strictObject({});

const chartId = z.uuid().describe("A chart id from list_charts");

export const saveChartInput = z
  .strictObject({
    chartId: chartId.optional().describe("A chart id from list_charts, to change that chart instead of adding one"),
    title: chartFields.title.describe("The chart's heading, 1 to 80 characters of plain text"),
    type: chartFields.type.describe('"line" needs groupBy "month"'),
    show: chartFields.show.describe(
      'What to draw: money "in", "out" or "net". groupBy "category" needs exactly ["out"]; groupBy "merchant" needs exactly ["in"] or ["out"]',
    ),
    groupBy: chartFields.groupBy.describe('"month" for change over time; "category" or "merchant" to compare groups'),
    months: chartFields.months.default(12).describe("How many of the newest months of data to cover"),
    category: chartFields.category.describe(
      "Only this category, a name from get_categories; not transfer, card_payment or loan_payment",
    ),
    merchant: chartFields.merchant.describe("Only this merchant, copied exactly from list_transactions"),
  })
  .superRefine(checkChartFields);
export const chartIdInput = z.strictObject({ chartId });
export const listChartsInput = z.strictObject({});

export type SaveChartInput = z.output<typeof saveChartInput>;
export type ChartIdInput = z.output<typeof chartIdInput>;
export type LabelTransactionsInput = z.output<typeof labelTransactionsInput>;
export type ProposeRuleInput = z.output<typeof proposeRuleInput>;
export type SetLabelInput = z.output<typeof setLabelInput>;

export type CategoriesInput = z.output<typeof categoriesInput>;
export type TransactionsInput = z.output<typeof transactionsInput>;
export type CashFlowInput = z.output<typeof cashFlowInput>;
export type MoneyFlowInput = z.output<typeof moneyFlowInput>;
