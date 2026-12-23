import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Only the app's own tests, so .worktrees/ and factory/ are never picked up.
    include: ["packages/**/*.test.{ts,tsx}"],
  },
});
