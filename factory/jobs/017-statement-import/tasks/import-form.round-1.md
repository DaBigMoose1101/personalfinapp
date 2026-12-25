target: packages/web/src/import-form.ts
markers: use-import-file, save-request

## Current code

```ts
/**
 * A React hook holding the chosen statement. file starts null, loading false, error "".
 * choose(f): first clears file and error and counts the call, so anything still loading is
 * ignored; with null it then sets loading false and does nothing more. Else loading is true while:
 * - isPdfFile(f) and f is over MAX_PDF_BYTES: error "That file is over 10 MB. Download a shorter
 *   date range, or use CSV." and no request;
 * - isPdfFile(f): await loadPdfLines(token, f). "loaded": file = { importId, kind: "pdf", lines };
 *   "locked": onLocked(); "error": error = the message.
 * - else (CSV): over MAX_CSV_BYTES: error "That file is over 10 MB." (and no reading). Else file =
 *   { importId, kind: "csv", records: parseCsv(await f.text()) }.
 * A failure to read the file: error "Couldn't read that file.". importId is crypto.randomUUID(),
 * made once per choose. A result that arrives after a later choose or clear is ignored (count
 * calls in a useRef). No request is made for a CSV.
 * clear(): back to the start, and ignores anything still loading.
 */
export function useImportFile(token: string, onLocked: () => void): ImportFile {
  const [file, setFile] = useState<ChosenFile | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const callCount = useRef(0);

  const choose = (f: File | null) => {
    setFile(null);
    setError("");
    if (f === null) return;

    const currentCall = ++callCount.current;
    const importId = crypto.randomUUID();

    const doCsv = async () => {
      if (f.size > MAX_CSV_BYTES) {
        if (callCount.current === currentCall) {
          setError("That file is over 10 MB.");
          setLoading(false);
        }
        return;
      }
      try {
        const text = await f.text();
        if (callCount.current === currentCall) {
          setFile({ importId, kind: "csv", records: parseCsv(text) });
          setLoading(false);
        }
      } catch {
        if (callCount.current === currentCall) {
          setError("Couldn't read that file.");
          setLoading(false);
        }
      }
    };

    const doPdf = async () => {
      setLoading(true);
      try {
        const result = await loadPdfLines(token, f);
        if (callCount.current !== currentCall) return;
        if (result.status === "loaded") {
          setFile({ importId, kind: "pdf", lines: result.lines });
          setLoading(false);
        } else if (result.status === "locked") {
          onLocked();
        } else {
          setError(result.message);
          setLoading(false);
        }
      } catch {
        if (callCount.current === currentCall) {
          setError("Couldn't read that file.");
          setLoading(false);
        }
      }
    };

    setLoading(true);
    isPdfFile(f).then((isPdf) => {
      if (callCount.current !== currentCall) return;
      if (isPdf) {
        doPdf();
      } else {
        doCsv();
      }
    }).catch(() => {
      if (callCount.current === currentCall) {
        setError("Couldn't read that file.");
        setLoading(false);
      }
    });
  };

  const clear = () => {
    ++callCount.current;
    setFile(null);
    setLoading(false);
    setError("");
  };

  return { file, loading, error, choose, clear };
}

/**
 * The body to POST to /api/import/save, or the message saying why not. `account` is the selected
 * existing account, or null for a new one. Rows are the ticked ones, as {date, description,
 * amountCents} only. Checked in this order, returning { error }:
 * 1. no ticked row: "Tick at least one transaction."
 * 2. new: name or bank (both trimmed) empty: "Enter a name and bank for the new account."
 * 3. new: name or bank over 60 characters, or changed by cleanBankText: "Use a name and bank of up
 *    to 60 characters, without long numbers."
 * 4. new with a blank balance: "Enter the balance now.", or for "credit" and "loan" "Enter the
 *    amount owed now."
 * 5. a non-blank balance for which balanceCents (with the account's type, or draft.type when new)
 *    is null: "Enter the balance as an amount, like 1234.56."
 *    Rule 5 applies to an existing account too: it must never send null for a non-blank balance.
 * An existing account with a blank balance sends balanceCents null. New: name and institution are
 * the trimmed name and bank.
 */
export function saveRequest(importId: string, draft: AccountDraft, account: Account | null, rows: PreviewRow[]): { body: SaveRequest } | { error: string } {
  const ticked = rows.filter((r) => r.ticked);
  if (ticked.length === 0) return { error: "Tick at least one transaction." };

  const isNew = account === null;
  const trimmedName = draft.name.trim();
  const trimmedBank = draft.bank.trim();

  if (isNew) {
    if (trimmedName.length === 0 || trimmedBank.length === 0) {
      return { error: "Enter a name and bank for the new account." };
    }
    if (trimmedName.length > 60 || trimmedBank.length > 60 || cleanBankText(trimmedName) !== trimmedName || cleanBankText(trimmedBank) !== trimmedBank) {
      return { error: "Use a name and bank of up to 60 characters, without long numbers." };
    }
    if (draft.balance.trim().length === 0) {
      if (draft.type === "credit" || draft.type === "loan") {
        return { error: "Enter the amount owed now." };
      }
      return { error: "Enter the balance now." };
    }
    const bc = balanceCents(draft.balance, draft.type);
    if (bc === null) {
      return { error: "Enter the balance as an amount, like 1234.56." };
    }
    return {
      body: {
        importId,
        account: { kind: "new", name: trimmedName, institution: trimmedBank, type: draft.type, balanceCents: bc },
        rows: ticked.map((r) => ({ date: r.date, description: r.description, amountCents: r.amountCents })),
      },
    };
  }

  // Existing account
  const bc = balanceCents(draft.balance.trim().length === 0 ? "" : draft.balance, account.type);
  return {
    body: {
      importId,
      account: { kind: "existing", id: account.id, balanceCents: bc },
      rows: ticked.map((r) => ({ date: r.date, description: r.description, amountCents: r.amountCents })),
    },
  };
}
```

## Diagnosis and fixes

1. use-import-file: `choose(null)` returns before `++callCount.current`, so a read in progress still shows up later and loading stays true. In choose, do `const currentCall = ++callCount.current;` first, then setFile(null), setError(""), and if f === null: setLoading(false) and return.
2. use-import-file: in doPdf, before calling loadPdfLines: if f.size > MAX_PDF_BYTES, set error "That file is over 10 MB. Download a shorter date range, or use CSV.", setLoading(false) and return.
3. save-request: for an existing account a balance that doesn't parse ("12,34") is sent as null. If draft.balance.trim() is not empty and balanceCents(draft.balance, account.type) is null, return { error: "Enter the balance as an amount, like 1234.56." }. A blank one stays null.

## Context

MAX_PDF_BYTES is declared at the top of the file.

## Tests

packages/web/src/import.test.tsx: import-form, 'review round 1'.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
