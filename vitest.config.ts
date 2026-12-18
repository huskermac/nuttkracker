import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["dotenv/config"],
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Next.js guard module; meaningless outside the Next bundler.
      "server-only": path.resolve(__dirname, "tests/empty.ts"),
    },
  },
});
