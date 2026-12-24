// Downloading one data set as a CSV or Excel file.
import { EXPORT_DATA_SETS, EXPORT_FORMATS, exportFileName, type ExportDataSet, type ExportFormat } from "@finapp/shared/export";
import { useId, useRef, useState, type ReactElement } from "react";
import { loadExport } from "./load.ts";

const DATA_SET_LABELS: Record<ExportDataSet, string> = {
  transactions: "Transactions",
  accounts: "Accounts",
  debts: "Debts",
  "cash-flow": "Cash flow by month",
  spending: "Spending by category",
  budgets: "Budgets",
  goals: "Goals",
  rules: "Labeling rules",
};

const FORMAT_LABELS: Record<ExportFormat, string> = { csv: "CSV", xlsx: "Excel" };

type Props = { token: string; exportsDir: string; onLocked: () => void };

// FACTORY:BEGIN save-blob
/**
 * Makes the browser download `blob` as `fileName`: url = URL.createObjectURL(blob), a
 * document.createElement("a") with href url and download fileName, appended to document.body,
 * click()ed, then removed, and URL.revokeObjectURL(url). The link is removed and the URL revoked
 * even if click() throws (try/finally).
 */
function saveBlob(blob: Blob, fileName: string): void {
  throw new Error("not implemented");
}
// FACTORY:END save-blob

// FACTORY:BEGIN export-section
/**
 * <section aria-labelledby={id}> (id from useId) holding, in order:
 * - <h2 id={id}>Export</h2>
 * - <div className="export-form"> with
 *   <label>Data <select> with one <option value={dataSet}> per EXPORT_DATA_SETS, its text
 *   DATA_SET_LABELS[dataSet]</select></label>,
 *   <label>Format <select> with one option per EXPORT_FORMATS, text FORMAT_LABELS</select></label>,
 *   <button type="button" aria-disabled={busy ? "true" : undefined}>Download</button>
 * - <p className="note">Files your agent exports are saved in {exportsDir}. Exporting the same
 *   data again replaces the file, so copy it elsewhere before editing it.</p> (the text reads as
 *   one sentence pair; exportsDir is only ever React text)
 * - <p role="status">{status}</p>, rendered only while the status text is not empty
 * - <p role="alert">{error}</p>, rendered only while there is an error
 * The selects are controlled and start as "transactions" and "csv".
 * Clicking Download: do nothing while one is running (check a useRef flag, so two clicks before a
 * re-render still make one request; the state `busy` only drives aria-disabled). Else mark it
 * running, clear the error, set the status "Preparing the file...", and await
 * loadExport(token, dataSet, format) with the values selected at the click. Then:
 * - "loaded": saveBlob(result.blob, exportFileName(dataSet, format)), status
 *   "Downloaded <file name>.";
 * - "locked": clear the status and call onLocked();
 * - "error": clear the status and show result.message as the error.
 * Afterwards it is no longer running. The next download clears the error.
 */
export function ExportSection({ token, exportsDir, onLocked }: Props): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END export-section
