// Spec 017, AC2 to AC5: reading statements.
import { describe, expect, it } from "vitest";
import type { Transaction } from "./schemas.ts";
import {
  csvRows,
  duplicateRows,
  guessCsvMapping,
  guessStatementEnd,
  isImportedAccount,
  listImports,
  parseCsv,
  parseStatementAmount,
  parseStatementDate,
  statementRows,
  type CsvMapping,
  type ImportRow,
} from "./statement.ts";

const row = (date: string, description: string, amountCents: number): ImportRow => ({ date, description, amountCents });
const tx = (id: string, date: string, amountCents: number, accountId = "import-account-a"): Transaction => ({
  id, accountId, date, amountCents, description: "x", merchant: "x", pending: false, pendingTransactionId: null,
});

describe("parseStatementAmount", () => {
  it.each([
    ["0", 0, null], ["5", 500, null], ["5.1", 510, null], ["5.12", 512, null], ["  12.34  ", 1234, null],
    ["1234.56", 123456, null], ["1,234.56", 123456, null], ["1,234,567", 123456700, null], ["0.07", 7, null],
    ["$5.00", 500, null], ["-5.00", -500, null], ["\u22125.00", -500, null], ["5.00-", -500, null], ["5.00\u2212", -500, null],
    ["(5.00)", -500, null], ["+5.00", 500, null], ["-$5.00", -500, null], ["$-5.00", -500, null], ["($5.00)", -500, null],
    ["$(5.00)", -500, null], ["+$5", 500, null], ["5.00 CR", 500, "in"], ["5.00CR", 500, "in"], ["5.00 cr", 500, "in"],
    ["5.00 DR", 500, "out"], ["$1,000.00DR", 100000, "out"], ["-5.00 CR", -500, "in"],
    ["10000000.00", 1_000_000_000, null], ["-10,000,000.00", -1_000_000_000, null], ["19.99", 1999, null],
  ])("reads %s", (text, cents, explicit) => {
    expect(parseStatementAmount(text as string)).toEqual({ cents, explicit });
  });

  it("never gives -0", () => {
    for (const text of ["-0", "(0.00)", "0.00-"]) expect(Object.is(parseStatementAmount(text)!.cents, 0)).toBe(true);
  });

  it.each([
    "1,23", "1.234", "abc", "", "   ", "10000000.01", "99999999999999999999", ".5", "5.", "1,2345", "12,34.00", "--5", "-5-",
    "(-5)", "(5", "5)", "$$5", "5 000", "$ 5", "1e3", "0x10", "Infinity", "CR", "$", "-", "5.00 CRDR", "5USD", "1$2.00", "5.00$", "1,0$0", "5$.00", "5.00 $CR",
  ])("rejects %j", (text) => {
    expect(parseStatementAmount(text)).toBeNull();
  });
});

describe("parseStatementDate", () => {
  it.each([
    ["2026-03-05", "2026-03-05"], [" 2026-03-05 ", "2026-03-05"], ["2026-03-05 14:30:00", "2026-03-05"],
    ["2026-03-05T14:30:00Z", "2026-03-05"], ["3/5/2026", "2026-03-05"], ["03/05/2026", "2026-03-05"], ["3/5/26", "2026-03-05"],
    ["3-5-2026", "2026-03-05"], ["03-05-26", "2026-03-05"], ["2/29/2028", "2028-02-29"], ["12/31/2025", "2025-12-31"],
  ])("reads %s", (text, date) => {
    expect(parseStatementDate(text)).toBe(date);
  });

  it.each([
    "2026-02-30", "13/01/2026", "2/29/2026", "0/1/2026", "1/0/2026", "2026-13-01", "", "abc", "1/5", "3/5-2026",
    "2026-3-5", "2026/03/05", "3/5/026", "2026-03-05x", "2026-03-05 later", "Jan 5, 2026", "1,23",
  ])("rejects %j", (text) => {
    expect(parseStatementDate(text)).toBeNull();
  });
});

