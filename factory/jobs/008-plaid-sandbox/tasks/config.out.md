# implement config

target: packages/server/src/config.ts
markers: parse-data-set

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code style and context, then look at the tests to understand what behavior is expected.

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
   28  // FACTORY:BEGIN parse-data-set
   29  /**
   30   * Reads the FINAPP_DATA_SET setting. undefined or "" is "sample"; "sample" is "sample"; "sandbox"
   31   * is "sandbox". Anything else (no trimming, case matters) throws
   32   * RangeError("FINAPP_DATA_SET must be sample or sandbox").
   33   */
   34  export function parseDataSet(value: string | undefined): "sample" | "sandbox" {
   35    throw new Error("not implemented");
   36  }
   37  // FACTORY:END parse-data-set
   38  
   39  export { resolveDataDir } from "@finapp/shared/data-dir";
```

### Tool read_file

```
{"path":"packages/server/src/config.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { parsePort, parseDataSet } from "./config.ts";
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
   36  describe("parseDataSet", () => {
   37    it.each([[undefined, "sample"], ["", "sample"], ["sample", "sample"], ["sandbox", "sandbox"]])("%j is %s", (value, set) => {
   38      expect(parseDataSet(value)).toBe(set);
   39    });
   40  
   41    it.each(["production", "Sandbox", " sandbox", "sandbox\n", "../x", "constructor"])("refuses %j", (value) => {
   42      expect(() => parseDataSet(value)).toThrow(new RangeError("FINAPP_DATA_SET must be sample or sandbox"));
   43    });
   44  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements clearly:

1. `parseDataSet` takes a `string | undefined` value
2. If `undefined` or `""`, return `"sample"`
3. If `"sample"`, return `"sample"`
4. If `"sandbox"`, return `"sandbox"`
5. Anything else throws `RangeError("FINAPP_DATA_SET must be sample or sandbox")`
6. No trimming, case matters

The tests confirm:
- `undefined` → `"sample"`
- `""` → `"sample"`
- `"sample"` → `"sample"`
- `"sandbox"` → `"sandbox"`
- `"production"`, `"Sandbox"`, `" sandbox"`, `"sandbox\n"`, `"../x"`, `"constructor"` all throw

Let me write the implementation.

### Tool write_function

```
{"marker":"parse-data-set","code":"// FACTORY:BEGIN parse-data-set\n/**\n * Reads the FINAPP_DATA_SET setting. undefined or \"\" is \"sample\"; \"sample\" is \"sample\"; \"sandbox\"\n * is \"sandbox\". Anything else (no trimming, case matters) throws\n * RangeError(\"FINAPP_DATA_SET must be sample or sandbox\").\n */\nexport function parseDataSet(value: string | undefined): \"sample\" | \"sandbox\" {\n  if (value === undefined || value === \"\") {\n    return \"sample\";\n  }\n\n  if (value === \"sample\") {\n    return \"sample\";\n  }\n\n  if (value === \"sandbox\") {\n    return \"sandbox\";\n  }\n\n  throw new RangeError(\"FINAPP_DATA_SET must be sample or sandbox\");\n}\n// FACTORY:END parse-data-set"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code - just the doc comment, signature, and body.

### Tool write_function

```
{"marker":"parse-data-set","code":"/**\n * Reads the FINAPP_DATA_SET setting. undefined or \"\" is \"sample\"; \"sample\" is \"sample\"; \"sandbox\"\n * is \"sandbox\". Anything else (no trimming, case matters) throws\n * RangeError(\"FINAPP_DATA_SET must be sample or sandbox\").\n */\nexport function parseDataSet(value: string | undefined): \"sample\" | \"sandbox\" {\n  if (value === undefined || value === \"\") {\n    return \"sample\";\n  }\n\n  if (value === \"sample\") {\n    return \"sample\";\n  }\n\n  if (value === \"sandbox\") {\n    return \"sandbox\";\n  }\n\n  throw new RangeError(\"FINAPP_DATA_SET must be sample or sandbox\");\n}"}
```

→

```
OK: wrote 20 lines between the parse-data-set markers; all functions written
```

## Stopped: every marker written
