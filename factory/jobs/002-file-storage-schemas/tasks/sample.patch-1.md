target: packages/server/src/sample.ts
markers: create-random, to-records, sample-accounts, generate-sample-data, write-sample-data

## Current code
```ts
/**
 * The mulberry32 generator. Returns a function giving values in [0, 1); the same seed gives
 * the same sequence. Each call: add 0x6d2b79f5 to the 32-bit state, mix with Math.imul and
 * unsigned shifts, divide the unsigned result by 4294967296.
 */
export function createRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 16), 0x94d049bb);
    t = Math.imul(t ^ (t >>> 13), 0x94d049bb);
    t = (t ^ (t >>> 16)) >>> 0;
    return t / 4294967296;
  };
}

/**
 * Turns entries (already in date order) into transactions with ids "sample-txn-0001" upward
 * (at least four digits), in the same order. `pending` comes from isPending and
 * pendingTransactionId is null. Transaction objects have no `category` field. Every
 * transaction gets labels[id] = { category, setBy: "agent" }, except pending ones and
 * "shopping" ones.
 */
function toRecords(
  entries: Entry[],
  today: string,
): { transactions: Transaction[]; labels: Record<string, Label> } {
  const transactions: Transaction[] = [];
  const labels: Record<string, Label> = {};

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const pending = isPending(entry, today);
    const txnId = `sample-txn-${String(i + 1).padStart(4, "0")}`;

    const txn: Transaction = {
      id: txnId,
      accountId: entry.accountId,
      date: entry.date,
      amountCents: entry.amountCents,
      description: entry.description,
      merchant: entry.merchant,
      pending,
      pendingTransactionId: null,
    };

    transactions.push(txn);

    if (!pending && entry.category !== "shopping") {
      labels[txnId] = { category: entry.category, setBy: "agent" };
    }
  }

  return { transactions, labels };
}

/**
 * The five accounts, in this order, with balanceCents taken from `balances` by id.
 * creditLimitCents is 1000000 on the card and null elsewhere. institution is
 * "Lakeside Credit Union" for checking and savings, "Summit Card Services" for the card,
 * "Meadow Lending" for both loans.
 * CHECKING "Everyday Checking" checking; SAVINGS "Rainy Day Savings" savings;
 * CARD "Rewards Card" credit; STUDENT_LOAN "Student Loan" loan; AUTO_LOAN "Auto Loan" loan.
 */
function sampleAccounts(balances: Record<string, number>): Account[] {
  return [
    {
      id: CHECKING,
      name: "Everyday Checking",
      institution: "Lakeside Credit Union",
      type: "checking",
      balanceCents: balances[CHECKING],
      creditLimitCents: null,
    },
    {
      id: SAVINGS,
      name: "Rainy Day Savings",
      institution: "Lakeside Credit Union",
      type: "savings",
      balanceCents: balances[SAVINGS],
      creditLimitCents: null,
    },
    {
      id: CARD,
      name: "Rewards Card",
      institution: "Summit Card Services",
      type: "credit",
      balanceCents: balances[CARD],
      creditLimitCents: 1000000,
    },
    {
      id: STUDENT_LOAN,
      name: "Student Loan",
      institution: "Meadow Lending",
      type: "loan",
      balanceCents: balances[STUDENT_LOAN],
      creditLimitCents: null,
    },
    {
      id: AUTO_LOAN,
      name: "Auto Loan",
      institution: "Meadow Lending",
      type: "loan",
      balanceCents: balances[AUTO_LOAN],
      creditLimitCents: null,
    },
  ];
}

/**
 * A year of made-up finances from coverageStart(today) through `today`, nothing later.
 * Pure: no clock, disk or Math.random; the same `today` gives deeply equal output. An invalid
 * date throws parseDay's RangeError (call parseDay(today) first).
 *
 * Use one createRandom(SEED) for everything, and start balances as a copy of
 * OPENING_BALANCES (never change the constant). For each day in order:
 * 1. interestEntries(date, balances) using the balances at the start of the day,
 * 2. then checkingEntries, paymentEntries, cardEntries,
 * and for each of those entries, in that order, keep it and add its amount to its account's
 * balance unless isPending. Then return accounts from sampleAccounts(balances), liabilities
 * from sampleLiabilities(today), and transactions and labels from toRecords.
 */
export function generateSampleData(today: string): SampleData {
  parseDay(today);

  const random = createRandom(SEED);
  const balances = { ...OPENING_BALANCES };
  const start = coverageStart(today);

  const allEntries: Entry[] = [];
  let dayNum = parseDay(start);
  const todayNum = parseDay(today);

  while (dayNum <= todayNum) {
    const date = formatDay(dayNum);

    // 1. Interest entries (using start-of-day balances)
    const interest = interestEntries(date, balances);
    allEntries.push(...interest);
    for (const entry of interest) {
      if (!isPending(entry, today)) {
        balances[entry.accountId] += entry.amountCents;
      }
    }

    // 2. Checking entries
    const checking = checkingEntries(date, random);
    allEntries.push(...checking);
    for (const entry of checking) {
      if (!isPending(entry, today)) {
        balances[entry.accountId] += entry.amountCents;
      }
    }

    // 3. Payment entries
    const payments = paymentEntries(date);
    allEntries.push(...payments);
    for (const entry of payments) {
      if (!isPending(entry, today)) {
        balances[entry.accountId] += entry.amountCents;
      }
    }

    // 4. Card entries
    const cards = cardEntries(date, today, random);
    allEntries.push(...cards);
    for (const entry of cards) {
      if (!isPending(entry, today)) {
        balances[entry.accountId] += entry.amountCents;
      }
    }

    dayNum++;
  }

  const { transactions, labels } = toRecords(allEntries, today);

  return {
    accounts: sampleAccounts(balances),
    liabilities: sampleLiabilities(today),
    transactions,
    labels,
  };
}

/**
 * Generates the data for `today` (before touching the disk, so an invalid date changes
 * nothing) and writes it to dataSetDir(dataDir, "sample"):
 * 1. removes the transactions/<month>.jsonl files already there (the months from
 *    listTransactionMonths) and no other file,
 * 2. writes ACCOUNTS_FILE, LIABILITIES_FILE, LABELS_FILE, and RULES_FILE as {} with
 *    writeDataFile,
 * 3. writes each month's transactions with writeTransactions.
 * Touches nothing outside the sample directory. Resolves to the generated data.
 */
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  const data = generateSampleData(today);
  const dir = dataSetDir(dataDir, "sample");

  // Remove old transaction month files in the sample set
  const oldMonths = await listTransactionMonths(dir);
  for (const month of oldMonths) {
    await rm(join(dir, "transactions", month + ".jsonl"));
  }

  // Write data files
  await writeDataFile(dir, ACCOUNTS_FILE, data.accounts);
  await writeDataFile(dir, LIABILITIES_FILE, data.liabilities);
  await writeDataFile(dir, LABELS_FILE, data.labels);
  await writeDataFile(dir, RULES_FILE, {});

  // Group transactions by month
  const monthMap: Record<string, Transaction[]> = {};
  for (const txn of data.transactions) {
    const month = txn.date.slice(0, 7);
    if (!monthMap[month]) {
      monthMap[month] = [];
    }
    monthMap[month].push(txn);
  }

  // Write each month's transactions
  const months = Object.keys(monthMap).sort();
  for (const month of months) {
    await writeTransactions(dir, month, monthMap[month]);
  }

  return data;
}
```