describe("parseCsv", () => {
  const cells = (text: string) => parseCsv(text).map((r) => r.cells);

  it("reads quotes, doubled quotes, delimiters and line breaks in cells", () => {
    expect(parseCsv('a,b,c\n"x,y","say ""hi""","two\nlines"\nd,e,f\n')).toEqual([
      { line: 1, cells: ["a", "b", "c"] },
      { line: 2, cells: ["x,y", 'say "hi"', "two\nlines"] },
      { line: 4, cells: ["d", "e", "f"] },
    ]);
  });

  it("keeps a quote inside a plain cell and text after a closing quote", () => {
    expect(cells('5" pipe,"ab"cd,e')).toEqual([['5" pipe', "abcd", "e"]]);
  });

  it.each([",", ";", "\t"])("finds the delimiter %j", (d) => {
    expect(cells(`a${d}b${d}c\n1${d}2${d}3`)).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
  });

  it("chooses the delimiter from the first non-blank line, outside quotes, with a comma on a tie", () => {
    expect(cells('\n"a,b,c,d";e;f')).toEqual([["a,b,c,d", "e", "f"]]);
    expect(cells("a;b,c\n1;2,3")).toEqual([["a;b", "c"], ["1;2", "3"]]);
    expect(cells("plain")).toEqual([["plain"]]);
  });

  it("drops a BOM and blank lines, counting every line, with any line ending", () => {
    for (const end of ["\n", "\r\n", "\r"]) {
      expect(parseCsv(`\uFEFFa,b${end}${end}   ${end}c, d ${end}`)).toEqual([
        { line: 1, cells: ["a", "b"] },
        { line: 4, cells: ["c", " d "] },
      ]);
    }
  });

  it("runs an unclosed quote to the end and never throws", () => {
    expect(parseCsv('a,"b\nc,d')).toEqual([{ line: 1, cells: ["a", "b\nc,d"] }]);
    expect(parseCsv("")).toEqual([]);
    expect(cells('"')).toEqual([[""]]);
  });
});

describe("guessCsvMapping", () => {
  const guess = (text: string, type: "checking" | "credit" | "loan" | "savings" = "checking") => guessCsvMapping(parseCsv(text), type);

  it("finds the header after a preamble, preferring names in order", () => {
    const text = "My Bank\nAccount: 1234\n Posting Date ,Memo,Transaction Date, DESCRIPTION ,Amount\n01/02/2026,m,01/01/2026,Shop,-5.00\n";
    expect(guess(text)).toEqual({ headerRow: 2, date: 2, description: 3, amount: { kind: "single", column: 4, positiveIs: "in" } });
  });

  it("chooses split columns over an amount column", () => {
    expect(guess("Date,Payee,Amount,Debit,Credit\n1/1/2026,Shop,5.00,5.00,\n")).toEqual({
      headerRow: 0, date: 0, description: 1, amount: { kind: "split", out: 3, in: 4 },
    });
  });

  it("takes the longest unused text column when no description name matches", () => {
    expect(guess("Date,Code,What happened,Amount\n1/1/2026,AB,A long explanation of it,-5.00\n")!.description).toBe(2);
    expect(guess("Date,Amount\n1/1/2026,-5.00\n")!.description).toBe(-1);
  });

  it("guesses columns without a header", () => {
    expect(guess("x,01/02/2026,Corner Grocery Store,-5.00,100.00\n")).toEqual({
      headerRow: -1, date: 1, description: 2, amount: { kind: "single", column: 3, positiveIs: "in" },
    });
  });

  it("sets positive as out only for a card or loan with mostly positive amounts", () => {
    const text = "Date,Description,Amount\n1/1/2026,A,5.00\n1/2/2026,B,6.00\n1/3/2026,Payment,-11.00\n1/4/2026,Zero,0.00\n";
    const positive = (type: "checking" | "credit" | "loan" | "savings") =>
      (guess(text, type)!.amount as { positiveIs: string }).positiveIs;
    expect([positive("credit"), positive("loan"), positive("checking"), positive("savings")]).toEqual(["out", "out", "in", "in"]);
    expect((guess("Date,Description,Amount\n1/1/2026,A,5.00\n1/2/2026,B,-6.00\n", "credit")!.amount as { positiveIs: string }).positiveIs).toBe("in");
  });

  it("gives null without a date or an amount, and only looks at 20 records for a header", () => {
    expect(guess("name,color\nfoo,red\n")).toBeNull();
    expect(guess("")).toBeNull();
    expect(guess("Shop,5.00\n")).toBeNull();
    const late = `${"junk,junk,junk\n".repeat(20)}Date,Description,Amount\n1/1/2026,A,5.00\n`;
    expect(guess(late)).toBeNull();
  });
});

