target: packages/shared/src/forecast.ts
markers: recurring-from, other-spending, build-forecast

## Functions (current code)

```ts
// FACTORY:BEGIN recurring-from
/**
 * The recurring item a group makes, or null.
 * 1. m = medianCents of the amounts of all its occurrences; an occurrence fits if
 *    amountFits(amount, m, direction, category).
 * 2. If two or more don't fit: null.
 * 3. Try matchCadence on the dates of ALL occurrences, with fitting = the number that fit. If none
 *    matches and exactly one didn't fit, try again on the fitting occurrences only. If still none: null.
 * 4. amountCents = medianCents of the fitting amounts (of all fitting occurrences); varies = those
 *    fitting amounts are not all equal; lastDate = the newest date of the occurrences the cadence
 *    matched on; days = daysOfMonth(every, the dates it matched on); ids, name, direction and
 *    category are the group's.
 * 5. Ended: if asOf is later than the first scheduledDates date plus GRACE_DAYS[every] days: null.
 *    (Asking scheduledDates up to HORIZON_DAYS days after lastDate is always enough to get the first.)
 * 6. nextDate = the first of recurringDates(item, asOf, the date HORIZON_DAYS after asOf).
 * `asOf` is never before an occurrence.
 */
function recurringFrom(group: NameGroup, asOf: string): DetectedItem | null {
  const { name, direction, category, ids, occurrences } = group;

  // Step 1: Calculate medianCents of all amounts
  const amounts = occurrences.map(o => o.amountCents);
  const m = medianCents(amounts);

  // Determine which occurrences fit
  const fittingIndices: number[] = [];
  for (let i = 0; i < occurrences.length; i++) {
    if (amountFits(occurrences[i].amountCents, m, direction, category)) {
      fittingIndices.push(i);
    }
  }
  const fittingCount = fittingIndices.length;

  // Step 2: If two or more don't fit: null
  if (occurrences.length - fittingCount >= 2) {
    return null;
  }

  // Step 3: Try matchCadence on ALL occurrences with fitting count
  const allDates = occurrences.map(o => o.date);
  let cadence: Cadence | null = matchCadence(allDates, fittingCount);
  let usedFittingOnly = false;

  // If none matches and exactly one didn't fit, try again on the fitting occurrences only
  if (!cadence && (occurrences.length - fittingCount) === 1) {
    const fittingDates = fittingIndices.map(i => occurrences[i].date);
    cadence = matchCadence(fittingDates, fittingCount);
    usedFittingOnly = true;
  }

  // If still none: null
  if (!cadence) {
    return null;
  }

  // Determine the dates the cadence matched on
  let matchedDates: string[];
  if (usedFittingOnly && fittingCount < occurrences.length) {
    // Used fitting-only dates (the retry matched)
    matchedDates = fittingIndices.map(i => occurrences[i].date);
  } else {
    // First call on all dates matched (or all fit)
    matchedDates = allDates;
  }

  // Step 4: amountCents = medianCents of the fitting amounts
  const fittingAmounts = fittingIndices.map(i => occurrences[i].amountCents);
  const amountCents = medianCents(fittingAmounts);
  const varies = fittingAmounts.length > 0 && !fittingAmounts.every(a => a === fittingAmounts[0]);

  // lastDate = the newest date of the occurrences the cadence matched on
  const lastDate = matchedDates[matchedDates.length - 1]!;

  // days = daysOfMonth(every, the dates it matched on)
  const days = daysOfMonth(cadence, matchedDates);

  // Step 5: Ended check
  const schedule: Schedule = { every: cadence, days, lastDate };
  const horizonDate = dayDate(dayNumber(lastDate) + HORIZON_DAYS);
  const firstScheduledDates = scheduledDates(schedule, horizonDate);

  if (firstScheduledDates.length > 0) {
    const firstScheduledDay = dayNumber(firstScheduledDates[0]);
    const graceEndDay = firstScheduledDay + GRACE_DAYS[cadence];
    const asOfDay = dayNumber(asOf);
    if (asOfDay > graceEndDay) {
      return null;
    }
  }

  // Step 6: nextDate
  const until = dayDate(dayNumber(asOf) + HORIZON_DAYS);
  const recurringDatesList = recurringDates({ every: cadence, days, lastDate }, asOf, until);
  const nextDate = recurringDatesList[0]!;

  return {
    name,
    direction,
    category,
    every: cadence,
    amountCents,
    varies,
    lastDate,
    nextDate,
    days,
    ids,
  };
}
// FACTORY:END recurring-from

// FACTORY:BEGIN other-spending
/**
 * All other spending over the window firstDate..asOf (both included), as a positive number of cents:
 * minus the sum of cashEffect (account type, amountCents, label or null) over the transactions in the
 * window that have a negative amountCents or are on a "credit" account, leaving out every
 * transaction whose id is in `recurringIds`. So card refunds reduce it, and income that doesn't
 * recur is not in it. If the result is below 0 it is 0. Never -0. Labels only through Object.hasOwn.
 */
function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
  let total = 0;
  for (const tx of data.transactions) {
    // Only include transactions in the window firstDate..asOf (both included)
    if (tx.date < firstDate || tx.date > asOf) continue;
    // Only include transactions with negative amountCents or on a "credit" account
    if (tx.amountCents >= 0) {
      const account = data.accounts.find(a => a.id === tx.accountId);
      if (!account || account.type !== "credit") continue;
    }
    // Leave out transactions whose id is in recurringIds
    if (recurringIds.has(tx.id)) continue;
    // Get the label only through Object.hasOwn
    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;
    const account = data.accounts.find(a => a.id === tx.accountId)!;
    const accountType = account.type;
    const effect = cashEffect(accountType, tx.amountCents, category);
    total += effect;
  }
  // If the result is below 0 it is 0. Never -0.
  return total < 0 ? -total : 0;
}
// FACTORY:END other-spending

// FACTORY:BEGIN build-forecast
/**
 * The forecast from asOf. `items` are the recurring items, `windowDays` the number of days (ending on
 * asOf) that other spending is averaged over.
 * - startCents: the sum of the balanceCents of "checking" and "savings" accounts.
 * - V = otherSpending(data, the ids of all items, the date windowDays - 1 days before asOf, asOf).
 * - For day k from 1 to HORIZON_DAYS (date = asOf + k): otherCents = Math.round(V * k / windowDays);
 *   inCents and billsCents sum the expectedItems ("in" and "out") with date on or before that day;
 *   balanceCents = startCents + inCents - billsCents - otherCents.
 * - points: days 30, 60 and 90 (POINT_DAYS): { days, date, inCents, billsCents, otherCents, balanceCents }.
 * - lowest: { date, balanceCents } of the smallest balance over days 1 to 90, the earliest on a tie.
 * - upcoming: the expectedItems of days 1 to UPCOMING_DAYS.
 * - assumptions: assumptionsFor(data, startCents, V, windowDays).
 * No value is -0.
 */
function buildForecast(data: DataSet, items: DetectedItem[], asOf: string, windowDays: number): Forecast {
  // startCents: the sum of the balanceCents of "checking" and "savings" accounts
  let startCents = 0;
  for (const account of data.accounts) {
    if (account.type === "checking" || account.type === "savings") {
      startCents += account.balanceCents;
    }
  }
  // Never -0
  if (startCents === 0) startCents = 0;

  // Collect all item ids
  const allItemIds = new Set<string>();
  for (const item of items) {
    for (const id of item.ids) {
      allItemIds.add(id);
    }
  }

  // V = otherSpending(data, the ids of all items, the date windowDays - 1 days before asOf, asOf)
  const firstDate = dayDate(dayNumber(asOf) - (windowDays - 1));
  const V = otherSpending(data, allItemIds, firstDate, asOf);

  // Get all expected items for the full horizon
  const until = dayDate(dayNumber(asOf) + HORIZON_DAYS);
  const allExpectedItems = expectedItems(items, asOf, until);

  // For day k from 1 to HORIZON_DAYS
  const points: ForecastPoint[] = [];
  let lowestBalance = Infinity;
  let lowestDate = "";
  let cumulativeIn = 0;
  let cumulativeBills = 0;
  let cumulativeOther = 0;

  // We need to track expected items by date for cumulative sums
  let itemIndex = 0;

  for (let k = 1; k <= HORIZON_DAYS; k++) {
    const date = dayDate(dayNumber(asOf) + k);

    // Add expected items with date on or before this day
    while (itemIndex < allExpectedItems.length && allExpectedItems[itemIndex].date <= date) {
      const ei = allExpectedItems[itemIndex];
      if (ei.direction === "in") {
        cumulativeIn += ei.amountCents;
      } else {
        cumulativeBills += ei.amountCents;
      }
      itemIndex++;
    }

    // otherCents = Math.round(V * k / windowDays)
    const otherCents = Math.round(V * k / windowDays);

    // balanceCents = startCents + inCents - billsCents - otherCents
    const balanceCents = startCents + cumulativeIn - cumulativeBills - otherCents;

    // Track lowest
    if (balanceCents < lowestBalance) {
      lowestBalance = balanceCents;
      lowestDate = date;
    }

    // Store point if it's one of the POINT_DAYS
    if (POINT_DAYS.includes(k)) {
      points.push({
        days: k,
        date,
        inCents: cumulativeIn,
        billsCents: cumulativeBills,
        otherCents,
        balanceCents,
      });
    }
  }

  // upcoming: the expectedItems of days 1 to UPCOMING_DAYS
  const upcomingUntil = dayDate(dayNumber(asOf) + UPCOMING_DAYS);
  const upcoming = expectedItems(items, asOf, upcomingUntil);

  // assumptions: assumptionsFor(data, startCents, V, windowDays)
  const assumptions = assumptionsFor(data, startCents, V, windowDays);

  return {
    startCents,
    points,
    lowest: { date: lowestDate, balanceCents: lowestBalance },
    upcoming,
    assumptions,
  };
}
// FACTORY:END build-forecast
```

