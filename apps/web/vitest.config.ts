import { defineConfig } from "vitest/config";

// Only the parts that work without a browser. Pages are tested in e2e/.
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