describe("csvRows", () => {
  const single: CsvMapping = { headerRow: 0, date: 0, description: 1, amount: { kind: "single", column: 2, positiveIs: "in" } };
  const read = (text: string, mapping: CsvMapping = single) => csvRows(parseCsv(text), mapping);

  it("reads rows with the written signs and lists skipped lines", () => {
    const text = "Date,Description,Amount\n1/1/2026,Coffee,-4.50\nbad,Nothing,1.00\n\n1/2/2026,Pay,\"1,000.00\"\n1/3/2026,Zero,0.00\n1/4/2026,Odd,abc\n1/5/2026\n";
    expect(read(text)).toEqual({
      rows: [row("2026-01-01", "Coffee", -450), row("2026-01-02", "Pay", 100000)],
      skippedLines: [3, 6, 7, 8],
    });
  });

  it("reverses a card file with positive purchases, and CR and DR override the column", () => {
    const card: CsvMapping = { ...single, amount: { kind: "single", column: 2, positiveIs: "out" } };
    const text = "Date,Description,Amount\n1/1/2026,Shop,20.00\n1/2/2026,Payment,-50.00\n1/3/2026,Refund,3.00 CR\n1/4/2026,Fee,-2.00 DR\n";
    expect(read(text, card).rows.map((r) => r.amountCents)).toEqual([-2000, 5000, 300, -200]);
    expect(read(text).rows.map((r) => r.amountCents)).toEqual([2000, -5000, 300, -200]);
  });

  it("uses the nonzero cell of split columns", () => {
    const split: CsvMapping = { headerRow: 0, date: 0, description: 1, amount: { kind: "split", out: 2, in: 3 } };
    const text = "Date,Description,Debit,Credit\n1/1/2026,A,5.00,\n1/2/2026,B,,7.00\n1/3/2026,C,-5.00,0.00\n1/4/2026,D,0.00,-7.00\n1/5/2026,Both,1.00,2.00\n1/6/2026,None,,\n1/7/2026,E,4.00 CR,\n";
    expect(read(text, split)).toEqual({
      rows: [row("2026-01-01", "A", -500), row("2026-01-02", "B", 700), row("2026-01-03", "C", -500), row("2026-01-04", "D", 700), row("2026-01-07", "E", 400)],
      skippedLines: [6, 7],
    });
  });

  it("reads every record without a header, and cleans descriptions", () => {
    const mapping: CsvMapping = { ...single, headerRow: -1 };
    const long = "\u{1F600}".repeat(250);
    const result = read(`1/1/2026,"  a\u0001b\n\tc  ",1.00\n1/2/2026,${long},1.00\n`, mapping);
    expect(result.rows[0]!.description).toBe("a b c");
    expect(result.rows[1]!.description).toBe("\u{1F600}".repeat(200));
    expect(read("1/1/2026,x,1.00\n", { ...mapping, description: -1 }).rows).toEqual([row("2026-01-01", "", 100)]);
  });

  it("does not change its inputs", () => {
    const records = parseCsv("Date,Description,Amount\n1/1/2026,A,1.00\n");
    const copy = structuredClone(records);
    csvRows(records, single);
    guessCsvMapping(records, "credit");
    expect(records).toEqual(copy);
  });
});

