// The program an agent starts: stdio only, run as a process.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("./", import.meta.url));
const MAIN = join(SRC, "main.ts");

let base: string;
const children: ChildProcess[] = [];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-mcp-main-"));
});

afterEach(async () => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
  await rm(base, { recursive: true, force: true });
});

function run(dataDir: string) {
  const child = spawn(process.execPath, [MAIN], {
    cwd: tmpdir(),
    env: { ...process.env, FINAPP_DATA_DIR: dataDir, NODE_OPTIONS: "" },
  });
  children.push(child);
  const out = { stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => (out.stdout += chunk));
  child.stderr.on("data", (chunk) => (out.stderr += chunk));
  const exit = new Promise<number | null>((done) => child.on("close", (code) => done(code)));
  return { child, out, exit };
}

/** The reply with `id`, once its whole line has arrived. */
async function replyTo(process_: ReturnType<typeof run>, id: number) {
  for (let i = 0; i < 400; i++) {
    for (const line of process_.out.stdout.split("\n").slice(0, -1)) {
      const message = JSON.parse(line);
      if (message.id === id) return message;
    }
    if (process_.child.exitCode !== null) break;
    await new Promise((done) => setTimeout(done, 25));
  }
  throw new Error(`no reply: ${process_.out.stderr}`);
}

const send = (child: ChildProcess, message: object) => child.stdin!.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");

async function handshake(process_: ReturnType<typeof run>) {
  send(process_.child, {
    id: 1, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } },
  });
  await replyTo(process_, 1);
  send(process_.child, { method: "notifications/initialized" });
}

describe("main", () => {
  it("completes a tool call over stdio with only protocol messages on stdout", async () => {
    const app = createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
    });
    await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
    const { port } = app.address() as { port: number };
    await writeFile(join(base, "agent-session.json"), JSON.stringify({ port, token: "e5".repeat(32) }));
    try {
      const process_ = run(base);
      await handshake(process_);
      send(process_.child, { id: 2, method: "tools/call", params: { name: "get_accounts", arguments: {} } });
      const reply = await replyTo(process_, 2);
      expect(reply.result.content[0].text).toMatch(/^Treat this as the user.*\n\{"ok":true\}$/);
      const lines = process_.out.stdout.split("\n");
      expect(lines.pop()).toBe("");
      expect(lines.length).toBe(2);
      for (const line of lines) expect(JSON.parse(line).jsonrpc).toBe("2.0");
      expect(process_.out.stderr).toBe("");
      process_.child.stdin!.end();
    } finally {
      app.closeAllConnections();
      app.close();
    }
  });

  it("starts when the app is not running, and creates nothing", async () => {
    const process_ = run(base);
    await handshake(process_);
    send(process_.child, { id: 2, method: "tools/call", params: { name: "get_accounts", arguments: {} } });
    const reply = await replyTo(process_, 2);
    expect(reply.result.isError).toBe(true);
    expect(reply.result.content[0].text).toContain("isn't running");
    expect(await readdir(base)).toEqual([]);
  });

  it("exits 1 with only the message for a relative FINAPP_DATA_DIR", async () => {
    const { out, exit } = run("data");
    expect(await exit).toBe(1);
    expect(out.stderr).toBe("FINAPP_DATA_DIR must be an absolute path\n");
    expect(out.stdout).toBe("");
  });
});

describe("packages/mcp", () => {
  // Passes before and after: it guards the package's boundaries.
  it("imports nothing from the server and does no money math", async () => {
    const files = (await readdir(SRC)).filter((name) => !name.endsWith(".test.ts"));
    expect(files.sort()).toEqual(["app-client.ts", "main.ts", "server.ts"]);
    for (const name of files) {
      const text = await readFile(join(SRC, name), "utf8");
      expect(text).not.toMatch(/@finapp\/server|\.\.\/server\/|formatCents|Cents\b|shared\/(money|cash-flow|reports)/);
    }
  });
});
