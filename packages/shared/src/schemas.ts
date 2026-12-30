// The shapes of the data files. Kept out of index.ts so the web bundle doesn't need zod.
//
// Signs: an outflow is negative and an inflow positive, on every account. A card purchase is
// negative on the card; a card payment is negative on checking and positive on the card.
// balanceCents follows the same rule, so money owed is negative, and posted transactions add
// up to the change in balance.
import { z } from "zod";
import { cleanBankText } from "./bank-text.ts";
import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "./categories.ts";
import { allowedGroupings } from "./metrics.ts";
import { MAX_PLAN_CENTS } from "./money.ts";

export { CATEGORIES };

/** The name of a category the user created, exactly as stored. */
const customCategorySchema = z.string().refine((value) => normalizeCategoryName(value) === value);

/**
 * A built-in category or the name of one of the user's own. Whether such a category exists is
 * checked where it is written, against categories.json.
 */
export const categorySchema = z
  .string()
  .refine((value) => (CATEGORIES as readonly string[]).includes(value) || normalizeCategoryName(value) === value);
export type Category = z.infer<typeof categorySchema>;

/** categories.json: the user's own categories, in the order they were created. */
export const categoriesSchema = z
  .array(customCategorySchema)
  .max(MAX_CUSTOM_CATEGORIES)
  .refine((names) => new Set(names.map((name) => name.toLowerCase())).size === names.length);

const id = z.string().min(1);
/** A safe integer number of cents. */
const cents = z.int();
/** A real calendar date, YYYY-MM-DD. */
const date = z.iso.date();

export const accountSchema = z.strictObject({
  id,
  name: z.string().min(1),
  institution: z.string().min(1),
  type: z.enum(["checking", "savings", "credit", "loan"]),
  balanceCents: cents,
  creditLimitCents: cents.min(0).nullable(),
});
export type Account = z.infer<typeof accountSchema>;

export const liabilitySchema = z.strictObject({
  accountId: id,
  /** 22.99 means 22.99%. */
  aprPercent: z.number().min(0).nullable(),
  minimumPaymentCents: cents.min(0).nullable(),
  nextPaymentDueDate: date.nullable(),
});
export type Liability = z.infer<typeof liabilitySchema>;

export const transactionSchema = z.strictObject({
  id,
  accountId: id,
  date,
  amountCents: cents,
  /** Raw bank text. */
  description: z.string(),
  merchant: z.string().min(1).nullable(),
  pending: z.boolean(),
  /** The pending record this one replaced. */
  pendingTransactionId: id.nullable(),
});
export type Transaction = z.infer<typeof transactionSchema>;

export const labelSchema = z.strictObject({
  category: categorySchema,
  setBy: z.enum(["user", "agent"]),
});
export type Label = z.infer<typeof labelSchema>;

export const accountsSchema = z
  .array(accountSchema)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length);

export const liabilitiesSchema = z
  .array(liabilitySchema)
  .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);

/** Transaction id to label. */
export const labelsSchema = z.record(id, labelSchema);

/** Merchant to category. */
export const rulesSchema = z.record(z.string().min(1), categorySchema);

/** An agent's suggested merchant rule, waiting in proposals/<uuid>.json for the user. */
export const ruleProposalSchema = z.strictObject({
  kind: z.literal("rule"),
  merchant: z.string().min(1),
  category: categorySchema,
});
export type RuleProposal = z.infer<typeof ruleProposalSchema>;

/** What a chart can show: money in, money out, or in minus out. */
const chartValue = z.enum(["in", "out", "net"]);
/** Categories that are never money in or out, so a chart of one would always be empty. */
const NEVER_IN_OR_OUT = ["transfer", "card_payment", "loan_payment"];

/**
 * The fields of a chart spec, shared by chartSpecSchema and the save_chart tool's input (which
 * adds a default and a chartId). Use them with checkChartFields.
 */
export const chartFields = {
  title: z.string().min(1).max(80).refine((value) => cleanBankText(value) === value),
  type: z.enum(["bar", "line"]),
  show: z
    .array(chartValue)
    .min(1)
    .max(3)
    .refine((values) => new Set(values).size === values.length),
  groupBy: z.enum(["month", "category", "merchant"]),
  months: z.int().min(1).max(36),
  category: categorySchema.refine((value) => !NEVER_IN_OR_OUT.includes(value)).optional(),
  merchant: z.string().min(1).max(240).refine((value) => value !== "__proto__").optional(),
};

