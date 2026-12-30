// The one way to read and write the data directory. Every file is validated in both directions.
import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  accountsSchema,
  categoriesSchema,
  debtInputsSchema,
  receiptsSchema,
  type Receipt,
  type DebtInputs,
  labelsSchema,
  liabilitiesSchema,
  chartSpecSchema,
  metricSpecSchema,
  type MetricSpec,
  budgetsSchema,
  goalsSchema,
  proposalSchema,
  rulesSchema,
  transactionSchema,
  type Account,
  type Category,
  type Label,
  type Liability,
  type Goal,
  type Proposal,
  type RuleProposal,
  type Transaction,
  type ChartSpec,
} from "@finapp/shared/schemas";
import type { z } from "zod";

export type DataSet = "sample" | "sandbox" | "production";

/** A data file that is damaged or would be. Never carries file contents or values. */
export class DataFileError extends Error {
  override name = "DataFileError";
}

export interface DataFile<T> {
  name: string;
  schema: z.ZodType<T>;
  empty: () => T;
}

export const ACCOUNTS_FILE: DataFile<Account[]> = {
  name: "accounts.json",
  schema: accountsSchema,
  empty: () => [],
};

export const LIABILITIES_FILE: DataFile<Liability[]> = {
  name: "liabilities.json",
  schema: liabilitiesSchema,
  empty: () => [],
};

export const LABELS_FILE: DataFile<Record<string, Label>> = {
  name: "labels.json",
  schema: labelsSchema,
  empty: () => ({}),
};

export const CATEGORIES_FILE: DataFile<Category[]> = {
  name: "categories.json",
  schema: categoriesSchema,
  empty: () => [],
};

export const RULES_FILE: DataFile<Record<string, Category>> = {
  name: "rules.json",
  schema: rulesSchema,
  empty: () => ({}),
};

/** Category to monthly limit in cents. */
export const BUDGETS_FILE: DataFile<Record<string, number>> = {
  name: "budgets.json",
  schema: budgetsSchema,
  empty: () => ({}),
};

export const GOALS_FILE: DataFile<Record<string, Goal>> = {
  name: "goals.json",
  schema: goalsSchema,
  empty: () => ({}),
};

/** The extra payment and missing terms the user typed. Apart from LIABILITIES_FILE, which a sync rewrites. */
export const DEBT_INPUTS_FILE: DataFile<DebtInputs> = {
  name: "debt-inputs.json",
  schema: debtInputsSchema,
  empty: () => ({ extraCents: 0, terms: [] }),
};

/** The receipts the agent submitted from email, in submission order. */
export const RECEIPTS_FILE: DataFile<Receipt[]> = {
  name: "email-receipts.json",
  schema: receiptsSchema,
  empty: () => [],
};

/** A proposal id: a UUID in lowercase. */
const PROPOSAL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A month, 01 to 12. */
const MONTH = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

/**
 * The directory of one data set: <dataDir>/<set> (use path.join).
 */
export function dataSetDir(dataDir: string, set: DataSet): string {
  return join(dataDir, set);
}

/**
 * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
 * issue joined with "." (for example "0.balanceCents"). If the first segment of the path is
 * a string, it is a record key (a merchant name or transaction id, so file contents) and is
 * replaced by "*" ("*.category"); array files start with a number. If the path is empty,
 * returns "<prefix>: invalid value". Uses nothing else from the error (never its message
 * or input).
 */
function invalidValueMessage(prefix: string, error: z.ZodError): string {
  const pathSegments = [...(error.issues[0]?.path ?? [])];
  if (pathSegments.length > 0) {
    const first = pathSegments[0];
    if (typeof first === "string") {
      pathSegments[0] = "*";
    }
  }
  const path = pathSegments.join(".");
  if (path === "") {
    return `${prefix}: invalid value`;
  }
  return `${prefix}: invalid value at ${path}`;
}

/**
 * Replaces the file at `path` with `content` (a string is written as UTF-8) so a reader sees the old or the new file.
 * 1. Creates missing parent directories with mode 0o700 (mkdir recursive).
 * 2. Creates a uniquely named temporary file `<path>.<randomUUID()>.tmp`, in the same
 *    directory, with open(tmp, "wx", 0o600).
 * 3. Writes the content, flushes it to disk (handle.sync()), closes the handle.
 * 4. Renames the temporary file over `path`.
 * If anything after the temporary file's creation fails, closes the handle, removes the
 * temporary file and rejects with the original error (a cleanup failure must not replace it).
 * The old file is then untouched.
 */
