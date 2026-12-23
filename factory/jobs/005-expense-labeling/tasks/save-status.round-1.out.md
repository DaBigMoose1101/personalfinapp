# patch save-status.round-1

target: packages/web/src/SaveStatus.tsx
markers: save-status

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `SaveStatus` function in `packages/web/src/SaveStatus.tsx`.
The current implementation just shows `save.message` directly in the alert paragraph.
The fix instructions say:
1. For `message === NOT_RUNNING`, show it unchanged.
2. Otherwise, show `Couldn't save: ${message with "." added if missing} Reload the page to see the latest.`

Let's look at the current code:
```tsx
{save.status === "error" && <p role="alert">{save.message}</p>}
```

I need to change it to:
```tsx
{save.status === "error" && (
  <p role="alert">
    {save.message === NOT_RUNNING
      ? save.message
      : `Couldn't save: ${save.message}${save.message.endsWith(".") ? "" : "."} Reload the page to see the latest.`}
  </p>
)}
```

Wait, I should check the exact imports and types to make sure `NOT_RUNNING` is available or if I need to import it. The prompt says "NOT_RUNNING is already imported from ./load.ts." but let's check the file to see what's imported.

Let's read `packages/web/src/SaveStatus.tsx` to see the current imports.
Also, check `packages/web/src/changes.ts` for `SaveState` and `NOT_RUNNING` if needed, but the prompt says it's already imported.

Let's read the file first.

### Tool read_file

```
{"path":"packages/web/src/SaveStatus.tsx"}
```

→

```
    1  import type { ReactElement } from "react";
    2  import type { SaveState } from "./changes.ts";
    3  import { NOT_RUNNING } from "./load.ts";
    4  
    5  // FACTORY:BEGIN save-status
    6  /**
    7   * The line that stays at the bottom of the window:
    8   * <div className="save-line">
    9   *   <p aria-live="polite">  "Saving..." while saving, "Saved" when saved, else empty
   10   *   <p role="alert">, only for an error
   11   * </div>
   12   * The alert's text is one string. If message is NOT_RUNNING, it is the message itself. Otherwise
   13   * "Couldn't save: <message> Reload the page to see the latest.", where a "." is added after the
   14   * message if it doesn't already end with one.
   15   * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role
   16   * (in particular not role="status").
   17   */
   18  export function SaveStatus({ save }: { save: SaveState }): ReactElement {
   19    let text = "";
   20    if (save.status === "saving") text = "Saving...";
   21    else if (save.status === "saved") text = "Saved";
   22  
   23    return (
   24      <div className="save-line">
   25        <p aria-live="polite">{text}</p>
   26        {save.status === "error" && <p role="alert">{save.message}</p>}
   27      </div>
   28    );
   29  }
   30  // FACTORY:END save-status
```

## Turn 2 (tool_calls)

### Thinking

The file already imports `NOT_RUNNING` from `./load.ts`.
I just need to modify the JSX inside the `save-status` marker.

Current:
```tsx
        {save.status === "error" && <p role="alert">{save.message}</p>}
```

New:
```tsx
        {save.status === "error" && (
          <p role="alert">
            {save.message === NOT_RUNNING
              ? save.message
              : `Couldn't save: ${save.message}${save.message.endsWith(".") ? "" : "."} Reload the page to see the latest.`}
          </p>
        )}
```

Let's construct the full function to pass to `write_function`.

### Tool write_function

```
{"marker":"save-status","code":"/**\n * The line that stays at the bottom of the window:\n * <div className=\"save-line\">\n *   <p aria-live=\"polite\">  \"Saving...\" while saving, \"Saved\" when saved, else empty\n *   <p role=\"alert\">, only for an error\n * </div>\n * The alert's text is one string. If message is NOT_RUNNING, it is the message itself. Otherwise\n * \"Couldn't save: <message> Reload the page to see the latest.\", where a \".\" is added after the\n * message if it doesn't already end with one.\n * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role\n * (in particular not role=\"status\").\n */\nexport function SaveStatus({ save }: { save: SaveState }): ReactElement {\n  let text = \"\";\n  if (save.status === \"saving\") text = \"Saving...\";\n  else if (save.status === \"saved\") text = \"Saved\";\n\n  return (\n    <div className=\"save-line\">\n      <p aria-live=\"polite\">{text}</p>\n      {save.status === \"error\" && (\n        <p role=\"alert\">\n          {save.message === NOT_RUNNING\n            ? save.message\n            : `Couldn't save: ${save.message}${save.message.endsWith(\".\") ? \"\" : \".\"} Reload the page to see the latest.`}\n        </p>\n      )}\n    </div>\n  );\n}"}
```

→

```
OK: wrote 30 lines between the save-status markers; all functions written
```

## Stopped: every marker written