/** The fields that limit one another. */
export type ChartShape = {
  type: "bar" | "line";
  show: ("in" | "out" | "net")[];
  groupBy: "month" | "category" | "merchant";
};

/**
 * The rules between a chart's fields, for superRefine. Adds one issue per broken rule with
 * ctx.addIssue({ code: "custom", path: [...], message }), and never throws:
 * - type "line" with a groupBy other than "month": path ["type"];
 * - groupBy "category" with a `show` other than exactly ["out"]: path ["show"];
 * - groupBy "merchant" with a `show` other than exactly ["in"] or exactly ["out"]: path ["show"].
 * These are about groupBy, not about the optional category and merchant filters, which may go
 * with any `show`. Each message says the rule in words.
 */
export function checkChartFields(value: ChartShape, ctx: z.RefinementCtx): void {
  // type "line" requires groupBy "month"
  if (value.type === "line" && value.groupBy !== "month") {
    ctx.addIssue({ code: "custom", path: ["type"], message: '"line" type requires groupBy "month"' });
  }

  // groupBy "category" requires show exactly ["out"]
  if (value.groupBy === "category") {
    const valid = value.show.length === 1 && value.show[0] === "out";
    if (!valid) {
      ctx.addIssue({ code: "custom", path: ["show"], message: '"category" groupBy requires show exactly ["out"]' });
    }
  }

  // groupBy "merchant" requires show exactly ["in"] or exactly ["out"]
  if (value.groupBy === "merchant") {
    const valid =
      (value.show.length === 1 && value.show[0] === "in") ||
      (value.show.length === 1 && value.show[0] === "out");
    if (!valid) {
      ctx.addIssue({ code: "custom", path: ["show"], message: '"merchant" groupBy requires show exactly ["in"] or exactly ["out"]' });
    }
  }
}

/** charts/<uuid>.json: what one chart shows. The numbers are computed when it is read. */
export const chartSpecSchema = z.strictObject(chartFields).superRefine(checkChartFields);
export type ChartSpec = z.infer<typeof chartSpecSchema>;

/** Categories nobody can budget for: money coming in, or moving between the user's accounts. */
const NOT_SPENDING = ["income", "transfer", "card_payment", "loan_payment"];
export const budgetCategorySchema = categorySchema.refine((value) => !NOT_SPENDING.includes(value));

export const goalNameSchema = z
  .string()
  .min(1)
  .max(60)
  .refine((value) => cleanBankText(value) === value && value !== "__proto__");

/** A budget's limit or a goal's amount. */
const planCents = z.int().min(1).max(MAX_PLAN_CENTS);

const goalFields = { targetCents: planCents, targetDate: date.nullable() };
export const goalSchema = z.strictObject(goalFields);
export type Goal = z.infer<typeof goalSchema>;

/** budgets.json: category to monthly limit in cents. */
export const budgetsSchema = z.record(budgetCategorySchema, planCents);
/** goals.json: goal name to goal. */
export const goalsSchema = z.record(goalNameSchema, goalSchema);

export const budgetProposalSchema = z.strictObject({
  kind: z.literal("budget"),
  category: budgetCategorySchema,
  limitCents: planCents,
});
export type BudgetProposal = z.infer<typeof budgetProposalSchema>;

export const goalProposalSchema = z.strictObject({ kind: z.literal("goal"), name: goalNameSchema, ...goalFields });
export type GoalProposal = z.infer<typeof goalProposalSchema>;

/**
 * The fields of a metric definition, shared by metricSpecSchema and the propose_metric tool's
 * input (which adds defaults). Use them with checkMetricFields.
 */
export const metricFields = {
  name: z.string().min(1).max(60).refine((value) => cleanBankText(value) === value),
  operation: z.enum(["sum", "average", "count", "ratio", "change"]),
  of: z.enum(["in", "out", "net"]),
  ratioTo: z.enum(["in", "out"]).optional(),
  groupBy: z.enum(["none", "month", "category", "merchant"]),
  months: z.int().min(1).max(36),
  fullMonths: z.boolean(),
  category: chartFields.category,
  merchant: chartFields.merchant,
};

/** The fields of a metric that limit one another. */
export type MetricShape = {
  operation: "sum" | "average" | "count" | "ratio" | "change";
  of: "in" | "out" | "net";
  ratioTo?: "in" | "out" | undefined;
  groupBy: "none" | "month" | "category" | "merchant";
};

