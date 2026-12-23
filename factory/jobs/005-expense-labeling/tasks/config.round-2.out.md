# implement config.round-2

target: packages/server/src/config.ts
markers: parse-lookup-url

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports and structure.

### Tool read_file

```
{"path":"packages/server/src/config.ts"}
```

→

```
    1  import { DEFAULT_PORT } from "@finapp/shared";
    2  
    3  /**
    4   * Reads the FINAPP_PORT setting.
    5   * `undefined` or "" returns DEFAULT_PORT. Otherwise the value must consist only of
    6   * ASCII digits (no spaces, sign, decimal point or exponent) and be from 1024 to 65535.
    7   * Anything else throws RangeError with the message
    8   * "FINAPP_PORT must be a whole number from 1024 to 65535".
    9   */
   10  export function parsePort(value: string | undefined): number {
   11    if (value === undefined || value === "") {
   12      return DEFAULT_PORT;
   13    }
   14  
   15    if (!/^[0-9]+$/.test(value)) {
   16      throw new RangeError("FINAPP_PORT must be a whole number from 1024 to 65535");
   17    }
   18  
   19    const port = Number(value);
   20  
   21    if (port < 1024 || port > 65535) {
   22      throw new RangeError("FINAPP_PORT must be a whole number from 1024 to 65535");
   23    }
   24  
   25    return port;
   26  }
   27  
   28  export { resolveDataDir } from "@finapp/shared/data-dir";
   29  
   30  // FACTORY:BEGIN parse-lookup-url
   31  /**
   32   * Reads the FINAPP_LOOKUP_URL setting: the address of the search service used to look up
   33   * merchants. `undefined` or "" returns undefined (lookup is off). Otherwise the value must parse
   34   * with `new URL`, have no user name and no password, and use https:, or http: only when the
   35   * hostname is "127.0.0.1", "localhost" or "[::1]". Anything else throws RangeError with the
   36   * message "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a
   37   * user name or password". The message never contains the value.
   38   */
   39  export function parseLookupUrl(value: string | undefined): URL | undefined {
   40    throw new Error("not implemented");
   41  }
   42  // FACTORY:END parse-lookup-url
```

### Tool read_file

