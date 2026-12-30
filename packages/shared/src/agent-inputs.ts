// The inputs of the tools and of the dashboard's changes. The MCP server and the local server
// check the tools' inputs with the same schemas.
import { z } from "zod";
import { cleanBankText } from "./bank-text.ts";
import { CHAT_AGENTS, MAX_CHAT_TEXT, type ChatAgentId } from "./chat.ts";
import { EMAIL_PROVIDERS, type EmailProviderId } from "./email.ts";
import { EXPORT_DATA_SETS, EXPORT_FORMATS } from "./export.ts";
import { parseDollars, parseDollarsOrZero, parsePercent } from "./money.ts";
import { MAX_IMPORT_ROWS } from "./statement.ts";
import { budgetCategorySchema, categorySchema, chartFields, checkChartFields, checkMetricFields, goalNameSchema, metricFields, metricSpecSchema, receiptMerchantSchema } from "./schemas.ts";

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
const chatAgentId = z.enum(CHAT_AGENTS.map((a) => a.id) as [ChatAgentId, ...ChatAgentId[]]);
/** `agent` is the one the sender's screen names, so a message never goes to another provider. */
export const chatSendInput = z.strictObject({ text: z.string().trim().min(1).max(MAX_CHAT_TEXT), agent: chatAgentId });
export const chatEmptyInput = z.strictObject({});
export const chatAgentInput = z.strictObject({ agent: chatAgentId });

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

export const proposeMetricInput = z
  .strictObject({
    name: metricFields.name.describe("The metric's name, 1 to 60 characters of plain text"),
    operation: metricFields.operation.describe(
      '"sum" is a total, "average" an average per month, "count" a number of transactions, "ratio" a share of all money in or out, "change" the newest months against the ones before',
    ),
    of: metricFields.of.describe('Money "in", "out" or "net" (in minus out)'),
    ratioTo: metricFields.ratioTo.describe('Required for "ratio" and refused for every other operation: a share of all money "in" or "out"'),
    groupBy: metricFields.groupBy.default("none").describe(
      '"month" is not for "average" or "change"; "category" needs of "out"; "merchant" needs of "in" or "out"',
    ),
    months: metricFields.months.default(3).describe("How many of the newest months to cover"),
    fullMonths: metricFields.fullMonths.default(true).describe("Leave out the earliest and newest month, which may be partial"),
    category: metricFields.category.describe(
      "Only this category, a name from get_categories; not transfer, card_payment or loan_payment",
    ),
    merchant: metricFields.merchant.describe("Only this merchant, copied exactly from list_transactions"),
  })
  .superRefine(checkMetricFields);
export const addMetricInput = metricSpecSchema;
export const metricIdInput = z.strictObject({ id: z.uuid() });
export const metricsInput = z.strictObject({});

export type ProposeMetricInput = z.output<typeof proposeMetricInput>;
export type AddMetricInput = z.output<typeof addMetricInput>;
export type SaveChartInput = z.output<typeof saveChartInput>;
export type ChartIdInput = z.output<typeof chartIdInput>;
export type LabelTransactionsInput = z.output<typeof labelTransactionsInput>;
export type ProposeRuleInput = z.output<typeof proposeRuleInput>;
export type SetLabelInput = z.output<typeof setLabelInput>;

export type CategoriesInput = z.output<typeof categoriesInput>;
export type TransactionsInput = z.output<typeof transactionsInput>;
export type CashFlowInput = z.output<typeof cashFlowInput>;
export type MoneyFlowInput = z.output<typeof moneyFlowInput>;

/** Dollar text. refine, not transform, so the MCP JSON Schema still works; the server converts it. */
const dollars = z.string().max(20).refine((value) => parseDollars(value) !== null);
const budgetCategory = budgetCategorySchema.describe(
  "A category name from get_categories; not income, transfer, card_payment or loan_payment",
);
const goalName = goalNameSchema.describe("What the goal is for, 1 to 60 characters of plain text");

export const proposeBudgetInput = z.strictObject({
  category: budgetCategory,
  monthlyLimit: dollars.describe('The most to spend in a month, in dollars, such as "450.00"'),
});
export const proposeGoalInput = z.strictObject({
  name: goalName,
  targetAmount: dollars.describe('The amount to save, in dollars, such as "5000.00"'),
  targetDate: date.optional().describe("When to have it by, YYYY-MM-DD, in the future; leave out for no date"),
});
export const plansInput = z.strictObject({});
export const forecastInput = z.strictObject({});
export const spendingLimitInput = z.strictObject({});
export const debtPayoffInput = z.strictObject({});
export const costCutsInput = z.strictObject({});
/** Dollar text that may be zero. */
const dollarsOrZero = z.string().max(20).refine((value) => parseDollarsOrZero(value) !== null);
export const setExtraPaymentInput = z.strictObject({ extraPayment: dollarsOrZero });
export const setDebtTermsInput = z.strictObject({
  accountId: z.string().min(1).max(200),
  apr: z.string().max(20).refine((value) => parsePercent(value) !== null).nullable(),
  minimumPayment: dollarsOrZero.nullable(),
});
export const approveBudgetInput = z.strictObject({ id: z.uuid(), monthlyLimit: dollars });
export const approveGoalInput = z.strictObject({ id: z.uuid(), targetAmount: dollars, targetDate: date.nullable() });
export const removeBudgetInput = z.strictObject({ category: budgetCategorySchema });
export const removeGoalInput = z.strictObject({ name: goalNameSchema });

