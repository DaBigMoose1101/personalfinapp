// main() is the program itself, so it is run as a process, from a temporary copy of the
// packages. That way the test decides whether a dashboard build exists.
import { spawn, type ChildProcess } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../../", import.meta.url));
const ZOD = fileURLToPath(new URL("../../../node_modules/zod", import.meta.url));
const temps: string[] = [];
const children: ChildProcess[] = [];
let built: string;
let unbuilt: string;

async function makeProject(withBuild: boolean): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "finapp-main-"));
  temps.push(dir);
  for (const name of ["server", "shared"]) {
    await cp(join(PACKAGES, name, "src"), join(dir, "packages", name, "src"), { recursive: true });
    await cp(join(PACKAGES, name, "package.json"), join(dir, "packages", name, "package.json"));
  }
  await mkdir(join(dir, "node_modules", "@finapp"), { recursive: true });
  await symlink(join(dir, "packages", "shared"), join(dir, "node_modules", "@finapp", "shared"));
  await symlink(ZOD, join(dir, "node_modules", "zod"));
  if (withBuild) {
    await mkdir(join(dir, "packages", "web", "dist"), { recursive: true });
    await writeFile(join(dir, "packages", "web", "dist", "index.html"), "<title>built</title>");
  }
  return dir;
}

beforeAll(async () => {
  built = await makeProject(true);
  unbuilt = await makeProject(false);
});

afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
});

