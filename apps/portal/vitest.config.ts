import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { baseTestConfig } from "@guidesk/config/vitest";

// Components render in tests with React's server renderer (spec 027 T016). Next.js keeps JSX as
// is in tsconfig ("preserve") and resolves "@/", so the tests do both here.
export default defineConfig({
  ...baseTestConfig,
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