export type ProposeBudgetInput = z.output<typeof proposeBudgetInput>;
export type ProposeGoalInput = z.output<typeof proposeGoalInput>;
export type SetExtraPaymentInput = z.output<typeof setExtraPaymentInput>;
export type SetDebtTermsInput = z.output<typeof setDebtTermsInput>;
export type ApproveBudgetInput = z.output<typeof approveBudgetInput>;
export type ApproveGoalInput = z.output<typeof approveGoalInput>;

export const exportInput = z.strictObject({
  dataSet: z.enum(EXPORT_DATA_SETS).describe("Which data set to write, all of it"),
  format: z.enum(EXPORT_FORMATS).default("csv").describe('"csv", or "xlsx" for Excel'),
});
export type ExportInput = z.output<typeof exportInput>;

/** A name typed for an imported account: already what cleanBankText would make it. */
const importName = z.string().min(1).max(60).refine((value) => cleanBankText(value) === value);
const importCents = z.int().min(-1_000_000_000).max(1_000_000_000);
const importRow = z.strictObject({
  date: date.refine((value) => value >= "1990-01-01"),
  description: z.string().refine((value) => Array.from(value).length <= 200),
  amountCents: importCents.refine((value) => value !== 0),
});

/** Lowercase only: ids are built from it, and listImports matches lowercase. */
const importId = z.uuid().refine((value) => value === value.toLowerCase());

/** POST /api/import/save. */
export const saveImportInput = z.strictObject({
  importId,
  account: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("existing"), id: z.string().min(1).max(200), balanceCents: importCents.nullable() }),
    z.strictObject({
      kind: z.literal("new"),
      name: importName,
      institution: importName,
      type: z.enum(["checking", "savings", "credit", "loan"]),
      balanceCents: importCents,
    }),
  ]),
  rows: z.array(importRow).min(1).max(MAX_IMPORT_ROWS),
});
export type SaveImportInput = z.infer<typeof saveImportInput>;

/** POST /api/import/remove. */
export const removeImportInput = z.strictObject({ importId });

export const bankConnectionsInput = z.strictObject({});

/** POST /api/banks/sign-in. */
export const signInInput = z.strictObject({
  bankId: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/)
    .describe("The id of a connected bank"),
});
export type SignInInput = z.output<typeof signInInput>;

export const emailInboxesInput = z.strictObject({});

const inboxId = z.uuid().describe("An inbox id from get_email_inboxes");
/** Checked before trimming, so a line break at either end is refused, not dropped. */
const emailTerm = z
  .string()
  .max(1000)
  .refine((value) => !/\p{Cc}/u.test(value))
  .trim()
  .min(1)
  .max(100);

export const searchEmailInput = z
  .strictObject({
    inboxId,
    text: emailTerm.optional().describe("Words to find anywhere in the message"),
    sender: emailTerm.optional().describe("Part of the sender's name or address"),
    from: date.optional().describe("First arrival date to include, YYYY-MM-DD"),
    to: date.optional().describe("Last arrival date to include, YYYY-MM-DD"),
    limit: z.int().min(1).max(50).default(20),
    offset: z.int().min(0).max(1_000_000).default(0),
  })
  .refine(fromNotAfterTo, FROM_AFTER_TO);

export const readEmailInput = z.strictObject({
  inboxId,
  messageId: z.string().regex(/^\d{1,10}-\d{1,10}$/).describe("A messageId from search_email"),
});

const emailProviderId = z.enum(EMAIL_PROVIDERS.map((p) => p.id) as [EmailProviderId, ...EmailProviderId[]]);
/** POST /api/email/connect. */
export const connectInboxInput = z.strictObject({
  provider: emailProviderId,
  address: z.string().trim().max(254).regex(/^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+$/u),
  /** Providers show app passwords in groups, so all whitespace goes. */
  password: z
    .string()
    .max(1000)
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^[\x21-\x7e]{1,200}$/)),
});
/** POST /api/email/remove. */
export const inboxIdInput = z.strictObject({ inboxId });

export type SearchEmailInput = z.output<typeof searchEmailInput>;
export type ReadEmailInput = z.output<typeof readEmailInput>;
export type ConnectInboxInput = z.output<typeof connectInboxInput>;

/** A receipt's merchant, amount and date, as submitted or as the user corrected them. */
const receiptMerchant = receiptMerchantSchema.describe("Who was paid, 1 to 80 characters of plain text");
export const submitReceiptInput = z.strictObject({
  inboxId,
  messageId: readEmailInput.shape.messageId,
  merchant: receiptMerchant,
  amount: dollars.describe('The total charged in US dollars, exactly as written in the email, such as "22.99"'),
  date: date.describe("The day it was paid, or a bill's due date once that has come, YYYY-MM-DD"),
});
export const approveReceiptInput = z.strictObject({ id: z.uuid(), merchant: receiptMerchant, amount: dollars, date });
export const receiptIdInput = z.strictObject({ id: z.uuid() });
export const attachReceiptInput = z.strictObject({ id: z.uuid(), transactionId: z.string().min(1).max(200) });
export type SubmitReceiptInput = z.output<typeof submitReceiptInput>;
export type ApproveReceiptInput = z.output<typeof approveReceiptInput>;
export type AttachReceiptInput = z.output<typeof attachReceiptInput>;
