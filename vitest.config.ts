import { defineConfig } from "vitest/config";

// The same short name for the source folder as in tsconfig.json.
export default defineConfig({ resolve: { alias: { "@": `${import.meta.dirname}/src` } } });
