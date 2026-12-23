// The shapes of the data files. Kept out of index.ts so the web bundle doesn't need zod.
//
// Signs: an outflow is negative and an inflow positive, on every account. A card purchase is
// negative on the card; a card payment is negative on checking and positive on the card.
// balanceCents follows the same rule, so money owed is negative, and posted transactions add
// up to the change in balance.
import { z } from "zod";
import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "./categories.ts";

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
