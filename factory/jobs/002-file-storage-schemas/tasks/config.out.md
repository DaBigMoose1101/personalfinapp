# implement config

target: packages/server/src/config.ts
markers: resolve-data-dir

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the test file to understand what I need to implement.

### Tool read_file

```
{"path":"packages/server/src/config.ts"}
```

→

```
    1  import { isAbsolute, join, resolve } from "node:path";
    2  import { DEFAULT_PORT } from "@finapp/shared";
    3  
    4  /**
    5   * Reads the FINAPP_PORT setting.
    6   * `undefined` or "" returns DEFAULT_PORT. Otherwise the value must consist only of
    7   * ASCII digits (no spaces, sign, decimal point or exponent) and be from 1024 to 65535.
    8   * Anything else throws RangeError with the message
    9   * "FINAPP_PORT must be a whole number from 1024 to 65535".
   10   */
   11  export function parsePort(value: string | undefined): number {
   12    if (value === undefined || value === "") {
   13      return DEFAULT_PORT;
   14    }
   15  
   16    if (!/^[0-9]+$/.test(value)) {
   17      throw new RangeError("FINAPP_PORT must be a whole number from 1024 to 65535");
   18    }
   19  
   20    const port = Number(value);
   21  
   22    if (port < 1024 || port > 65535) {
   23      throw new RangeError("FINAPP_PORT must be a whole number from 1024 to 65535");
   24    }
   25  
   26    return port;
   27  }
   28  
   29  // FACTORY:BEGIN resolve-data-dir
   30  /**
   31   * Reads the FINAPP_DATA_DIR setting.
   32   * `undefined` or "" returns <home>/.local/share/personalfinapp. An absolute path is returned
   33   * normalized with path.resolve. Anything else (relative paths, including "~/x" and " /x") throws
   34   * RangeError("FINAPP_DATA_DIR must be an absolute path"). The value is not trimmed and "~" is
   35   * never expanded.
   36   */
   37  export function resolveDataDir(value: string | undefined, home: string): string {
   38    throw new Error("not implemented");
   39  }
   40  // FACTORY:END resolve-data-dir
```

### Tool read_file