## Failures
Test "createRandom is mulberry32" (seed 1): expected [0.6270739405881613, 0.002735721180215478, 0.5274470399599522], received [0.42552500031888485, ...].
Type check (noUncheckedIndexedAccess):
```
to-records: 'entry' is possibly 'undefined'.
sample-accounts: Type 'number | undefined' is not assignable to type 'number' (5 places).
generate-sample-data: Object is possibly 'undefined' at `balances[entry.accountId] += entry.amountCents` (4 places).
write-sample-data: 'monthMap[month]' is possibly 'undefined' when passed to writeTransactions.
```

## Diagnosis and fixes
1. createRandom: this is not mulberry32. The returned function must be exactly:
   `s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;`
2. toRecords: iterate with `for (const [i, entry] of entries.entries())`.
3. sampleAccounts: `balanceCents: balances[CHECKING]!,` and likewise for the other four.
4. generateSampleData: loop once over `[...interestEntries(date, balances), ...checkingEntries(date, random), ...paymentEntries(date), ...cardEntries(date, today, random)]` (interest is computed first, from start-of-day balances), and write `balances[entry.accountId] = balances[entry.accountId]! + entry.amountCents`.
5. writeSampleData: iterate `for (const [month, list] of Object.entries(monthMap))`, or assert with `!`.

## Context
Types and constants are at the top of packages/server/src/sample.ts.

## Tests
packages/server/src/sample.test.ts

## Constraints
No new functions or imports. Keep signatures and doc comments.
