import { describe, expect, it } from "vitest";
import { flowOf } from "./cash-flow.ts";

const zero = { inCents: 0, outCents: 0 };

describe("flowOf", () => {
  it.each(["transfer", "card_payment", "loan_payment"] as const)("ignores a %s", (category) => {
    expect(flowOf("checking", -500, category)).toEqual(zero);
    expect(flowOf("credit", 500, category)).toEqual(zero);
  });

  it("gives zeros, never -0, for a zero amount", () => {
    for (const amount of [0, -0]) {
      for (const type of ["checking", "credit", undefined] as const) {
        const flow = flowOf(type, amount, null);
        expect(Object.is(flow.inCents, 0)).toBe(true);
        expect(Object.is(flow.outCents, 0)).toBe(true);
      }
    }
  });

  it.each(["checking", "savings", "credit", "loan", undefined] as const)("adds a negative amount on %s to out", (type) => {
    expect(flowOf(type, -250, "dining")).toEqual({ inCents: 0, outCents: 250 });
  });

  it.each(["credit", "loan"] as const)("makes a positive amount on %s a negative out", (type) => {
    const flow = flowOf(type, 300, null);
    expect(flow).toEqual({ inCents: 0, outCents: -300 });
    expect(Object.is(flow.inCents, 0)).toBe(true);
  });

  it.each(["checking", "savings", undefined] as const)("makes other positive amounts on %s money in", (type) => {
    const flow = flowOf(type, 300, "income");
    expect(flow).toEqual({ inCents: 300, outCents: 0 });
    expect(Object.is(flow.outCents, 0)).toBe(true);
  });
});