export async function writeFileAtomic(path: string, content: string | Buffer): Promise<void> {
  const parentDir = dirname(path);
  await mkdir(parentDir, { recursive: true, mode: 0o700 });

  const tmpPath = `${path}.${randomUUID()}.tmp`;
  let handle: Awaited<ReturnType<typeof open>> | undefined;

  try {
    handle = await open(tmpPath, "wx", 0o600);
    await handle.writeFile(content, "utf8");
    await handle.sync();
    await handle.close();
    await rename(tmpPath, path);
  } catch (originalError) {
    if (handle) {
      await handle.close().catch(() => {});
    }
    await rm(tmpPath, { force: true }).catch(() => {});
    throw originalError;
  }
}

/**
 * Reads and validates <dir>/<file.name>.
 * A missing file (error code "ENOENT") resolves to file.empty(). Other file system errors
 * pass through unchanged. Text that is not valid JSON (including an empty file) rejects with
 * DataFileError("<name> is damaged: not valid JSON"). A value that fails file.schema rejects
 * with DataFileError(invalidValueMessage("<name> is damaged", error)). <name> is file.name.
 * No error carries the file's contents, in its message or as a `cause`.
 */
export async function readDataFile<T>(dir: string, file: DataFile<T>): Promise<T> {
  const filePath = join(dir, file.name);

  let text: string;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && (error as { code: string }).code === "ENOENT") {
      return file.empty();
    }
    throw error;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new DataFileError(`${file.name} is damaged: not valid JSON`);
  }

  const result = file.schema.safeParse(parsed);
  if (!result.success) {
    throw new DataFileError(invalidValueMessage(`${file.name} is damaged`, result.error));
  }

  return result.data;
}

/**
 * Validates `value` with file.schema, then writes it to <dir>/<file.name> with
 * writeFileAtomic, as JSON indented by two spaces with a final newline.
 * An invalid value rejects with
 * DataFileError(invalidValueMessage("Refusing to write <name>", error)) and writes nothing
 * (no directory is created either).
 */
export async function writeDataFile<T>(dir: string, file: DataFile<T>, value: T): Promise<void> {
  const result = file.schema.safeParse(value);
  if (!result.success) {
    throw new DataFileError(invalidValueMessage(`Refusing to write ${file.name}`, result.error));
  }

  const filePath = join(dir, file.name);
  const text = JSON.stringify(result.data, null, 2) + "\n";
  await writeFileAtomic(filePath, text);
}

/**
 * The name, relative to a data set directory, of one month's file:
 * "transactions/<month>.jsonl". A month that does not match MONTH (for example "2026-13",
 * "2026-1", "../x") throws RangeError("Month must look like 2026-12").
 */
function transactionFileName(month: string): string {
  if (!MONTH.test(month)) {
    throw new RangeError("Month must look like 2026-12");
  }
  return `transactions/${month}.jsonl`;
}

/**
 * The months ("YYYY-MM", matching MONTH) that have a <dir>/transactions/<month>.jsonl,
 * oldest first. Every other name is ignored, and so are directories (read the entries with
 * withFileTypes). A missing transactions directory (code "ENOENT") resolves to []. Other
 * file system errors pass through.
 */
export async function listTransactionMonths(dir: string): Promise<string[]> {
  const transactionsDir = join(dir, "transactions");
  const entries = await readdir(transactionsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });

  const months: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const match = entry.name.match(/^(\d{4}-\d{2})\.jsonl$/);
    if (match && match[1] && MONTH.test(match[1])) {
      months.push(match[1]);
    }
  }
  return months.sort();
}

/**
 * Reads one month's file: one JSON transaction per line, returned in file order.
 * transactionFileName(month) is called first, so a malformed month rejects with its
 * RangeError before the disk is touched. A missing file (code "ENOENT") resolves to [];
 * other file system errors pass through. Lines that are blank (empty after trim) are skipped.
 * A line that is bad JSON, fails transactionSchema, has a date outside `month`, or repeats an
 * earlier line's id rejects with DataFileError("transactions/<month>.jsonl is damaged: line <n>"),
 * where n counts from 1 and includes blank lines. No error carries file contents.
 */
export async function readTransactions(dir: string, month: string): Promise<Transaction[]> {
  const relPath = transactionFileName(month);
  const filePath = join(dir, relPath);

  let text: string;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as { code: string }).code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const lines = text.split("\n");
  const seenIds = new Set<string>();
  const results: Transaction[] = [];

  for (let lineNum = 1; lineNum <= lines.length; lineNum++) {
    const line = lines[lineNum - 1]!;
    if (line.trim() === "") continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }

    const result = transactionSchema.safeParse(parsed);
    if (!result.success) {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }

    const tx = result.data;

    if (!tx.date.startsWith(month + "-")) {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }

    if (seenIds.has(tx.id)) {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }
    seenIds.add(tx.id);

    results.push(tx);
  }

  return results;
}