/**
 * The rules between a metric's fields, for superRefine. Adds one issue per broken rule with
 * ctx.addIssue({ code: "custom", path: [...], message }), and never throws:
 * - operation "ratio" without ratioTo: path ["ratioTo"];
 * - any other operation with ratioTo given (not undefined): path ["ratioTo"];
 * - groupBy not in allowedGroupings(value.operation, value.of): path ["groupBy"].
 * Each message says the rule in words.
 */
export function checkMetricFields(value: MetricShape, ctx: z.RefinementCtx): void {
  // Rule 1: "ratio" operation requires ratioTo
  if (value.operation === "ratio" && value.ratioTo === undefined) {
    ctx.addIssue({ code: "custom", path: ["ratioTo"], message: '"ratio" operation requires ratioTo' });
  }

  // Rule 2: non-"ratio" operations must not have ratioTo
  if (value.operation !== "ratio" && value.ratioTo !== undefined) {
    ctx.addIssue({ code: "custom", path: ["ratioTo"], message: 'ratioTo is only allowed for "ratio" operation' });
  }

  // Rule 3: groupBy must be in the allowed groupings for this operation and of
  const allowed = allowedGroupings(value.operation, value.of);
  if (!allowed.includes(value.groupBy)) {
    ctx.addIssue({ code: "custom", path: ["groupBy"], message: `groupBy "${value.groupBy}" is not allowed for operation "${value.operation}" and of "${value.of}"` });
  }
}

/** metrics/<uuid>.json: what one metric computes. The numbers are computed when it is read. */
export const metricSpecSchema = z.strictObject(metricFields).superRefine(checkMetricFields);
export type MetricSpec = z.infer<typeof metricSpecSchema>;

/** An agent's suggested metric. */
export const metricProposalSchema = z.strictObject({ kind: z.literal("metric"), metric: metricSpecSchema });
export type MetricProposal = z.infer<typeof metricProposalSchema>;

/** proposals/<uuid>.json: any suggestion waiting for the user. */
export const proposalSchema = z.discriminatedUnion("kind", [ruleProposalSchema, budgetProposalSchema, goalProposalSchema, metricProposalSchema]);
export type Proposal = z.infer<typeof proposalSchema>;

const planCentsOrZero = z.int().min(0).max(MAX_PLAN_CENTS);

/**
 * debt-inputs.json: what the user typed for the debt payoff comparison. `terms` are used only
 * where the lender supplies no value.
 */
export const debtInputsSchema = z.strictObject({
  extraCents: planCentsOrZero,
  terms: z
    .array(
      z.strictObject({
        accountId: id,
        /** 22.99 means 22.99%. */
        aprPercent: z.number().min(0).max(100).nullable(),
        minimumPaymentCents: planCentsOrZero.nullable(),
      }),
    )
    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length),
});
export type DebtInputs = z.infer<typeof debtInputsSchema>;

/** Merchant of an email receipt: plain text that cleanBankText leaves as it is. */
export const receiptMerchantSchema = z
  .string()
  .min(1)
  .max(80)
  .refine((value) => cleanBankText(value) === value && value !== "__proto__");

/** One receipt the agent submitted from an email. The email's body is never stored. */
export const receiptSchema = z
  .strictObject({
    id: z.uuid().refine((value) => value === value.toLowerCase()),
    inboxId: id,
    messageId: id,
    /** sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]) of the raw message. */
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
    subject: z.string(),
    receivedAt: z.string(),
    merchant: receiptMerchantSchema,
    amountCents: z.int().min(1).max(MAX_PLAN_CENTS),
    date,
    mentionsRefund: z.boolean(),
    status: z.enum(["open", "approved", "attached", "rejected"]),
    /** Set exactly when attached. */
    transactionId: id.nullable(),
    /** Transactions the user said it isn't. */
    declinedIds: z.array(id),
  })
  .refine((value) => (value.status === "attached") === (value.transactionId !== null), { path: ["transactionId"] });
export type Receipt = z.infer<typeof receiptSchema>;

/** email-receipts.json: the receipts in submission order. */
export const receiptsSchema = z.array(receiptSchema).refine((items) => {
  const unique = (values: string[]) => new Set(values).size === values.length;
  return (
    unique(items.map((item) => item.id)) &&
    unique(items.map((item) => JSON.stringify([item.inboxId, item.messageId]))) &&
    unique(items.map((item) => item.fingerprint)) &&
    unique(items.flatMap((item) => (item.transactionId === null ? [] : [item.transactionId])))
  );
});
