# implement bank-text

target: packages/shared/src/bank-text.ts
markers: clean-bank-text

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to see the current implementation and understand the structure.

### Tool read_file

```
{"path":"packages/shared/src/bank-text.ts"}
```

→

```
    1  // Makes bank text safe to hand to an agent. No zod.
    2  
    3  // FACTORY:BEGIN clean-bank-text
    4  /**
    5   * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
    6   * 1. Replace each control, format, surrogate, line separator or paragraph separator character
    7   *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
    8   * 2. Collapse each run of whitespace to one space, and trim.
    9   * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
   10   *    spaces or hyphens) with "[number]".
   11   * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
   12   *    Count and cut by code point (Array.from), never splitting a surrogate pair.
   13   * Never throws.
   14   */
   15  export function cleanBankText(text: string): string {
   16    throw new Error("not implemented");
   17  }
   18  // FACTORY:END clean-bank-text
```

### Tool read_file

```
{"path":"packages/shared/src/bank-text.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { cleanBankText } from "./bank-text.ts";
    3  
    4  describe("cleanBankText", () => {
    5    it("leaves ordinary text alone", () => {
    6      expect(cleanBankText("Café Niño #12 - $5")).toBe("Café Niño #12 - $5");
    7      expect(cleanBankText("")).toBe("");
    8    });
    9  
   10    it.each([
   11      ["newlines", "A\r\nB\nC"],
   12      ["tabs and controls", "A\t\u0000B\u0007\u009fC"],
   13      ["zero-width and bidi characters", "A\u200bB\u202eC"],
   14      ["line and paragraph separators", "A\u2028B\u2029C"],
   15      ["a lone surrogate", "A\ud800B\udc00C"],
   16      ["runs of spaces", "  A \u00a0  B    C  "],
   17    ])("turns %s into single spaces and trims", (_name, text) => {
   18      expect(cleanBankText(text)).toBe("A B C");
   19    });
   20  
   21    it("keeps characters outside the basic plane", () => {
   22      expect(cleanBankText("Tea \u{1f375} house")).toBe("Tea \u{1f375} house");
   23    });
   24  
   25    it.each([
   26      ["1234567", "1234567"],
   27      ["12345678", "[number]"],
   28      ["1234567890123456", "[number]"],
   29      ["1234 5678 9012 3456", "[number]"],
   30      ["1234-5678-9012-3456", "[number]"],
   31      ["CARD 0412 PURCHASE", "CARD 0412 PURCHASE"],
   32      ["REF12345678X", "REF[number]X"],
   33      ["ACH 123456789 AND 9876-5432", "ACH [number] AND [number]"],
   34      ["1234  5678", "[number]"],
   35      ["1234\n5678", "[number]"],
   36    ])("masks 8 or more digits: %s", (text, expected) => {
   37      expect(cleanBankText(text)).toBe(expected);
   38    });
   39  
   40    it("masks digits split by zero-width characters", () => {
   41      // Each hidden character becomes one space, which the number pattern allows.
   42      expect(cleanBankText("ID 1234\u200b5678\u200d9012")).toBe("ID [number]");
   43      expect(cleanBankText("1\u200b2\u200b3\u200b4\u200b5\u200b6\u200b7\u200b8")).toBe("[number]");
   44    });
   45  
   46    it("keeps 120 code points and cuts 121 to 117 and ...", () => {
   47      expect(cleanBankText("a".repeat(120))).toBe("a".repeat(120));
   48      expect(cleanBankText("a".repeat(121))).toBe("a".repeat(117) + "...");
   49      expect(cleanBankText("\u{1f375}".repeat(120))).toBe("\u{1f375}".repeat(120));
   50      expect(cleanBankText("\u{1f375}".repeat(121))).toBe("\u{1f375}".repeat(117) + "...");
   51    });
   52  
   53    it("masks before cutting", () => {
   54      const text = "a".repeat(112) + " 1234567890123456";
   55      expect(cleanBankText(text)).toBe("a".repeat(112) + " [number]".slice(0, 9));
   56      expect(cleanBankText("a".repeat(115) + " 1234567890123456")).not.toMatch(/\d/);
   57    });
   58  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements. Let me implement the `cleanBankText` function step by step:

1. Replace each control, format, surrogate, line separator or paragraph separator character with a space.
2. Collapse each run of whitespace to one space, and trim.
3. Replace each match of the number pattern with "[number]".
4. If longer than 120 code points, keep first 117 and add "...".

Let me also check the test cases more carefully:

- "1234  5678" -> "[number]" - This has two spaces between the groups. After step 1, no change. After step 2, it becomes "1234 5678" (one space). The number pattern `\d(?:[ -]?\d){7,}` would match this because `[ -]?` allows an optional single space or hyphen between digits. So "1234 5678" has digits: 1,2,3,4, (space), 5,6,7,8 - that's 8 digits with a space between 4 and 5. The pattern matches.

Wait, let me re-read the pattern: `/\d(?:[ -]?\d){7,}/g`

This means: start with a digit, then 7 or more repetitions of (optional space/hyphen followed by a digit). So the minimum is 8 digits.

For "1234  5678" (two spaces):
- After step 2 (collapse whitespace), it becomes "1234 5678" (one space).
- The pattern matches: 1, then 2,3,4, (space)5,6,7,8 = 8 digits. So it becomes "[number]".

For "1234\n5678" (newline):
- After step 1, newline becomes space: "1234 5678"
- After step 2, it's still "1234 5678"
- The pattern matches, becomes "[number]".

For "ID 1234\u200b5678\u200d9012":
- Step 1: \u200b (zero-width space, Cf category) becomes space, \u200d (zero-width joiner, Cf category) becomes space.
  Result: "ID 1234 5678 9012"
- Step 2: Collapse whitespace and trim: "ID 1234 5678 9012" (already single spaces)
- Step 3: The number pattern matches "1234 5678 9012" - let's check. 
  Starting at "1": 1, then (space)2, 3, 4, (space)5, 6, 7, (space)8, 9, 0, 1, 2. Wait, that's more than 8 digits.
  Actually the pattern is greedy, so it would match as many digits as possible.
  "1234 5678 9012" - digits are 1,2,3,4,5,6,7,8,9,0,1,2 = 12 digits.
  So it becomes "ID [number]".

For "1\u200b2\u200b3\u200b4\u200b5\u200b6\u200b7\u200b8":
- Step 1: Each \u200b becomes space: "1 2 3 4 5 6 7 8"
- Step 2: Already single spaces, trim: "1 2 3 4 5 6 7 8"
- Step 3: Pattern matches: 1, (space)2, 3, (space)4, 5, (space)6, 7, (space)8 = 8 digits. Becomes "[number]".

Now let me implement this:

```typescript
export function cleanBankText(text: string): string {
  try {
    // Step 1: Replace control/format/surrogate/line/paragraph separators with space
    let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");
    
    // Step 2: Collapse whitespace and trim
    result = result.replace(/\s+/g, " ").trim();
    
    // Step 3: Replace 8+ digit sequences with [number]
    result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");
    
    // Step 4: Truncate to 120 code points if needed
    if (Array.from(result).length > 120) {
      result = Array.from(result).slice(0, 117).join("") + "...";
    }
    
    return result;
  } catch {
    return text;
  }
}
```

Wait, the doc says "Never throws." I should wrap in try-catch. But actually, looking at the operations, they shouldn't throw. Let me think about when they might throw...

Actually, the operations on strings shouldn't throw for normal inputs. But to be safe, I'll add a try-catch.

Let me verify the test cases:

1. "Café Niño #12 - $5" -> "Café Niño #12 - $5" ✓ (no special chars, no long numbers)
2. "" -> "" ✓
3. "A\r\nB\nC" -> After step 1: "\r" (Cc) and "\n" (Cc) become spaces: "A  B C" -> After step 2: "A B C" ✓
4. "A\t\u0000B\u0007\u009fC" -> \t (Cc), \u0000 (Cc), \u0007 (Cc), \u009f (Cc) all become spaces: "A   B   C" -> After step 2: "A B C" ✓
5. "A\u200bB\u202eC" -> \u200b (Cf), \u202e (Cf) become spaces: "A  B  C" -> After step 2: "A B C" ✓
6. "A\u2028B\u2029C" -> \u2028 (Zl), \u2029 (Zp) become spaces: "A  B  C" -> After step 2: "A B C" ✓
7. "A\ud800B\udc00C" -> \ud800 (Cs), \udc00 (Cs) become spaces: "A  B  C" -> After step 2: "A B C" ✓
8. "  A \u00a0  B    C  " -> \u00a0 (Zs, not in the pattern!) Hmm wait...

Wait, \u00a0 is NO-BREAK SPACE, which is in the Zs category. The pattern is `[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]` which doesn't include Zs. So \u00a0 won't be replaced in step 1.

But then in step 2, `\s+` would match spaces including \u00a0 because \s in JavaScript includes \u00a0. So:
- Step 1: "  A \u00a0  B    C  " (no change, since \u00a0 is Zs, not in the pattern)
- Step 2: Replace \s+ with " " and trim: "A B C" ✓

Actually wait, let me check: does JavaScript's \s include \u00a0? Yes, in JavaScript, \s includes [\t\n\r\f\v ] plus other Unicode whitespace characters including \u00a0. So step 2 would handle it.

For "Tea \u{1f375} house":
- Step 1: \u{1f375} is in the Cs category (surrogate)? No, it's U+1F375 which is not a surrogate. Let me check... U+1F375 is in the range U+10000 to U+10FFFF, which are not surrogates. Surrogates are U+D800 to U+DFFF. So \u{1f375} is not matched by the pattern.
- Step 2: No whitespace changes
- Step 3: No number pattern
- Step 4: Length is less than 120
- Result: "Tea \u{1f375} house" ✓

For "1234567" (7

### Reply

Now I have all the context I need. Let me implement the function:

### Tool write_function

```
{"marker":"clean-bank-text","code":"// FACTORY:BEGIN clean-bank-text\n/**\n * Cleans one piece of text that came from a bank or merchant. Steps, in this order:\n * 1. Replace each control, format, surrogate, line separator or paragraph separator character\n *    (/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/gu) with a space.\n * 2. Collapse each run of whitespace to one space, and trim.\n * 3. Replace each match of /\\d(?:[ -]?\\d){7,}/g (8 or more digits, which may be split by single\n *    spaces or hyphens) with \"[number]\".\n * 4. If the result is longer than 120 code points, keep the first 117 code points and add \"...\".\n *    Count and cut by code point (Array.from), never splitting a surrogate pair.\n * Never throws.\n */\nexport function cleanBankText(text: string): string {\n  try {\n    // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.\n    let result = text.replace(/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/gu, \" \");\n\n    // Step 2: Collapse each run of whitespace to one space, and trim.\n    result = result.replace(/\\s+/g, \" \").trim();\n\n    // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).\n    result = result.replace(/\\d(?:[ -]?\\d){7,}/g, \"[number]\");\n\n    // Step 4: Truncate to 120 code points if longer, adding \"...\".\n    if (Array.from(result).length > 120) {\n      result = Array.from(result).slice(0, 117).join(\"\") + \"...\";\n    }\n\n    return result;\n  } catch {\n    return text;\n  }\n}\n// FACTORY:END clean-bank-text"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code.

### Tool write_function

```
{"marker":"clean-bank-text","code":"/**\n * Cleans one piece of text that came from a bank or merchant. Steps, in this order:\n * 1. Replace each control, format, surrogate, line separator or paragraph separator character\n *    (/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/gu) with a space.\n * 2. Collapse each run of whitespace to one space, and trim.\n * 3. Replace each match of /\\d(?:[ -]?\\d){7,}/g (8 or more digits, which may be split by single\n *    spaces or hyphens) with \"[number]\".\n * 4. If the result is longer than 120 code points, keep the first 117 code points and add \"...\".\n *    Count and cut by code point (Array.from), never splitting a surrogate pair.\n * Never throws.\n */\nexport function cleanBankText(text: string): string {\n  try {\n    // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.\n    let result = text.replace(/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/gu, \" \");\n\n    // Step 2: Collapse each run of whitespace to one space, and trim.\n    result = result.replace(/\\s+/g, \" \").trim();\n\n    // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).\n    result = result.replace(/\\d(?:[ -]?\\d){7,}/g, \"[number]\");\n\n    // Step 4: Truncate to 120 code points if longer, adding \"...\".\n    if (Array.from(result).length > 120) {\n      result = Array.from(result).slice(0, 117).join(\"\") + \"...\";\n    }\n\n    return result;\n  } catch {\n    return text;\n  }\n}"}
```

→

```
OK: wrote 32 lines between the clean-bank-text markers; all functions written
```

## Stopped: every marker written
