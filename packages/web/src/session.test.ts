// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { takeToken } from "./session.ts";

const TOKEN = "0123456789abcdef".repeat(4);
const OTHER = "f".repeat(64);

const take = () => takeToken(window.location, window.history, window.sessionStorage);
const go = (url: string) => window.history.replaceState(null, "", url);

beforeEach(() => {
  window.sessionStorage.clear();
  go("/");
});

describe("takeToken", () => {
  it("stores the token from the hash and removes it from the address", () => {
    go(`/some/path?q=1#token=${TOKEN}`);
    const length = window.history.length;
    expect(take()).toBe(TOKEN);
    expect(window.sessionStorage.getItem("finapp-token")).toBe(TOKEN);
    expect(window.location.hash).toBe("");
    expect(window.location.pathname + window.location.search).toBe("/some/path?q=1");
    expect(window.history.length).toBe(length);
  });

  it("prefers a new token over the stored one", () => {
    window.sessionStorage.setItem("finapp-token", OTHER);
    go(`/#token=${TOKEN}`);
    expect(take()).toBe(TOKEN);
    expect(window.sessionStorage.getItem("finapp-token")).toBe(TOKEN);
  });

  it.each([
    "#token=", "#token=abc", `#token=${TOKEN}0`, `#token=${TOKEN.slice(1)}`, `#token=${TOKEN.toUpperCase()}`,
    `#token=${"g".repeat(64)}`, `#token=${TOKEN}&x=1`, `#x=1&token=${TOKEN}`, `#/token=${TOKEN}`, `#Token=${TOKEN}`,
  ])("ignores the malformed hash %s", (hash) => {
    go(`/${hash}`);
    expect(take()).toBeNull();
    expect(window.sessionStorage.getItem("finapp-token")).toBeNull();
    expect(window.location.hash).toBe(hash);
    window.sessionStorage.setItem("finapp-token", OTHER);
    expect(take()).toBe(OTHER);
  });

  it("returns the stored token when there is no hash, or null", () => {
    expect(take()).toBeNull();
    window.sessionStorage.setItem("finapp-token", TOKEN);
    expect(take()).toBe(TOKEN);
  });
});
