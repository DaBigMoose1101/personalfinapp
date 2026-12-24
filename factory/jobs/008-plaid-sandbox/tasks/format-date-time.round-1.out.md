# implement format-date-time.round-1

target: packages/web/src/format.ts
markers: format-date-time

## Turn 1 (tool_calls)

### Thinking

The user wants me to implement the `formatDateTime` function in `packages/web/src/format.ts`. The marker is `format-date-time`.

Looking at the stub:
```ts
/**
 * An ISO date-time as local date and time, without seconds, in the dashboard's style:
 * "Dec 23, 2026, 3:04 PM". Uses new Date(iso).toLocaleString("en-US", { dateStyle: "medium",
 * timeStyle: "short" }). `iso` is a valid date-time.
 */
export function formatDateTime(iso: string): string {
  throw new Error("not implemented");
}
```

The implementation is straightforward - I just need to call `new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })`.

Let me write this function.

### Tool write_function

```
{"marker":"format-date-time","code":"// FACTORY:BEGIN format-date-time\n/**\n * An ISO date-time as local date and time, without seconds, in the dashboard's style:\n * \"Dec 23, 2026, 3:04 PM\". Uses new Date(iso).toLocaleString(\"en-US\", { dateStyle: \"medium\",\n * timeStyle: \"short\" }). `iso` is a valid date-time.\n */\nexport function formatDateTime(iso: string): string {\n  return new Date(iso).toLocaleString(\"en-US\", { dateStyle: \"medium\", timeStyle: \"short\" });\n}\n// FACTORY:END format-date-time"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code. Let me rewrite without them.

### Tool write_function

```
{"marker":"format-date-time","code":"/**\n * An ISO date-time as local date and time, without seconds, in the dashboard's style:\n * \"Dec 23, 2026, 3:04 PM\". Uses new Date(iso).toLocaleString(\"en-US\", { dateStyle: \"medium\",\n * timeStyle: \"short\" }). `iso` is a valid date-time.\n */\nexport function formatDateTime(iso: string): string {\n  return new Date(iso).toLocaleString(\"en-US\", { dateStyle: \"medium\", timeStyle: \"short\" });\n}"}
```

→

```
OK: wrote 8 lines between the format-date-time markers; all functions written
```

## Stopped: every marker written