/**
 * Replaces one month's file, using writeFileAtomic: one JSON object per line, sorted by
 * `date` then `id` (plain string comparison with < and >, not localeCompare), each line ending
 * in "\n". An empty array writes an empty file. The input array is not changed.
 * transactionFileName(month) is called first (RangeError for a malformed month). Then items
 * are checked in input order; one that fails transactionSchema, has a date outside `month`, or
 * repeats an earlier id rejects with
 * DataFileError("Refusing to write transactions/<month>.jsonl: invalid item <index>")
 * (index from 0) and nothing is written.
 */
export async function writeTransactions(
  dir: string,
  month: string,
  transactions: Transaction[],
): Promise<void> {
  const relPath = transactionFileName(month);

  const seenIds = new Set<string>();
  for (const [i, tx] of transactions.entries()) {
    const result = transactionSchema.safeParse(tx);
    if (!result.success) {
      throw new DataFileError(
        `Refusing to write ${relPath}: invalid item ${i}`,
      );
    }

    if (!tx.date.startsWith(month + "-")) {
      throw new DataFileError(
        `Refusing to write ${relPath}: invalid item ${i}`,
      );
    }

    if (seenIds.has(tx.id)) {
      throw new DataFileError(
        `Refusing to write ${relPath}: invalid item ${i}`,
      );
    }
    seenIds.add(tx.id);
  }

  const sorted = [...transactions].sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });

  const text = sorted.map((tx) => JSON.stringify(tx)).join("\n");
  const finalText = sorted.length > 0 ? text + "\n" : "";

  await writeFileAtomic(join(dir, relPath), finalText);
}

/**
 * The ids of the waiting proposals in data set directory `dir`, sorted: every entry of
 * <dir>/proposals named <id>.json where <id> matches PROPOSAL_ID. Every other name is ignored,
 * and so are directories (read the entries with withFileTypes). Files are not opened, so damaged
 * ones are listed too. A missing proposals directory (code "ENOENT") resolves to []; other file
 * system errors pass through.
 */
export async function listProposalIds(dir: string): Promise<string[]> {
  const proposalsDir = join(dir, "proposals");
  const entries = await readdir(proposalsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });

  const ids: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/);
    if (match) {
      ids.push(match[1]!);
    }
  }
  return ids.sort();
}

/**
 * Every waiting proposal of any kind, in listProposalIds order (sorted by id). Each file
 * proposals/<id>.json is read with readDataFile and a DataFile whose name is
 * "proposals/<id>.json", whose schema is proposalSchema.nullable() and whose empty() gives null.
 * So a file that disappears after the listing gives null and is skipped, and a damaged one
 * rejects with DataFileError like other data files. Other errors pass through.
 */
export async function listProposals(dir: string): Promise<{ id: string; proposal: Proposal }[]> {
  const ids = await listProposalIds(dir);
  const results: { id: string; proposal: Proposal }[] = [];

  for (const id of ids) {
    const file: DataFile<Proposal | null> = {
      name: `proposals/${id}.json`,
      schema: proposalSchema.nullable(),
      empty: () => null,
    };
    const proposal = await readDataFile(dir, file);
    if (proposal !== null) {
      results.push({ id, proposal });
    }
  }

  return results;
}

/**
 * The waiting rule proposals: the entries of listProposals(dir) whose proposal.kind is "rule", in
 * the same order. Errors pass through (so any damaged proposal file rejects).
 */
export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {
  const proposals = await listProposals(dir);
  return proposals
    .filter((p): p is { id: string; proposal: RuleProposal } => p.proposal.kind === "rule")
    .map(({ id, proposal }) => ({ id, proposal }));
}

/**
 * Writes <dir>/proposals/<id>.json with writeDataFile (name "proposals/<id>.json", schema
 * proposalSchema), which validates, creates directories and writes atomically. If `id` does
 * not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before touching the disk.
 */
export async function writeProposal(dir: string, id: string, proposal: Proposal): Promise<void> {
  if (!PROPOSAL_ID.test(id)) {
    throw new RangeError("Bad proposal id");
  }

  const file: DataFile<Proposal> = {
    name: `proposals/${id}.json`,
    schema: proposalSchema,
    empty: () => {
      throw new Error("unreachable");
    },
  };
  await writeDataFile(dir, file, proposal);
}

/**
 * Removes <dir>/proposals/<id>.json. A missing file is fine; other file system errors pass
 * through. If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before
 * touching the disk.
 */
export async function deleteProposal(dir: string, id: string): Promise<void> {
  if (!PROPOSAL_ID.test(id)) {
    throw new RangeError("Bad proposal id");
  }

  const filePath = join(dir, "proposals", `${id}.json`);
  await rm(filePath, { force: true });
}

/**
 * The ids of the saved charts in data set directory `dir`, sorted: every entry of <dir>/charts
 * named <id>.json where <id> matches PROPOSAL_ID (a lowercase UUID). Exactly the rules of
 * listProposalIds: other names and directories are ignored, files are not opened, a missing
 * directory gives [], other file system errors pass through.
 */
