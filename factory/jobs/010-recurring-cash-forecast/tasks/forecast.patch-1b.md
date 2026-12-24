target: packages/shared/src/forecast.ts
markers: scheduled-dates, recurring-from, other-spending

## Functions (current code)

```ts
// FACTORY:BEGIN scheduled-dates
/**
 * The dates an item is scheduled on after its lastDate, up to `until` (inclusive), ascending, with no
 * duplicates. Late items are NOT moved here.
 * - "week" and "two-weeks": lastDate plus 7, 14, 21, ... (or 14, 28, ...) days.
 * - "month" and "half-month": every date whose day of the month is in item.days, starting at least
 *   MIN_DAYS_AFTER_LAST[every] days after lastDate (20 for month, 9 for half-month; that many days
 *   after is allowed). A day a month lacks becomes that month's last day, and two that land on one
 *   date count once.
 *   Examples for "month": lastDate 2026-11-30, days [1] gives 2027-01-01, ...; lastDate
 *   2026-12-31, days [31] gives 2027-01-31, 2027-02-28, 2027-03-31, ...
 */
function scheduledDates(item: Schedule, until: string): string[] {
  const { every, days, lastDate } = item;
  const lastDay = dayNumber(lastDate);
  const untilDay = dayNumber(until);
  const result: string[] = [];

  if (every === "week") {
    for (let day = lastDay + 7; day <= untilDay; day += 7) {
      result.push(dayDate(day));
    }
  } else if (every === "two-weeks") {
    for (let day = lastDay + 14; day <= untilDay; day += 14) {
      result.push(dayDate(day));
    }
  } else {
    // month or half-month
    const minDays = MIN_DAYS_AFTER_LAST[every];
    const startDay = lastDay + minDays;

    // Parse lastDate to get year and month
    const [lastYear, lastMonth] = lastDate.split('-').map(Number);

    let year = lastYear;
    let month = lastMonth + 1;

    while (true) {
      // Check if the first day of this month is beyond until
      const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));
      const firstOfMonthNum = Math.floor(firstOfMonthDay.getTime() / (1000 * 60 * 60 * 24));
      if (firstOfMonthNum > untilDay) break;

      const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

      // Use a Set to deduplicate dates where two days land on the same date
      const seenInMonth = new Set<string>();
      for (const d of days) {
        const effectiveDay = Math.min(d, lastDayOfMonth);
        const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));
        const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));

        if (candidateNum >= startDay && candidateNum <= untilDay) {
          const dateStr = dayDate(candidateNum);
          if (!seenInMonth.has(dateStr)) {
            seenInMonth.add(dateStr);
            result.push(dateStr);
          }
        }
      }

      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
  }

  return result;
}
// FACTORY:END scheduled-dates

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

  // If none matches and exactly one didn't fit, try on fitting occurrences only
  if (!cadence && (occurrences.length - fittingCount) === 1) {
    const fittingDates = fittingIndices.map(i => occurrences[i].date);
    cadence = matchCadence(fittingDates, fittingCount);
  }

  // If still none: null
  if (!cadence) {
    return null;
  }

  // Determine the dates the cadence matched on
  let matchedDates: string[];
  if ((occurrences.length - fittingCount) === 1 && fittingCount < occurrences.length) {
    // Used fitting-only dates
    matchedDates = fittingIndices.map(i => occurrences[i].date);
  } else {
    matchedDates = allDates;
  }

  // Step 4: amountCents = medianCents of the fitting amounts
  const fittingAmounts = fittingIndices.map(i => occurrences[i].amountCents);
  const amountCents = medianCents(fittingAmounts);
  const varies = fittingAmounts.length > 0 && !fittingAmounts.every(a => a === fittingAmounts[0]);

  // lastDate = the newest date of the occurrences the cadence matched on
  const lastDate = matchedDates[matchedDates.length - 1];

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
  const nextDate = recurringDatesList[0];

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
    const account = data.accounts.find(a => a.id === tx.accountId);
    const accountType = account?.type;
    const effect = cashEffect(accountType, tx.amountCents, category);
    total += effect;
  }
  // If the result is below 0 it is 0. Never -0.
  return total < 0 ? 0 : total;
}
// FACTORY:END other-spending
```

## Output and diagnosis

```
recurringDates > uses the last day of a month: expected [ '2027-01-31', '2027-01-31', ... ] to deeply equal [ '2027-01-31', '2027-02-28', ... ]
recurringDates > starts at least 20 days: expected [] to deeply equal [ '2026-03-25' ]
tsc: scheduled-dates, recurring-from, other-spending: "possibly undefined" errors
```

## Fixes

1. scheduled-dates: the month loop starts at lastMonth + 1, which skips a valid date in lastDate's own month, and month 13 is produced without wrapping. Start with year = lastYear, month = lastMonth (1-based); the `candidateNum >= startDay` check already filters. The existing wrap at the end of the loop is then enough.
2. recurring-from: matchedDates must be the fitting dates ONLY when the second matchCadence call (the retry on fitting occurrences) was what matched. If the first call on all dates matched, matchedDates = allDates, even if one amount does not fit.
3. other-spending: the result is MINUS the sum of cashEffect (spending effects are negative), clamped so that below 0 is 0, never -0: `return total < 0 ? -total : 0;`
4. Fix the type errors with `!`.

## Context

tsconfig has strict and noUncheckedIndexedAccess: an array element or record entry is possibly undefined; use `!` where it surely exists.
Types and constants are at the top of packages/shared/src/forecast.ts. Do NOT read any file (the files overflow your context); everything needed is here, so write the functions directly.

## Tests

packages/shared/src/forecast.test.ts

## Constraints

Keep the doc comments. No new imports, top-level functions or constants.
