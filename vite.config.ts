import { defineConfig } from "vitest/config";

export default defineConfig({
  appType: "spa",
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: "es2022",
    sourcemap: true,
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "analysis/**/*.test.ts"],
  },
});