describe("statementRows", () => {
  it("reads a checking statement with sections and ignores summary lines", () => {
    const lines = [
      "Test Bank Statement",
      "Beginning balance\t$1,000.00",
      "Deposits and additions",
      "01/05\tPayroll Acme\t2,000.00",
      "REF 12345",
      "Total deposits\t2,000.00",
      "Withdrawals",
      "01/07\t01/06\tCorner Grocery\t45.10",
      "1/9/26 Rent\t900.00",
      "Payments received",
      "Jan 12 Refund desk\t$10.00",
      "Ending balance\t2,064.90",
    ];
    expect(statementRows(lines, "checking", "2026-01-31")).toEqual({
      rows: [
        row("2026-01-05", "Payroll Acme", 200000),
        row("2026-01-07", "Corner Grocery", -4510),
        row("2026-01-09", "Rent", -90000),
        row("2026-01-12", "Refund desk", 1000),
      ],
      skippedLines: [],
    });
  });

  it("takes the first final amount and reads direction from the running balance", () => {
    const lines = [
      "03/01 Opening item 5.00 995.00",
      "03/02 Deposit slip 100.00 1,095.00",
      "03/03 Card shop 20.00 1,075.00",
      "03/04 Unrelated jump 1.00 9,000.00",
      "Deposits",
      "03/05 After jump 2.00 1.00",
    ];
    expect(statementRows(lines, "checking", "2026-03-31").rows.map((r) => r.amountCents)).toEqual([-500, 10000, -2000, -100, 200]);
  });

  it("flips the balance rule for money owed", () => {
    const lines = ["03/01 One 5.00 100.00", "03/02 Purchase 20.00 120.00", "03/03 Payment 50.00 70.00"];
    expect(statementRows(lines, "credit", "2026-03-31").rows.map((r) => r.amountCents)).toEqual([-500, -2000, 5000]);
  });

  it("reads a card statement with negative payments, two dates and CR", () => {
    const lines = [
      "PURCHASES",
      "Feb 3, 2026 Feb 4 Book shop 25.00",
      "02/05 02/06 AUTOPAY PAYMENT -300.00",
      "02/07 Online store (12.00)",
      "02/08 Store credit 4.00 CR",
      "02/09 Cash advance 40.00DR",
    ];
    expect(statementRows(lines, "credit", "2026-02-28").rows).toEqual([
      row("2026-02-03", "Book shop", -2500),
      row("2026-02-05", "AUTOPAY PAYMENT", 30000),
      row("2026-02-07", "Online store", 1200),
      row("2026-02-08", "Store credit", 400),
      row("2026-02-09", "Cash advance", -4000),
    ]);
    expect(statementRows(["02/05 Fee -3.00"], "savings", "2026-02-28").rows[0]!.amountCents).toBe(-300);
    expect(statementRows(["02/05 Fee 3.00-"], "loan", "2026-02-28").rows[0]!.amountCents).toBe(300);
  });

  it("keeps CR and DR that don't follow an amount as part of the description", () => {
    const lines = ["01/05 DR SMITH DENTAL 50.00", "01/06 CR BARD 5.00", "01/07 SMITH CR 6.00", "01/08 Shop 7.00 CR 100.00 DR"];
    expect(statementRows(lines, "checking", "2026-01-31").rows.map((r) => [r.description, r.amountCents])).toEqual([
      ["DR SMITH DENTAL", -5000], ["CR BARD", -500], ["SMITH CR", -600], ["Shop", 700],
    ]);
  });

  it("dates a December to January statement", () => {
    const lines = ["12/30 Old year 1.00", "December 31 Eve 2.00", "01/02 New year 3.00"];
    expect(statementRows(lines, "checking", "2026-01-05").rows.map((r) => r.date)).toEqual(["2025-12-30", "2025-12-31", "2026-01-02"]);
    expect(statementRows(["2/29 Leap 1.00"], "checking", "2026-03-01").rows[0]!.date).toBe("2024-02-29");
    expect(statementRows(["3/1/2027 Later 1.00"], "checking", "2026-03-01").rows[0]!.date).toBe("2027-03-01");
  });

  it("lists only dated lines that give no row, and leaves sections for mixed headings", () => {
    const lines = [
      "01/02 No amount here",
      "Some text 5.00",
      "01/03 Whole number 5",
      "02/30 Bad day 5.00",
      "01/04 Zero 0.00",
      "01/05 9.99",
      "Deposits and withdrawals",
      "01/06 Still default 7.00",
      "Credits",
      "Page 2 of 3",
      "01/07 Still credits 8.00",
      "13/45 Not a date 1.00",
    ];
    expect(statementRows(lines, "checking", "2026-01-31")).toEqual({
      rows: [row("2026-01-06", "Still default", -700), row("2026-01-07", "Still credits", 800)],
      skippedLines: [1, 3, 4, 5, 6],
    });
  });

  it.each(["Deposits", "Credits", "Additions", "Payments received", "Refunds"])("treats %s as money in", (heading) => {
    expect(statementRows(["Fees", heading, "01/02 x 1.00"], "checking", "2026-01-31").rows[0]!.amountCents).toBe(100);
  });
  it.each(["Withdrawals", "Debits", "Checks", "Purchases", "Fees", "Interest charged"])("treats %s as money out", (heading) => {
    expect(statementRows(["Deposits", heading, "01/02 x 1.00"], "checking", "2026-01-31").rows[0]!.amountCents).toBe(-100);
  });
});

