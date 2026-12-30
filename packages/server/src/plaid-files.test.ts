// AC2 and AC10: reading the keys, and the items file.
import { chmod, mkdir, mkdtemp, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPrivateFile, plaidItemsFile, plaidSlotsFile, PlaidSetupError, readPlaidKeys } from "./plaid-files.ts";
import { readDataFile, writeDataFile } from "./storage.ts";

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
  const error = await readPlaidKeys(dir, "PLAID_SECRET").then(() => null, (e: unknown) => e as Error);
  expect(error).toBeInstanceOf(PlaidSetupError);
  expect(error?.message).toBe(message);
  expect(error?.cause).toBeUndefined();
  expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain("MARK");
}

describe("readPlaidKeys", () => {
  it("reads and trims both keys", async () => {
    await env('# keys\nPLAID_CLIENT_ID=" abc "\nPLAID_SECRET=def  \nOTHER=1\n');
    await expect(readPlaidKeys(dir, "PLAID_SECRET")).resolves.toStrictEqual({ clientId: "abc", secret: "def" });
  });

  it("accepts mode 400", async () => {
    await env("PLAID_CLIENT_ID=a\nPLAID_SECRET=b\n", 0o400);
    await expect(readPlaidKeys(dir, "PLAID_SECRET")).resolves.toEqual({ clientId: "a", secret: "b" });
  });

  it("never reads or changes the process environment", async () => {
    vi.stubEnv("PLAID_CLIENT_ID", "from-env");
    vi.stubEnv("PLAID_SECRET", "from-env");
    await fails(MISSING);
    await env("PLAID_CLIENT_ID=a\n");
    await fails(MISSING);
    await env("PLAID_CLIENT_ID=a\nPLAID_SECRET=b\n");
    await expect(readPlaidKeys(dir, "PLAID_SECRET")).resolves.toEqual({ clientId: "a", secret: "b" });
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

const PLAID_ITEMS_FILE = plaidItemsFile("plaid-items.sandbox.json");

describe("the items file", () => {
  const item = { itemId: "i", accessToken: "a", institutionId: null, institution: "B" };

  it("is written for the user only and refuses a repeated itemId", async () => {
    expect(PLAID_ITEMS_FILE.name).toBe("plaid-items.sandbox.json");
    await writeDataFile(dir, PLAID_ITEMS_FILE, [item]);
    expect((await stat(join(dir, PLAID_ITEMS_FILE.name))).mode & 0o777).toBe(0o600);
    await expect(writeDataFile(dir, PLAID_ITEMS_FILE, [item, item])).rejects.toThrow("Refusing to write");
  });
});

describe("readPlaidKeys for production", () => {
  const PRODUCTION = "Add PLAID_CLIENT_ID and PLAID_PRODUCTION_SECRET to ~/.config/personalfinapp/.env, then restart the app.";
  const read = () => readPlaidKeys(dir, "PLAID_PRODUCTION_SECRET");

  it("reads the production secret, not the sandbox one", async () => {
    await env("PLAID_CLIENT_ID=a\nPLAID_SECRET=sand\nPLAID_PRODUCTION_SECRET= prod \n");
    await expect(read()).resolves.toStrictEqual({ clientId: "a", secret: "prod" });
    await expect(readPlaidKeys(dir, "PLAID_SECRET")).resolves.toStrictEqual({ clientId: "a", secret: "sand" });
  });

  it.each(["", "PLAID_CLIENT_ID=MARK\nPLAID_SECRET=MARK\n", "PLAID_CLIENT_ID=MARK\nPLAID_SECRET=MARK\nPLAID_PRODUCTION_SECRET=  \n"])(
    "never falls back to the sandbox secret in %j",
    async (text) => {
      await env(text);
      await expect(read()).rejects.toThrow(new PlaidSetupError(PRODUCTION));
    },
  );
});

describe("checkPrivateFile", () => {
  const NAME = "plaid-slots.production.json";
  const failure = () => checkPrivateFile(dir, NAME).then(() => null, (e: unknown) => e as Error);
  const make = async (mode: number) => {
    await writeFile(join(dir, NAME), "MARK");
    await chmod(join(dir, NAME), mode);
  };

  it("accepts a missing file, a missing folder and a user-only file", async () => {
    await expect(checkPrivateFile(dir, NAME)).resolves.toBeUndefined();
    await expect(checkPrivateFile(join(dir, "none"), NAME)).resolves.toBeUndefined();
    for (const mode of [0o600, 0o400, 0o000]) {
      await rm(join(dir, NAME), { force: true });
      await make(mode);
      await expect(checkPrivateFile(dir, NAME)).resolves.toBeUndefined();
    }
  });

  it.each([0o644, 0o640, 0o604, 0o660, 0o620, 0o602, 0o610, 0o601])("refuses mode %s, changing nothing", async (mode) => {
    await make(mode);
    const error = await failure();
    expect(error).toBeInstanceOf(PlaidSetupError);
    expect(error?.message).toBe(`Other users can read ~/.config/personalfinapp/${NAME}. Run chmod 600 on it, then restart the app.`);
    expect((await stat(join(dir, NAME))).mode & 0o777).toBe(mode);
  });

  it("refuses a link to a file others can read", async () => {
    await writeFile(join(dir, "open"), "x");
    await chmod(join(dir, "open"), 0o644);
    await symlink(join(dir, "open"), join(dir, NAME));
    expect((await failure())?.message).toContain("Other users can read");
  });

  it("says when it cannot check", async () => {
    await writeFile(join(dir, "file"), "x");
    const error = await checkPrivateFile(join(dir, "file"), NAME).then(() => null, (e: unknown) => e as Error);
    expect(error).toBeInstanceOf(PlaidSetupError);
    expect(error?.message).toBe(`Couldn't read ~/.config/personalfinapp/${NAME}.`);
    expect(error?.cause).toBeUndefined();
  });
});

describe("the slots file", () => {
  const file = plaidSlotsFile("plaid-slots.production.json");
  const slot = { usedAt: "2026-04-01T00:00:00.000Z", institution: "B" };

  it("is empty by default and written for the user only", async () => {
    await expect(readDataFile(dir, file)).resolves.toEqual([]);
    await writeDataFile(dir, file, [slot, slot]);
    expect((await stat(join(dir, file.name))).mode & 0o777).toBe(0o600);
    expect(plaidItemsFile("plaid-items.production.json").name).toBe("plaid-items.production.json");
  });

  it.each([{ ...slot, accessToken: "x" }, { ...slot, usedAt: "yesterday" }, { ...slot, institution: "" }])("refuses %j", async (bad) => {
    await expect(writeDataFile(dir, file, [bad])).rejects.toThrow("Refusing to write");
  });
});
