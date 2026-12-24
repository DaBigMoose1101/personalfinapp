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
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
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
  const id = useId();
  const [dataSet, setDataSet] = useState<ExportDataSet>("transactions");
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const running = useRef(false);

  const handleDownload = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setStatus("Preparing the file...");

    const result = await loadExport(token, dataSet, format);

    if (result.status === "loaded") {
      saveBlob(result.blob, exportFileName(dataSet, format));
      setStatus(`Downloaded ${exportFileName(dataSet, format)}.`);
    } else if (result.status === "locked") {
      setStatus("");
      onLocked();
    } else {
      setStatus("");
      setError(result.message);
    }

    setBusy(false);
    running.current = false;
  };

  return (
    <section aria-labelledby={id}>
      <h2 id={id}>Export</h2>
      <div className="export-form">
        <label>
          Data{" "}
          <select
            value={dataSet}
            onChange={(e) => setDataSet(e.target.value as ExportDataSet)}
          >
            {EXPORT_DATA_SETS.map((ds) => (
              <option key={ds} value={ds}>
                {DATA_SET_LABELS[ds]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Format{" "}
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ExportFormat)}
          >
            {EXPORT_FORMATS.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-disabled={busy ? "true" : undefined} onClick={handleDownload}>
          Download
        </button>
      </div>
      <p className="note">
        Files your agent exports are saved in {exportsDir}. Exporting the same data again replaces
        the file, so copy it elsewhere before editing it.
      </p>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
// FACTORY:END export-section