describe("guessStatementEnd", () => {
  const today = "2026-04-01";
  it.each(["-", "\u2013", "to", "through"])("takes the second date of a range with %s", (join) => {
    expect(guessStatementEnd(["Printed 3/30/2026", `Period: 02/01/2026 ${join} Feb 28, 2026`], today)).toBe("2026-02-28");
  });
  it("else takes the latest full date no later than 60 days after today", () => {
    expect(guessStatementEnd(["January 3, 2026", "Due 5/31/2026", "Far 6/1/2026", "2/9 short"], today)).toBe("2026-05-31");
    expect(guessStatementEnd(["As of 2026-03-02", "1/5/26"], today)).toBe("2026-03-02");
  });
  it("gives null without one", () => {
    expect(guessStatementEnd(["1/5 nothing", "2/30/2026", "ref 123/4/2026999"], today)).toBeNull();
    expect(guessStatementEnd([], today)).toBeNull();
  });
});

describe("duplicateRows and listImports", () => {
  it("covers each row once", () => {
    const rows = [row("2026-01-01", "a", -100), row("2026-01-01", "b", -100), row("2026-01-02", "c", -100), row("2026-01-01", "d", 100)];
    expect(duplicateRows(rows, [tx("t", "2026-01-01", -100)])).toEqual([true, false, false, false]);
    expect(duplicateRows(rows, [tx("t", "2026-01-01", -100), tx("u", "2026-01-01", -100), tx("v", "2026-01-02", -101)])).toEqual([true, true, false, false]);
    expect(duplicateRows(rows, [])).toEqual([false, false, false, false]);
  });

  it("marks the shared part of overlapping files", () => {
    const first = [row("2026-01-01", "a", -1), row("2026-01-02", "b", -2)];
    const second = [row("2026-01-02", "other words", -2), row("2026-01-03", "c", -3)];
    expect(duplicateRows(second, first.map((r, i) => tx(`t${i}`, r.date, r.amountCents)))).toEqual([true, false]);
  });

  it("knows imported accounts", () => {
    expect(isImportedAccount("import-account-abc")).toBe(true);
    expect(isImportedAccount("sample-checking")).toBe(false);
    expect(isImportedAccount("x-import-account-")).toBe(false);
  });

  it("groups imports, newest first, ignoring other ids", () => {
    const a = "11111111-1111-4111-8111-111111111111";
    const b = "22222222-2222-4222-8222-222222222222";
    const c = "33333333-3333-4333-8333-333333333333";
    const transactions = [
      tx(`import-${b}-0`, "2026-01-05", 1, "acc-b"), tx(`import-${a}-0`, "2026-01-05", 1, "acc-a"),
      tx(`import-${a}-1`, "2026-01-01", 1, "acc-a"), tx(`import-${c}-0`, "2026-02-01", 1, "acc-c"),
      tx("t1", "2026-03-01", 1), tx("import-nope-0", "2026-03-01", 1), tx(`import-${a}`, "2026-03-01", 1),
      tx(`import-${a}-x`, "2026-03-01", 1), tx("import-account-x", "2026-03-01", 1),
    ];
    expect(listImports(transactions)).toEqual([
      { importId: c, accountId: "acc-c", count: 1, from: "2026-02-01", to: "2026-02-01" },
      { importId: a, accountId: "acc-a", count: 2, from: "2026-01-01", to: "2026-01-05" },
      { importId: b, accountId: "acc-b", count: 1, from: "2026-01-05", to: "2026-01-05" },
    ]);
  });
});
