# patch changes.patch-1

target: packages/web/src/changes.ts
markers: use-changes

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix a function in `packages/web/src/changes.ts`.
The marker is `use-changes`.
The current code has a bug where the final `else` block tries to access `result.message`, but TypeScript complains because `result` could be `{ status: "loading" }` at that point, which doesn't have a `message` property.
The fix is to replace the final `else` with `else if (result.status === "error")`.

Let's look at the current code:
```ts
    postChange(token, path, body).then((result) => {
      savingRef.current = false;
      if (result.status === "loaded") {
        onOverview(result.overview);
        setSave({ status: "saved" });
      } else if (result.status === "locked") {
        onLocked();
        setSave({ status: "idle" });
      } else {
        setSave({ status: "error", message: result.message });
      }
    });
```

I need to change the last `else` to `else if (result.status === "error")`.

Let's verify the exact code to write.
```ts
/**
 * A React hook. `save` starts as { status: "idle" }. `change(path, body)`:
 * - does nothing if `token` is null, or while an earlier change is still being saved (track that
 *   with a useRef flag, so two calls before a re-render still send only one request);
 * - else sets save to "saving" and calls postChange(token, path, body). When it resolves, clears
 *   the flag and: "loaded": onOverview(overview), save "saved"; "locked": onLocked(), save "idle";
 *   "error": save { status: "error", message }.
 * The next change replaces an error.
 */
export function useChanges(
  token: string | null,
  onOverview: (overview: Overview) => void,
  onLocked: () => void,
): { save: SaveState; change: Change } {
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const savingRef = useRef(false);

  const change: Change = (path, body) => {
    if (token === null || savingRef.current) return;
    savingRef.current = true;
    setSave({ status: "saving" });
    postChange(token, path, body).then((result) => {
      savingRef.current = false;
      if (result.status === "loaded") {
        onOverview(result.overview);
        setSave({ status: "saved" });
      } else if (result.status === "locked") {
        onLocked();
        setSave({ status: "idle" });
      } else if (result.status === "error") {
        setSave({ status: "error", message: result.message });
      }
    });
  };

  return { save, change };
}
```

I will call `write_function` with the marker `use-changes` and the corrected code.
The instructions say: "Keep the doc comment as it is."
"Keep each signature byte-for-byte"
"Use only the imports already in the file; add none and add no new top-level functions."

Everything looks straightforward. I'll generate the write_function call.
Wait, let's double check the exact formatting.
The code block provided:
```ts
/**
 * A React hook. `save` starts as { status: "idle" }. `change(path, body)`:
 * - does nothing if `token` is null, or while an earlier change is still being saved (track that
 *   with a useRef flag, so two calls before a re-render still send only one request);
 * - else sets save to "saving" and calls postChange(token, path, body). When it resolves, clears
 *   the flag and: "loaded": onOverview(overview), save "saved"; "locked": onLocked(), save "idle";
 *   "error": save { status: "error", message }.
 * The next change replaces an error.
 */
export function useChanges(
  token: string | null,
  onOverview: (overview: Overview) => void,
  onLocked: () => void,
): { save: SaveState; change: Change } {
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const savingRef = useRef(false);

  const change: Change = (path, body) => {
    if (token === null || savingRef.current) return;
    savingRef.current = true;
    setSave({ status: "saving" });
    postChange(token, path, body).then((result) => {
      savingRef.current = false;
      if (result.status === "loaded") {
        onOverview(result.overview);
        setSave({ status: "saved" });
      } else if (result.status === "locked") {
        onLocked();
        setSave({ status: "idle" });
      } else if (result.status === "error") {
        setSave({ status: "error", message: result.message });
      }
    });
  };

  return { save, change };
}
```
Matches exactly. I will proceed.
One minor point: The prompt says "Replace the final `else` with `else if (result.status === "error")`."
I'll apply that exactly.
Ready. 
Calling `write_function`. 
Wait, should I verify the file exists? It's given as `packages/web/src/changes.ts`. The instructions say I can read files if needed, but the prompt already gives me the full function to fix. I'll just write it.
Let's produce the tool call. 
All good. 
Proceeding. 
`write_function(marker="use-changes", code=...)`
Done. 
Output matches requirement.

### Tool write_function

```
{"marker":"use-changes","code":"/**\n * A React hook. `save` starts as { status: \"idle\" }. `change(path, body)`:\n * - does nothing if `token` is null, or while an earlier change is still being saved (track that\n *   with a useRef flag, so two calls before a re-render still send only one request);\n * - else sets save to \"saving\" and calls postChange(token, path, body). When it resolves, clears\n *   the flag and: \"loaded\": onOverview(overview), save \"saved\"; \"locked\": onLocked(), save \"idle\";\n *   \"error\": save { status: \"error\", message }.\n * The next change replaces an error.\n */\nexport function useChanges(\n  token: string | null,\n  onOverview: (overview: Overview) => void,\n  onLocked: () => void,\n): { save: SaveState; change: Change } {\n  const [save, setSave] = useState<SaveState>({ status: \"idle\" });\n  const savingRef = useRef(false);\n\n  const change: Change = (path, body) => {\n    if (token === null || savingRef.current) return;\n    savingRef.current = true;\n    setSave({ status: \"saving\" });\n    postChange(token, path, body).then((result) => {\n      savingRef.current = false;\n      if (result.status === \"loaded\") {\n        onOverview(result.overview);\n        setSave({ status: \"saved\" });\n      } else if (result.status === \"locked\") {\n        onLocked();\n        setSave({ status: \"idle\" });\n      } else if (result.status === \"error\") {\n        setSave({ status: \"error\", message: result.message });\n      }\n    });\n  };\n\n  return { save, change };\n}"}
```

→

```
OK: wrote 37 lines between the use-changes markers; all functions written
```

## Stopped: every marker written
