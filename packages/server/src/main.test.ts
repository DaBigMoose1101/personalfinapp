// main() is the program itself, so it is run as a process, from a temporary copy of the
// packages. That way the test decides whether a dashboard build exists.
import { spawn, type ChildProcess } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../../", import.meta.url));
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

function run(project: string, port: string) {
  const child = spawn(process.execPath, [join(project, "packages", "server", "src", "main.ts")], {
    cwd: tmpdir(), // not the project: the web root must not depend on the working directory
    env: { ...process.env, FINAPP_PORT: port, NODE_OPTIONS: "" },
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

describe("main", () => {
  it.each(["SIGTERM", "SIGINT"] as const)("serves, prints its address, and exits 0 on %s", async (signal) => {
    const port = await freePort();
    const { child, out, exit, ready } = run(built, String(port));
    await ready;
    expect(out.stdout).toBe(`Personal Finance is running at http://127.0.0.1:${port}\n`);
    const reply = await fetch(`http://127.0.0.1:${port}/`);
    expect(await reply.text()).toBe("<title>built</title>");
    child.kill(signal);
    expect(await exit).toBe(0);
  });

  async function expectFailure(project: string, port: string, message: string) {
    const { out, exit } = run(project, port);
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
});
