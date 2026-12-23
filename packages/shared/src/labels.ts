// Which category each transaction has. Pure functions; only types from schemas.ts, so no zod.
import { cleanBankText } from "./bank-text.ts";
import type { Category, Label, Transaction } from "./schemas.ts";

/** What the user has chosen for one merchant, by their own labels and their approved rule. */
export type MerchantChoice = {
  merchant: string;
  /** The category to use for its other transactions, or null if the choices conflict. */
  use: Category | null;
  conflicting: boolean;
  rule: Category | null;
  choices: { category: Category; count: number }[];
};

/** The stored data that decides categories: `labels` is by transaction id, `rules` by merchant. */
export type LabelSources = {
  transactions: Transaction[];
  labels: Record<string, Label>;
  rules: Record<string, Category>;
};

// FACTORY:BEGIN clean-merchant
/** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
export function cleanMerchant(merchant: string | null): string | null {
  if (merchant === null) return null;
  const cleaned = cleanBankText(merchant);
  return cleaned === "" ? null : cleaned;
}
// FACTORY:END clean-merchant

// FACTORY:BEGIN effective-labels
/**
 * The winning label of each transaction, keyed by transaction id. For each transaction of
 * sources.transactions, the first that exists:
 * 1. its own stored label with setBy "user" (that label);
 * 2. a rule for its merchant: key = cleanMerchant(merchant); if key is not null and
 *    Object.hasOwn(sources.rules, key), the label is { category: sources.rules[key], setBy: "user" };
 * 3. its own stored label with setBy "agent";
 * 4. nothing: the transaction is left out.
 * The rule key matches the whole cleaned text exactly, including letter case. Stored labels whose
 * transaction doesn't exist are left out. Both records are looked up only with Object.hasOwn (so
 * ids and merchants like "constructor" are safe) and the result is built with Object.fromEntries.
 * Changes none of its inputs.
 */
export function effectiveLabels(sources: LabelSources): Record<string, Label> {
  const entries: [string, Label][] = [];

  for (const tx of sources.transactions) {
    let label: Label | undefined;

    // 1. User label
    if (Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id]!.setBy === "user") {
      label = sources.labels[tx.id]!;
    }
    // 2. Rule label
    else {
      const ruleKey = cleanMerchant(tx.merchant);
      if (ruleKey !== null && Object.hasOwn(sources.rules, ruleKey)) {
        label = { category: sources.rules[ruleKey]!, setBy: "user" };
      }
    }
    // 3. Agent label
    if (label === undefined && Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id]!.setBy === "agent") {
      label = sources.labels[tx.id]!;
    }

    if (label !== undefined) {
      entries.push([tx.id, label]);
    }
  }

  return Object.fromEntries(entries);
}
// FACTORY:END effective-labels

// FACTORY:BEGIN rule-effect
/**
 * What a rule `merchant` -> `category` would do. `matching`: how many transactions have
 * cleanMerchant(merchant of the transaction) === `merchant` (exact, never for a null one).
 * `changing`: how many transactions would have a different effective category (effectiveLabels,
 * unlabeled counting as its own value) if rules[merchant] were `category`, compared with the
 * rules as they are now. So it is 0 if that rule already exists. To add the rule to a copy, use
 * Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]). Changes none of
 * its inputs.
 */
export function ruleEffect(
  sources: LabelSources,
  merchant: string,
  category: Category,
): { matching: number; changing: number } {
  const currentLabels = effectiveLabels(sources);
  const newRules = Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]);
  const newSources: LabelSources = { ...sources, rules: newRules };
  const newLabels = effectiveLabels(newSources);

  let matching = 0;
  let changing = 0;

  for (const tx of sources.transactions) {
    const cleanedMerchant = cleanMerchant(tx.merchant);
    if (cleanedMerchant !== null && cleanedMerchant === merchant) {
      matching++;
    }
    const currentLabel = Object.hasOwn(currentLabels, tx.id) ? currentLabels[tx.id] : undefined;
    const newLabel = Object.hasOwn(newLabels, tx.id) ? newLabels[tx.id] : undefined;

    const currentCategory = currentLabel?.category;
    const newCategory = newLabel?.category;

    if (currentCategory !== newCategory) {
      changing++;
    }
  }

  return { matching, changing };
}
// FACTORY:END rule-effect

// FACTORY:BEGIN merchant-choices
/**
 * The user's past choices, one item per merchant (cleanMerchant of the transaction; null ones
 * left out) that has an approved rule or at least one transaction whose stored label has setBy
 * "user". Agent labels never count. `choices` counts the user's labels per category, sorted by
 * count (most first), then category (plain <). `rule` is sources.rules[merchant] or null (a
 * merchant with a rule is listed even if no transaction has it). `use` is the rule if there is
 * one, else the only category in `choices`, else null. `conflicting` is true if there is no rule
 * and `choices` has more than one category. Sorted by merchant (plain <). Look records up with
 * Object.hasOwn and group with a Map (merchants such as "constructor" are safe). Changes none of
 * its inputs.
 */
export function merchantChoices(sources: LabelSources): MerchantChoice[] {
  // Collect user labels per merchant
  const merchantToCategories = new Map<string, Map<string, number>>();

  for (const tx of sources.transactions) {
    const merchant = cleanMerchant(tx.merchant);
    if (merchant === null) continue;

    if (!Object.hasOwn(sources.labels, tx.id)) continue;
    const label = sources.labels[tx.id]!;
    if (label.setBy !== "user") continue;

    let catMap = merchantToCategories.get(merchant);
    if (catMap === undefined) {
      catMap = new Map();
      merchantToCategories.set(merchant, catMap);
    }
    catMap.set(label.category, (catMap.get(label.category) ?? 0) + 1);
  }

  // Collect all merchants (union of those with user labels and those with rules)
  const allMerchants = new Set<string>();
  for (const merchant of merchantToCategories.keys()) {
    allMerchants.add(merchant);
  }
  for (const merchant of Object.keys(sources.rules)) {
    if (Object.hasOwn(sources.rules, merchant)) {
      allMerchants.add(merchant);
    }
  }

  // Build results
  const results: MerchantChoice[] = [];

  for (const merchant of allMerchants) {
    const catMap = merchantToCategories.get(merchant);
    const choices: { category: Category; count: number }[] = [];

    if (catMap !== undefined) {
      for (const [category, count] of catMap) {
        choices.push({ category, count });
      }
      // Sort by count desc, then category asc
      choices.sort((a, b) => b.count - a.count || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
    }

    const hasRule = Object.hasOwn(sources.rules, merchant);
    const rule = hasRule ? sources.rules[merchant]! : null;

    const use = rule !== null ? rule : (choices.length === 1 ? choices[0]!.category : null);
    const conflicting = rule === null && choices.length > 1;

    results.push({ merchant, use, conflicting, rule, choices });
  }

  // Sort by merchant
  results.sort((a, b) => (a.merchant < b.merchant ? -1 : a.merchant > b.merchant ? 1 : 0));

  return results;
}
// FACTORY:END merchant-choices
