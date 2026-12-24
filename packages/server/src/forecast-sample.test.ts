// AC5 and AC7: what is found in the sample data.
import { cashForecast, detectRecurring } from "@finapp/shared/forecast";
import { describe, expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

const sample = () => generateSampleData("2026-12-22");

describe("the sample data", () => {
  it("has the expected recurring items", () => {
    const found = detectRecurring(sample(), "2026-12-22");
    const by = (direction: string, name: string) => found.find((r) => r.direction === direction && r.name === name);
    expect(by("in", "Quillstone Design")).toMatchObject({ every: "two-weeks", amountCents: 235000, nextDate: "2027-01-01" });
    expect(by("out", "Birchwood Apartments")).toMatchObject({ every: "month", amountCents: 165000, nextDate: "2027-01-01" });
    expect(by("out", "Valley Power Co")).toMatchObject({ every: "month", varies: true });
    for (const name of ["Clearwater Utility", "Fibernook Internet", "Skylark Mobile", "Harbor Mutual Insurance", "Streamhaven", "Tunevale", "Ironworks Gym"]) {
      expect(by("out", name), name).toMatchObject({ every: "month" });
    }
    expect(by("out", "AUTO LOAN PAYMENT")).toMatchObject({ every: "month", amountCents: 32500 });
    expect(by("out", "STUDENT LOAN PAYMENT")).toMatchObject({ every: "month", amountCents: 11000 });
    const names = found.map((r) => r.name);
    for (const name of ["Corner Market", "Greenleaf Grocers", "Copper Kettle Diner", "Pinecrest Fuel", "Brightfield Outfitters", "Tax Office", "ONLINE CARD PAYMENT", "ONLINE TRANSFER TO SAVINGS"]) {
      expect(names).not.toContain(name);
    }
  });

  it("forecasts from the sample's balances", () => {
    const data = sample();
    const { forecast } = cashForecast(data);
    expect(forecast!.points.map((p) => p.date)).toEqual(["2027-01-21", "2027-02-20", "2027-03-22"]);
    const cash = data.accounts.filter((a) => a.type === "checking" || a.type === "savings").reduce((sum, a) => sum + a.balanceCents, 0);
    expect(forecast!.startCents).toBe(cash);
    for (const p of forecast!.points) expect(cash + p.inCents - p.billsCents - p.otherCents).toBe(p.balanceCents);
  });
});