afterAll(async () => {
  for (const dir of temps) await rm(dir, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const { port } = probe.address() as { port: number };
  await new Promise((done) => probe.close(done));
  return port;
}

/** A data directory that does not exist, inside the temporary project. */
const dataDir = (project: string) => join(project, "data");

function run(project: string, port: string, data = dataDir(project), lookupUrl = "") {
  const child = spawn(process.execPath, [join(project, "packages", "server", "src", "main.ts")], {
    cwd: tmpdir(), // not the project: the web root must not depend on the working directory
    env: { ...process.env, FINAPP_PORT: port, FINAPP_DATA_DIR: data, FINAPP_LOOKUP_URL: lookupUrl, NODE_OPTIONS: "" },
  });
  children.push(child);
  const out = { stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => (out.stdout += chunk));
  child.stderr.on("data", (chunk) => (out.stderr += chunk));
  const exit = new Promise<number | null>((done) => child.on("close", (code) => done(code)));
  const ready = new Promise<void>((done, fail) => {
    child.stdout.on("data", () => out.stdout.includes("\n") && done());
    void exit.then((code) => fail(new Error(`exited ${code}: ${out.stderr}`)));
  });
  ready.catch(() => {});
  return { child, out, exit, ready };
}

const line = (port: number) =>
  new RegExp(`^Personal Finance is running at http://127\\.0\\.0\\.1:${port}/#token=[0-9a-f]{64}\\n$`);

describe("main", () => {
  it.each(["SIGTERM", "SIGINT"] as const)("serves, prints its address, and exits 0 on %s", async (signal) => {
    const port = await freePort();
    const { child, out, exit, ready } = run(built, String(port));
    await ready;
    expect(out.stdout).toMatch(line(port));
    const reply = await fetch(`http://127.0.0.1:${port}/`);
    expect(await reply.text()).toBe("<title>built</title>");
    child.kill(signal);
    expect(await exit).toBe(0);
  });

  async function expectFailure(project: string, port: string, message: string, data?: string) {
    const { out, exit } = run(project, port, data);
    expect(await exit).toBe(1);
    expect(out.stderr).toBe(`${message}\n`);
    expect(out.stdout).toBe("");
  }

  it("reports an invalid FINAPP_PORT", async () => {
    await expectFailure(built, "80", "FINAPP_PORT must be a whole number from 1024 to 65535");
  });

  it("reports a missing build", async () => {
    await expectFailure(
      unbuilt,
      String(await freePort()),
      'The dashboard is not built. Run "npm start" from the project folder.',
    );
  });

  it("reports a port in use", async () => {
    const blocker = createServer();
    await new Promise<void>((done) => blocker.listen(0, "127.0.0.1", done));
    const { port } = blocker.address() as { port: number };
    try {
      await expectFailure(
        built,
        String(port),
        `Port ${port} is already in use. Close the other program or set FINAPP_PORT.`,
      );
    } finally {
      blocker.close();
    }
  });

  async function launch() {
    const port = await freePort();
    const { child, out, exit, ready } = run(built, String(port));
    await ready;
    expect(out.stdout).toMatch(line(port));
    const token = out.stdout.trim().split("#token=")[1] ?? "";
    return { port, token, child, exit };
  }

  it("prints a token that opens /api/overview, new at each launch, writing only the agent file", async () => {
    await rm(dataDir(built), { recursive: true, force: true });
    const first = await launch();
    const second = await launch();
    expect(first.token).not.toBe(second.token);
    const url = `http://127.0.0.1:${first.port}/api/overview`;
    const reply = await fetch(url, { headers: { Authorization: `Bearer ${first.token}` } });
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ accounts: [], transactions: [], cashFlow: [], spending: [], rules: [], ruleProposals: [] });
    const other = await fetch(url, { headers: { Authorization: `Bearer ${second.token}` } });
    expect(other.status).toBe(401);
    expect(await readdir(dataDir(built))).toEqual(["agent-session.json"]);
  });

  const sessionPath = () => join(dataDir(built), "agent-session.json");
  const session = async () => JSON.parse(await readFile(sessionPath(), "utf8")) as { port: number; token: string };

  it("leaves a user-only agent file with a token of its own, removed on exit", async () => {
    await rm(dataDir(built), { recursive: true, force: true });
    const port = await freePort();
    const { child, out, exit, ready } = run(built, String(port));
    await ready;
    const agent = await session();
    expect(agent).toEqual({ port, token: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect((await stat(sessionPath())).mode & 0o777).toBe(0o600);
    expect(out.stdout).not.toContain(agent.token);
    const reply = await fetch(`http://127.0.0.1:${port}/api/agent/accounts`, {
      headers: { Authorization: `Bearer ${agent.token}` },
    });
    expect(reply.status).toBe(200);
    child.kill("SIGTERM");
    expect(await exit).toBe(0);
    await expect(stat(sessionPath())).rejects.toMatchObject({ code: "ENOENT" });
    expect(out.stdout + out.stderr).not.toContain(agent.token);
  });

  it.each(["SIGTERM", "SIGINT"] as const)("keeps a later launch's agent file on %s", async (signal) => {
    const first = await launch();
    const second = await launch();
    const latest = await session();
    expect(latest.port).toBe(second.port);
    first.child.kill(signal);
    expect(await first.exit).toBe(0);
    expect(await session()).toEqual(latest);
    second.child.kill(signal);
    expect(await second.exit).toBe(0);
    await expect(stat(sessionPath())).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each(["not json", "{}"])("still exits 0 when the agent file has become %j", async (text) => {
    const { child, exit } = await launch();
    await writeFile(sessionPath(), text);
    child.kill("SIGTERM");
    expect(await exit).toBe(0);
    expect(await readFile(sessionPath(), "utf8")).toBe(text);
  });

  it("still exits 0 when the agent file is already gone", async () => {
    const { child, exit } = await launch();
    await rm(sessionPath());
    child.kill("SIGTERM");
    expect(await exit).toBe(0);
  });

  it("gives up when the agent file cannot be written", async () => {
    await rm(dataDir(built), { recursive: true, force: true });
    await mkdir(sessionPath(), { recursive: true });
    try {
      await expectFailure(built, String(await freePort()), "Could not write agent-session.json in the data directory");
    } finally {
      await rm(dataDir(built), { recursive: true, force: true });
    }
  });

  it("serves the sample set of FINAPP_DATA_DIR", async () => {
    const sample = join(dataDir(built), "sample");
    await mkdir(sample, { recursive: true });
    const account = { id: "a", name: "A", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null };
    await writeFile(join(sample, "accounts.json"), JSON.stringify([account]));
    try {
      const { port, token } = await launch();
      const reply = await fetch(`http://127.0.0.1:${port}/api/overview`, { headers: { Authorization: `Bearer ${token}` } });
      expect(await reply.json()).toMatchObject({ accounts: [account] });
    } finally {
      await rm(dataDir(built), { recursive: true, force: true });
    }
  });

  it("reports an invalid FINAPP_LOOKUP_URL without repeating it", async () => {
    const { out, exit } = run(built, String(await freePort()), undefined, "http://example.com/SECRETMARKER");
    expect(await exit).toBe(1);
    expect(out.stderr).toBe(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password\n",
    );
    expect(out.stdout).toBe("");
  });

  it.each([true, false])("looks merchants up only when FINAPP_LOOKUP_URL is set (%s)", async (set) => {
    const queries: (string | null)[] = [];
    const service = createHttpServer((req, res) => {
      queries.push(new URL(req.url ?? "", "http://x").searchParams.get("q"));
      res.end(JSON.stringify({ results: [{ title: "Acme", content: "Hardware" }] }));
    });
    await new Promise<void>((done) => service.listen(0, "127.0.0.1", done));
    const sample = join(dataDir(built), "sample", "transactions");
    await mkdir(sample, { recursive: true });
    await writeFile(join(sample, "2026-02.jsonl"), JSON.stringify({
      id: "t", accountId: "a", date: "2026-02-01", amountCents: -1, description: "D", merchant: "Acme", pending: false,
      pendingTransactionId: null,
    }) + "\n");
    try {
      const { port: servicePort } = service.address() as { port: number };
      const port = await freePort();
      const { ready } = run(built, String(port), undefined, set ? `http://127.0.0.1:${servicePort}/search` : "");
      await ready;
      expect(queries).toEqual([]);
      const { token } = JSON.parse(await readFile(join(dataDir(built), "agent-session.json"), "utf8"));
      const reply = await fetch(`http://127.0.0.1:${port}/api/agent/lookup-merchant`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` }, body: '{"merchant":"Acme"}',
      });
      expect((await reply.json()).status).toBe(set ? "ok" : "off");
      expect(queries).toEqual(set ? ["Acme"] : []);
    } finally {
      service.closeAllConnections();
      service.close();
      await rm(dataDir(built), { recursive: true, force: true });
    }
  });

  it("reports a relative FINAPP_DATA_DIR", async () => {
    await expectFailure(built, String(await freePort()), "FINAPP_DATA_DIR must be an absolute path", "data");
  });
});
