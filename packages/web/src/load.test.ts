import { afterEach, describe, expect, it, vi } from "vitest";
import { loadOverview } from "./load.ts";

const OVERVIEW = { accounts: [], transactions: [], cashFlow: [] };
const NOT_RUNNING = "The app isn't running. Start it with npm start.";

afterEach(() => vi.unstubAllGlobals());

async function load(reply: () => Promise<Response>) {
  const fetchSpy = vi.fn(reply);
  vi.stubGlobal("fetch", fetchSpy);
  const signal = new AbortController().signal;
  return { state: await loadOverview("tok", signal), fetchSpy, signal };
}

describe("loadOverview", () => {
  it("asks once with the token and signal, and returns the Overview", async () => {
    const { state, fetchSpy, signal } = await load(async () => new Response(JSON.stringify(OVERVIEW)));
    expect(state).toEqual({ status: "loaded", overview: OVERVIEW });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith("/api/overview", { headers: { Authorization: "Bearer tok" }, signal });
  });

  it("is locked on 401", async () => {
    const { state } = await load(async () => new Response("Unauthorized", { status: 401 }));
    expect(state).toEqual({ status: "locked" });
  });

  it.each([403, 404, 500])("gives the reply text on %d", async (status) => {
    const { state } = await load(async () => new Response("it broke", { status }));
    expect(state).toEqual({ status: "error", message: "it broke" });
  });

  it("says the app isn't running when the request fails", async () => {
    const { state } = await load(async () => {
      throw new TypeError("fetch failed");
    });
    expect(state).toEqual({ status: "error", message: NOT_RUNNING });
  });

  it("does the same when the reply can't be read", async () => {
    const { state } = await load(async () => new Response("{cut off"));
    expect(state).toEqual({ status: "error", message: NOT_RUNNING });
  });
});
