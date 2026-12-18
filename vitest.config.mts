import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next"],
    // Tests never use real settings, even if the shell exports them.
    env: {
      OLOSTEP_API_KEY: "test",
      LANGFUSE_PUBLIC_KEY: "",
      LANGFUSE_SECRET_KEY: "",
      LANGFUSE_CAPTURE_IO: "",
    },
  },
  // "server-only" throws unless resolved the way Next.js resolves it on the server.
  resolve: { conditions: ["react-server"] },
  ssr: { resolve: { conditions: ["react-server"] } },
});
