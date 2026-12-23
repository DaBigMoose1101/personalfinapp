import { describe, expect, it } from "vitest";
import { chatEmptyInput, chatSendInput } from "./agent-inputs.ts";
import { MAX_CHAT_TEXT } from "./chat.ts";

describe("chat inputs", () => {
  it("trims text and keeps it between 1 and MAX_CHAT_TEXT characters", () => {
    expect(MAX_CHAT_TEXT).toBe(4000);
    expect(chatSendInput.parse({ text: "  hi \n" })).toEqual({ text: "hi" });
    expect(chatSendInput.safeParse({ text: "a".repeat(4000) }).success).toBe(true);
    expect(chatSendInput.safeParse({ text: ` ${"a".repeat(4000)} ` }).success).toBe(true);
    for (const bad of [{ text: "" }, { text: "   " }, { text: "a".repeat(4001) }, { text: 1 }, {}, { text: "a", extra: 1 }]) {
      expect(chatSendInput.safeParse(bad).success).toBe(false);
    }
  });

  it("accepts only an empty object for stop and new", () => {
    expect(chatEmptyInput.safeParse({}).success).toBe(true);
    for (const bad of [{ a: 1 }, [], null, "x"]) expect(chatEmptyInput.safeParse(bad).success).toBe(false);
  });
});
