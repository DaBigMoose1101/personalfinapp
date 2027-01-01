// AC3: the real dashboard build, served by the real server.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";
import { startServer } from "../../server/src/server.ts";

it("builds a page whose script and stylesheet the server serves", { timeout: 60_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), "finapp-build-"));
  try {
    await build({
      configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
      build: { outDir, emptyOutDir: true },
      logLevel: "silent",
    });
    const server = await startServer({ port: 0, webRoot: outDir });
    try {
      const page = await fetch(`${server.url}/`);
      expect(page.status).toBe(200);
      expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
      const html = await page.text();
      const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1] ?? "");
      expect(refs.some((ref) => ref.endsWith(".js"))).toBe(true);
      expect(refs.some((ref) => ref.endsWith(".css"))).toBe(true);
      for (const path of ["/analysis", "/account"]) {
        const other = await fetch(server.url + path);
        expect(other.status, path).toBe(200);
        expect(await other.text()).toBe(html);
      }
      for (const ref of refs) {
        expect(ref.startsWith("/"), `${ref} must be local`).toBe(true);
        expect((await fetch(server.url + ref)).status).toBe(200);
      }
      // The CSP blocks inline scripts and styles, so the build must not produce any.
      expect(html).not.toMatch(/<style|\sstyle=|<script(?![^>]*\ssrc=)/);
    } finally {
      await server.close();
    }
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
