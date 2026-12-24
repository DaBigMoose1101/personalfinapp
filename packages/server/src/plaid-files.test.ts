// AC2 and AC10: reading the keys, and the items file.
import { chmod, mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAID_ITEMS_FILE, PlaidSetupError, readPlaidKeys } from "./plaid-files.ts";
import { writeDataFile } from "./storage.ts";

const MISSING = "Add PLAID_CLIENT_ID and PLAID_SECRET to ~/.config/personalfinapp/.env, then restart the app.";
const OPEN = "Other users can read ~/.config/personalfinapp/.env. Run chmod 600 on it, then restart the app.";
const UNREADABLE = "Couldn't read ~/.config/personalfinapp/.env.";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-keys-"));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

async function env(text: string, mode = 0o600) {
  await writeFile(join(dir, ".env"), text);
  await chmod(join(dir, ".env"), mode);
}

async function fails(message: string) {
  const error = await readPlaidKeys(dir).then(() => null, (e: unknown) => e as Error);
  expect(error).toBeInstanceOf(PlaidSetupError);
  expect(error?.message).toBe(message);
  expect(error?.cause).toBeUndefined();
  expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain("MARK");
}

describe("readPlaidKeys", () => {
  it("reads and trims both keys", async () => {
    await env('# keys\nPLAID_CLIENT_ID=" abc "\nPLAID_SECRET=def  \nOTHER=1\n');
    await expect(readPlaidKeys(dir)).resolves.toStrictEqual({ clientId: "abc", secret: "def" });
  });

  it("accepts mode 400", async () => {
    await env("PLAID_CLIENT_ID=a\nPLAID_SECRET=b\n", 0o400);
    await expect(readPlaidKeys(dir)).resolves.toEqual({ clientId: "a", secret: "b" });
  });

  it("never reads or changes the process environment", async () => {
    vi.stubEnv("PLAID_CLIENT_ID", "from-env");
    vi.stubEnv("PLAID_SECRET", "from-env");
    await fails(MISSING);
    await env("PLAID_CLIENT_ID=a\n");
    await fails(MISSING);
    await env("PLAID_CLIENT_ID=a\nPLAID_SECRET=b\n");
    await expect(readPlaidKeys(dir)).resolves.toEqual({ clientId: "a", secret: "b" });
    expect(process.env.PLAID_SECRET).toBe("from-env");
  });

  it("reports a missing file", async () => {
    await fails(MISSING);
    dir = join(dir, "none");
    await fails(MISSING);
  });

  it.each(["", "PLAID_SECRET=MARK\n", "PLAID_CLIENT_ID=MARK\n", "PLAID_CLIENT_ID=MARK\nPLAID_SECRET=\n", 'PLAID_CLIENT_ID="  "\nPLAID_SECRET=MARK\n', "garbage MARK"])(
    "reports a missing key in %j",
    async (text) => {
      await env(text);
      await fails(MISSING);
    },
  );

  it.each([0o640, 0o604, 0o620, 0o610, 0o601, 0o644, 0o660])("refuses mode %s", async (mode) => {
    await env("PLAID_CLIENT_ID=MARK\nPLAID_SECRET=MARK\n", mode);
    await fails(OPEN);
  });

  it("refuses an open file before looking for keys", async () => {
    await env("", 0o644);
    await fails(OPEN);
  });

  it("reports any other read failure", async () => {
    await mkdir(join(dir, ".env"), { mode: 0o700 });
    await fails(UNREADABLE);
  });

  it.skipIf(process.getuid?.() === 0)("reports a file it may not read", async () => {
    await env("PLAID_CLIENT_ID=MARK\nPLAID_SECRET=MARK\n", 0o000);
    await fails(UNREADABLE);
  });
});

describe("PLAID_ITEMS_FILE", () => {
  const item = { itemId: "i", accessToken: "a", institutionId: null, institution: "B" };

  it("is written for the user only and refuses a repeated itemId", async () => {
    expect(PLAID_ITEMS_FILE.name).toBe("plaid-items.sandbox.json");
    await writeDataFile(dir, PLAID_ITEMS_FILE, [item]);
    expect((await stat(join(dir, PLAID_ITEMS_FILE.name))).mode & 0o777).toBe(0o600);
    await expect(writeDataFile(dir, PLAID_ITEMS_FILE, [item, item])).rejects.toThrow("Refusing to write");
  });
});
