# implement guard

target: packages/server/src/guard.ts
markers: is-allowed-token

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to see the current state and imports, then read the test file to understand what I need to pass.

### Tool read_file

```
{"path":"packages/server/src/guard.ts"}
```

→

```
    1  import { createHash, timingSafeEqual } from "node:crypto";
    2  
    3  /**
    4   * Checks a request's Host header. True only if it is exactly "127.0.0.1:<port>" or
    5   * "localhost:<port>", ignoring letter case. False for a missing header, no port, the
    6   * wrong port, surrounding spaces, or lookalikes such as "localhost:4827.evil.com".
    7   */
    8  export function isAllowedHost(host: string | undefined, port: number): boolean {
    9    if (typeof host !== "string") return false;
   10  
   11    const lower = host.toLowerCase();
   12    const expected1 = "127.0.0.1:" + port;
   13    const expected2 = "localhost:" + port;
   14  
   15    return lower === expected1 || lower === expected2;
   16  }
   17  
   18  /**
   19   * Checks a request's Origin header. `undefined` is true, since ordinary navigation
   20   * sends no Origin. Otherwise true only if it is exactly "http://127.0.0.1:<port>" or
   21   * "http://localhost:<port>" (case-sensitive). "null", "" and https: origins are false.
   22   */
   23  export function isAllowedOrigin(origin: string | undefined, port: number): boolean {
   24    if (origin === undefined) return true;
   25  
   26    const expected1 = "http://127.0.0.1:" + port;
   27    const expected2 = "http://localhost:" + port;
   28  
   29    return origin === expected1 || origin === expected2;
   30  }
   31  
   32  // FACTORY:BEGIN is-allowed-token
   33  /**
   34   * Checks a request's Authorization header. True only if it is exactly "Bearer <token>"
   35   * (case-sensitive, one space, nothing before or after). Compares the SHA-256 digests of the
   36   * header and of "Bearer <token>" with timingSafeEqual, so timing reveals nothing about the token.
   37   * False for a missing header, and always false if `token` is empty. Never throws.
   38   */
   39  export function isAllowedToken(authorization: string | undefined, token: string): boolean {
   40    throw new Error("not implemented");
   41  }
   42  // FACTORY:END is-allowed-token
```

### Tool read_file

```
{"path":"packages/server/src/guard-token.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { isAllowedToken } from "./guard.ts";
    3  
    4  const TOKEN = "a1".repeat(32);
    5  
    6  describe("isAllowedToken", () => {
    7    it("allows exactly Bearer and the token", () => {
    8      expect(isAllowedToken(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    9    });
   10  
   11    it.each([
   12      undefined, "", "Bearer", "Bearer ", TOKEN, `bearer ${TOKEN}`, `BEARER ${TOKEN}`, `Basic ${TOKEN}`,
   13      `Bearer  ${TOKEN}`, ` Bearer ${TOKEN}`, `Bearer ${TOKEN} `, `Bearer ${TOKEN}\n`, `Bearer ${TOKEN}x`,
   14      `Bearer ${TOKEN.slice(0, -1)}`, `Bearer ${TOKEN.toUpperCase()}`, `Bearer ${"b".repeat(64)}`,
   15      `Bearer ${TOKEN}, Bearer ${TOKEN}`, `Token ${TOKEN}`, "Bearer é".repeat(100),
   16    ])("refuses %j", (header) => {
   17      expect(isAllowedToken(header, TOKEN)).toBe(false);
   18    });
   19  
   20    it("allows nothing when the token is empty", () => {
   21      for (const header of [undefined, "", "Bearer", "Bearer "]) expect(isAllowedToken(header, "")).toBe(false);
   22    });
   23  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements:

1. The function `isAllowedToken` checks if the Authorization header is exactly "Bearer <token>"
2. It must use SHA-256 digests and `timingSafeEqual` for comparison (timing-safe)
3. Never throws
4. Returns false for missing header, empty token, or any mismatch
5. Case-sensitive comparison

Let me implement this:

1. If `token` is empty, return false
2. If `authorization` is undefined, return false
3. Build the expected string: "Bearer " + token
4. Compute SHA-256 digest of both strings
5. Compare digests using timingSafeEqual

Let me write the implementation:

```ts
export function isAllowedToken(authorization: string | undefined, token: string): boolean {
  try {
    if (token.length === 0 || typeof authorization !== "string") return false;
    
    const expected = "Bearer " + token;
    
    const hash1 = createHash("sha256").update(authorization).digest();
    const hash2 = createHash("sha256").update(expected).digest();
    
    return timingSafeEqual(hash1, hash2);
  } catch {
    return false;
  }
}
```

Wait, the constraint says "Never throws" and "always false if token is empty". Let me also handle the case where authorization is undefined.

The test cases show:
- `undefined` → false
- `""` → false
- `"Bearer"` → false (no token)
- `"Bearer "` → false (no token after space)
- `TOKEN` → false (no "Bearer " prefix)
- Various other mismatches → false

My implementation looks correct. The `typeof authorization !== "string"` check handles `undefined` and `null` cases. The `token.length === 0` check handles empty token. The SHA-256 comparison handles everything else.

Let me write this function.

### Tool write_function

```
{"marker":"is-allowed-token","code":"// FACTORY:BEGIN is-allowed-token\n/**\n * Checks a request's Authorization header. True only if it is exactly \"Bearer <token>\"\n * (case-sensitive, one space, nothing before or after). Compares the SHA-256 digests of the\n * header and of \"Bearer <token>\" with timingSafeEqual, so timing reveals nothing about the token.\n * False for a missing header, and always false if `token` is empty. Never throws.\n */\nexport function isAllowedToken(authorization: string | undefined, token: string): boolean {\n  try {\n    if (token.length === 0 || typeof authorization !== \"string\") return false;\n\n    const expected = \"Bearer \" + token;\n\n    const hash1 = createHash(\"sha256\").update(authorization).digest();\n    const hash2 = createHash(\"sha256\").update(expected).digest();\n\n    return timingSafeEqual(hash1, hash2);\n  } catch {\n    return false;\n  }\n}\n// FACTORY:END is-allowed-token"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"is-allowed-token","code":"/**\n * Checks a request's Authorization header. True only if it is exactly \"Bearer <token>\"\n * (case-sensitive, one space, nothing before or after). Compares the SHA-256 digests of the\n * header and of \"Bearer <token>\" with timingSafeEqual, so timing reveals nothing about the token.\n * False for a missing header, and always false if `token` is empty. Never throws.\n */\nexport function isAllowedToken(authorization: string | undefined, token: string): boolean {\n  try {\n    if (token.length === 0 || typeof authorization !== \"string\") return false;\n\n    const expected = \"Bearer \" + token;\n\n    const hash1 = createHash(\"sha256\").update(authorization).digest();\n    const hash2 = createHash(\"sha256\").update(expected).digest();\n\n    return timingSafeEqual(hash1, hash2);\n  } catch {\n    return false;\n  }\n}"}
```

→

```
OK: wrote 20 lines between the is-allowed-token markers; all functions written
```

## Stopped: every marker written