```
{"path":"packages/server/src/data-dir.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { resolveDataDir } from "./config.ts";
    3  
    4  const MESSAGE = "FINAPP_DATA_DIR must be an absolute path";
    5  
    6  describe("resolveDataDir", () => {
    7    it.each([undefined, ""])("uses the default for %j", (value) => {
    8      expect(resolveDataDir(value, "/home/u")).toBe("/home/u/.local/share/personalfinapp");
    9    });
   10  
   11    it.each([
   12      ["/srv/money", "/srv/money"],
   13      ["/srv/money/", "/srv/money"],
   14      ["/srv/a/../money/./x", "/srv/money/x"],
   15    ])("normalizes %s", (value, expected) => {
   16      expect(resolveDataDir(value, "/home/u")).toBe(expected);
   17    });
   18  
   19    it.each(["data", "./data", "../data", "~", "~/x", " /x", " "])("rejects %j", (value) => {
   20      let caught: unknown;
   21      try {
   22        resolveDataDir(value, "/home/u");
   23      } catch (error) {
   24        caught = error;
   25      }
   26      expect(caught).toBeInstanceOf(RangeError);
   27      expect((caught as RangeError).message).toBe(MESSAGE);
   28    });
   29  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand what I need to implement:

1. `resolveDataDir` function that:
   - Returns `<home>/.local/share/personalfinapp` for `undefined` or `""`
   - Returns the normalized absolute path (using `path.resolve`) for absolute paths
   - Throws `RangeError("FINAPP_DATA_DIR must be an absolute path")` for anything else (relative paths, including `"~/x"` and `" /x"`)
   - The value is not trimmed and `"~"` is never expanded

Let me look at the tests:
- `undefined` and `""` → default path
- Absolute paths like `/srv/money`, `/srv/money/`, `/srv/a/../money/./x` → normalized with `path.resolve`
- Relative paths like `data`, `./data`, `../data`, `~`, `~/x`, ` /x`, ` ` → throw RangeError

The key insight is that I need to check if the path is absolute using `isAbsolute`. If it's not absolute (and not empty/undefined), throw RangeError. If it is absolute, use `path.resolve` to normalize it.

For the default case, I should use `join(home, ".local/share/personalfinapp")` and then `resolve` it, or just return the joined path since `home` should already be absolute.

Wait, let me think about this more carefully. The default should be `<home>/.local/share/personalfinapp`. Using `join(home, ".local/share/personalfinapp")` would give me that. Then I could use `resolve` on it to normalize it, but since `home` is already an absolute path, `join` should work fine.

Actually, looking at the test, it expects `/home/u/.local/share/personalfinapp` for `home = "/home/u"`. So `join("/home/u", ".local/share/personalfinapp")` would give `/home/u/.local/share/personalfinapp`.

For absolute paths, I use `resolve(value)` which normalizes it.

Let me implement this:

```ts
export function resolveDataDir(value: string | undefined, home: string): string {
  if (value === undefined || value === "") {
    return join(home, ".local/share/personalfinapp");
  }
  
  if (!isAbsolute(value)) {
    throw new RangeError("FINAPP_DATA_DIR must be an absolute path");
  }
  
  return resolve(value);
}
```

This should handle all the test cases:
- `undefined` or `""` → default
- Absolute paths → normalized with `resolve`
- Relative paths → throw RangeError

Let me verify with the test cases:
- `resolveDataDir(undefined, "/home/u")` → `join("/home/u", ".local/share/personalfinapp")` → `/home/u/.local/share/personalfinapp` ✓
- `resolveDataDir("", "/home/u")` → same ✓
- `resolveDataDir("/srv/money", "/home/u")` → `resolve("/srv/money")` → `/srv/money` ✓
- `resolveDataDir("/srv/money/", "/home/u")` → `resolve("/srv/money/")` → `/srv/money` ✓
- `resolveDataDir("/srv/a/../money/./x", "/home/u")` → `resolve("/srv/a/../money/./x")` → `/srv/money/x` ✓
- `resolveDataDir("data", "/home/u")` → `isAbsolute("data")` is false → throw ✓
- `resolveDataDir("./data", "/home/u")` → `isAbsolute("./data")` is false → throw ✓
- `resolveDataDir("../data", "/home/u")` → `isAbsolute("../data")` is false → throw ✓
- `resolveDataDir("~", "/home/u")` → `isAbsolute("~")` is false → throw ✓
- `resolveDataDir("~/x", "/home/u")` → `isAbsolute("~/x")` is false → throw ✓
- `resolveDataDir(" /x", "/home/u")` → `isAbsolute(" /x")` is false → throw ✓
- `resolveDataDir(" ", "/home/u")` → `isAbsolute(" ")` is false → throw ✓

All tests should pass.

### Tool write_function

```
{"marker":"resolve-data-dir","code":"// FACTORY:BEGIN resolve-data-dir\n/**\n * Reads the FINAPP_DATA_DIR setting.\n * `undefined` or \"\" returns <home>/.local/share/personalfinapp. An absolute path is returned\n * normalized with path.resolve. Anything else (relative paths, including \"~/x\" and \" /x\") throws\n * RangeError(\"FINAPP_DATA_DIR must be an absolute path\"). The value is not trimmed and \"~\" is\n * never expanded.\n */\nexport function resolveDataDir(value: string | undefined, home: string): string {\n  if (value === undefined || value === \"\") {\n    return join(home, \".local/share/personalfinapp\");\n  }\n\n  if (!isAbsolute(value)) {\n    throw new RangeError(\"FINAPP_DATA_DIR must be an absolute path\");\n  }\n\n  return resolve(value);\n}\n// FACTORY:END resolve-data-dir"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"resolve-data-dir","code":"/**\n * Reads the FINAPP_DATA_DIR setting.\n * `undefined` or \"\" returns <home>/.local/share/personalfinapp. An absolute path is returned\n * normalized with path.resolve. Anything else (relative paths, including \"~/x\" and \" /x\") throws\n * RangeError(\"FINAPP_DATA_DIR must be an absolute path\"). The value is not trimmed and \"~\" is\n * never expanded.\n */\nexport function resolveDataDir(value: string | undefined, home: string): string {\n  if (value === undefined || value === \"\") {\n    return join(home, \".local/share/personalfinapp\");\n  }\n\n  if (!isAbsolute(value)) {\n    throw new RangeError(\"FINAPP_DATA_DIR must be an absolute path\");\n  }\n\n  return resolve(value);\n}"}
```

→

```
OK: wrote 18 lines between the resolve-data-dir markers; all functions written
```

## Stopped: every marker written