```
{"path":"packages/server/src/config.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { parseLookupUrl, parsePort } from "./config.ts";
    3  
    4  const MESSAGE = "FINAPP_PORT must be a whole number from 1024 to 65535";
    5  
    6  describe("parsePort", () => {
    7    it("uses the default when unset or empty", () => {
    8      expect(parsePort(undefined)).toBe(4827);
    9      expect(parsePort("")).toBe(4827);
   10    });
   11  
   12    it.each([
   13      ["1024", 1024],
   14      ["4827", 4827],
   15      ["5000", 5000],
   16      ["65535", 65535],
   17    ])("accepts %s", (value, port) => {
   18      expect(parsePort(value)).toBe(port);
   19    });
   20  
   21    it.each([
   22      "80", "0", "1023", "65536", "99999999999999999999", "4827x", "x4827", " 4827", "4827 ",
   23      "4827\n", " ", "-1", "+4827", "1e4", "0x1000", "4827.0", "4,827", "４８２７", "٤٨٢٧", "NaN", "Infinity",
   24    ])("rejects %j", (value) => {
   25      let caught: unknown;
   26      try {
   27        parsePort(value);
   28      } catch (error) {
   29        caught = error;
   30      }
   31      expect(caught).toBeInstanceOf(RangeError);
   32      expect((caught as RangeError).message).toBe(MESSAGE);
   33    });
   34  });
   35  
   36  describe("parseLookupUrl", () => {
   37    it("is off when unset or empty", () => {
   38      expect(parseLookupUrl(undefined)).toBeUndefined();
   39      expect(parseLookupUrl("")).toBeUndefined();
   40    });
   41  
   42    it.each([
   43      "https://search.example/search", "http://127.0.0.1:8888/search", "http://localhost:8888/", "http://[::1]:8888/",
   44    ])("accepts %s", (value) => {
   45      expect(parseLookupUrl(value)?.href).toBe(value);
   46    });
   47  
   48    it.each([
   49      "http://search.example/", "http://127.0.0.1.evil.example/", "http://localhost.evil.example/", "ftp://localhost/",
   50      "file:///etc/passwd", "https://user:SECRETMARKER@search.example/", "https://user@search.example/", "search.example",
   51      " ",
   52    ])("refuses %j without repeating it", (value) => {
   53      expect(() => parseLookupUrl(value)).toThrow(new RangeError(
   54        "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password",
   55      ));
   56    });
   57  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements and the tests. Let me implement the `parseLookupUrl` function:

1. If `value` is `undefined` or `""`, return `undefined`.
2. Try to parse with `new URL(value)`. If it throws (TypeError), catch and throw a `RangeError` with the specified message.
3. Check that `url.username` and `url.password` are empty strings (absent).
4. Check the protocol: must be `https:`, or `http:` only when the hostname is `"127.0.0.1"`, `"localhost"`, or `"[::1]"`.
5. If any check fails, throw `RangeError` with the specified message.
6. The message must never contain the value.

Let me write the implementation:

```ts
export function parseLookupUrl(value: string | undefined): URL | undefined {
  if (value === undefined || value === "") {
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password"
    );
  }

  if (url.username !== "" || url.password !== "") {
    throw new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password"
    );
  }

  const localhostHostnames = ["127.0.0.1", "localhost", "[::1]"];
  const isLocalhost = localhostHostnames.includes(url.hostname);

  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalhost)) {
    throw new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password"
    );
  }

  return url;
}
```

Let me verify against the tests:
- `undefined` and `""` → `undefined` ✓
- `"https://search.example/search"` → accepted (https) ✓
- `"http://127.0.0.1:8888/search"` → accepted (http + localhost) ✓
- `"http://localhost:8888/"` → accepted (http + localhost) ✓
- `"http://[::1]:8888/"` → accepted (http + localhost, hostname is `[::1]`) ✓
- `"http://search.example/"` → refused (http but not localhost) ✓
- `"http://127.0.0.1.evil.example/"` → refused (http but not localhost) ✓
- `"http://localhost.evil.example/"` → refused (http but not localhost) ✓
- `"ftp://localhost/"` → refused (not http or https) ✓
- `"file:///etc/passwd"` → refused (not http or https) ✓
- `"https://user:SECRETMARKER@search.example/"` → refused (has password) ✓
- `"https://user@search.example/"` → refused (has username) ✓
- `"search.example"` → refused (can't parse as URL) ✓
- `" "` → refused (can't parse as URL) ✓

This looks correct. Let me write it.

### Tool write_function

```
{"marker":"parse-lookup-url","code":"// FACTORY:BEGIN parse-lookup-url\n/**\n * Reads the FINAPP_LOOKUP_URL setting: the address of the search service used to look up\n * merchants. `undefined` or \"\" returns undefined (lookup is off). Otherwise the value must parse\n * with `new URL`, have no user name and no password, and use https:, or http: only when the\n * hostname is \"127.0.0.1\", \"localhost\" or \"[::1]\". Anything else throws RangeError with the\n * message \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a\n * user name or password\". The message never contains the value.\n */\nexport function parseLookupUrl(value: string | undefined): URL | undefined {\n  if (value === undefined || value === \"\") {\n    return undefined;\n  }\n\n  let url: URL;\n  try {\n    url = new URL(value);\n  } catch {\n    throw new RangeError(\n      \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\"\n    );\n  }\n\n  if (url.username !== \"\" || url.password !== \"\") {\n    throw new RangeError(\n      \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\"\n    );\n  }\n\n  const localhostHostnames = [\"127.0.0.1\", \"localhost\", \"[::1]\"];\n  const isLocalhost = localhostHostnames.includes(url.hostname);\n\n  if (url.protocol !== \"https:\" && !(url.protocol === \"http:\" && isLocalhost)) {\n    throw new RangeError(\n      \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\"\n    );\n  }\n\n  return url;\n}\n// FACTORY:END parse-lookup-url"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code I'm writing. The write_function call should only contain the function itself, without the marker comments.

### Tool write_function

```
{"marker":"parse-lookup-url","code":"/**\n * Reads the FINAPP_LOOKUP_URL setting: the address of the search service used to look up\n * merchants. `undefined` or \"\" returns undefined (lookup is off). Otherwise the value must parse\n * with `new URL`, have no user name and no password, and use https:, or http: only when the\n * hostname is \"127.0.0.1\", \"localhost\" or \"[::1]\". Anything else throws RangeError with the\n * message \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a\n * user name or password\". The message never contains the value.\n */\nexport function parseLookupUrl(value: string | undefined): URL | undefined {\n  if (value === undefined || value === \"\") {\n    return undefined;\n  }\n\n  let url: URL;\n  try {\n    url = new URL(value);\n  } catch {\n    throw new RangeError(\n      \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\"\n    );\n  }\n\n  if (url.username !== \"\" || url.password !== \"\") {\n    throw new RangeError(\n      \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\"\n    );\n  }\n\n  const localhostHostnames = [\"127.0.0.1\", \"localhost\", \"[::1]\"];\n  const isLocalhost = localhostHostnames.includes(url.hostname);\n\n  if (url.protocol !== \"https:\" && !(url.protocol === \"http:\" && isLocalhost)) {\n    throw new RangeError(\n      \"FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\"\n    );\n  }\n\n  return url;\n}"}
```

→

```
OK: wrote 39 lines between the parse-lookup-url markers; all functions written
```

## Stopped: every marker written