## Output and diagnosis

The behavior is right (all tests pass). Only the type check fails: tsconfig has noUncheckedIndexedAccess, so `arr[i]`, `record[key]` and destructured array elements have type `T | undefined`. TS errors are on these lines:

recurring-from: `if (amountFits(occurrences[i].amountCents, m, direction, category)) {`
recurring-from: `const fittingDates = fittingIndices.map(i => occurrences[i].date);`
recurring-from: `matchedDates = fittingIndices.map(i => occurrences[i].date);`
recurring-from: `const fittingAmounts = fittingIndices.map(i => occurrences[i].amountCents);`
recurring-from: `const firstScheduledDay = dayNumber(firstScheduledDates[0]);`
other-spending: `const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;`
build-forecast: `while (itemIndex < allExpectedItems.length && allExpectedItems[itemIndex].date <= date) {`
build-forecast: `if (ei.direction === "in") {`
build-forecast: `cumulativeIn += ei.amountCents;`
build-forecast: `cumulativeBills += ei.amountCents;`

## Fixes

1. Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used (for example `dates[i]!`, `data.labels[tx.id]!.category`, `const lastYear = parts[0]!;`). Change nothing else.

## Context

Do NOT read any file (they overflow your context); write the functions directly.

## Tests

packages/shared/src/forecast.test.ts

## Constraints

Keep the doc comments. No new imports, top-level functions or constants.