export async function listChartIds(dir: string): Promise<string[]> {
  const chartsDir = join(dir, "charts");
  const entries = await readdir(chartsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });

  const ids: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/);
    if (match) {
      ids.push(match[1]!);
    }
  }
  return ids.sort();
}

/**
 * The saved charts, in listChartIds order. Each charts/<id>.json is read with readDataFile and
 * a DataFile named "charts/<id>.json" whose schema is chartSpecSchema.nullable() and whose
 * empty() gives null, so a file that disappears after the listing is skipped and a damaged one
 * rejects with DataFileError. Like listProposals.
 */
export async function listCharts(dir: string): Promise<{ id: string; spec: ChartSpec }[]> {
  const ids = await listChartIds(dir);
  const results: { id: string; spec: ChartSpec }[] = [];

  for (const id of ids) {
    const file: DataFile<ChartSpec | null> = {
      name: `charts/${id}.json`,
      schema: chartSpecSchema.nullable(),
      empty: () => null,
    };
    const spec = await readDataFile(dir, file);
    if (spec !== null) {
      results.push({ id, spec });
    }
  }

  return results;
}

/**
 * Writes <dir>/charts/<id>.json with writeDataFile (name "charts/<id>.json", schema
 * chartSpecSchema). If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad chart id")
 * before touching the disk.
 */
export async function writeChart(dir: string, id: string, spec: ChartSpec): Promise<void> {
  if (!PROPOSAL_ID.test(id)) {
    throw new RangeError("Bad chart id");
  }

  const file: DataFile<ChartSpec> = {
    name: `charts/${id}.json`,
    schema: chartSpecSchema,
    empty: () => {
      throw new Error("unreachable");
    },
  };
  await writeDataFile(dir, file, spec);
}

/**
 * Removes <dir>/charts/<id>.json. A missing file is fine; other file system errors pass
 * through. If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad chart id") before
 * touching the disk.
 */
export async function deleteChart(dir: string, id: string): Promise<void> {
  if (!PROPOSAL_ID.test(id)) {
    throw new RangeError("Bad chart id");
  }

  const filePath = join(dir, "charts", `${id}.json`);
  await rm(filePath, { force: true });
}

/**
 * The ids of the saved metrics in data set directory `dir`, sorted: every entry of <dir>/metrics
 * named <id>.json where <id> matches PROPOSAL_ID. Exactly the rules of listChartIds: other names
 * and directories are ignored, files are not opened, a missing directory gives [], other file
 * system errors pass through.
 */
export async function listMetricIds(dir: string): Promise<string[]> {
  const metricsDir = join(dir, "metrics");
  const entries = await readdir(metricsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });

  const ids: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/);
    if (match) {
      ids.push(match[1]!);
    }
  }
  return ids.sort();
}

/**
 * The saved metrics, in listMetricIds order. Each metrics/<id>.json is read with readDataFile and
 * a DataFile named "metrics/<id>.json" whose schema is metricSpecSchema.nullable() and whose
 * empty() gives null, so a file that disappears after the listing is skipped and a damaged one
 * rejects with DataFileError. Like listCharts.
 */
export async function listMetrics(dir: string): Promise<{ id: string; spec: MetricSpec }[]> {
  const ids = await listMetricIds(dir);
  const results: { id: string; spec: MetricSpec }[] = [];

  for (const id of ids) {
    const file: DataFile<MetricSpec | null> = {
      name: `metrics/${id}.json`,
      schema: metricSpecSchema.nullable(),
      empty: () => null,
    };
    const spec = await readDataFile(dir, file);
    if (spec !== null) {
      results.push({ id, spec });
    }
  }

  return results;
}

/**
 * Writes <dir>/metrics/<id>.json with writeDataFile (name "metrics/<id>.json", schema
 * metricSpecSchema). If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad metric id")
 * before touching the disk. Like writeChart.
 */
export async function writeMetric(dir: string, id: string, spec: MetricSpec): Promise<void> {
  if (!PROPOSAL_ID.test(id)) {
    throw new RangeError("Bad metric id");
  }

  const file: DataFile<MetricSpec> = {
    name: `metrics/${id}.json`,
    schema: metricSpecSchema,
    empty: () => {
      throw new Error("unreachable");
    },
  };
  await writeDataFile(dir, file, spec);
}

/**
 * Removes <dir>/metrics/<id>.json. A missing file is fine; other file system errors pass through.
 * If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad metric id") before touching
 * the disk. Like deleteChart.
 */
export async function deleteMetric(dir: string, id: string): Promise<void> {
  if (!PROPOSAL_ID.test(id)) {
    throw new RangeError("Bad metric id");
  }

  const filePath = join(dir, "metrics", `${id}.json`);
  await rm(filePath, { force: true });
}
