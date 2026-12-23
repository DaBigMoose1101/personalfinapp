// AC13: the dashboard's JavaScript has the dashboard in it and no zod.
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";

it("builds JavaScript without zod", { timeout: 60_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), "finapp-bundle-"));
  try {
    await build({
      configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
      build: { outDir, emptyOutDir: true },
      logLevel: "silent",
    });
    const names = (await readdir(outDir, { recursive: true })).filter((name) => name.endsWith(".js"));
    const code = (await Promise.all(names.map((name) => readFile(join(outDir, name), "utf8")))).join("\n");
    expect(code).toContain("/api/overview");
    expect(code).toContain("Search transactions");
    expect(code).not.toMatch(/ZodError|ZodType|ZodObject|invalid_union/);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
