import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "../../openapi.json",
  output: "src/api",
  parser: {
    // The live connection never ends, so it is no use as a query. data/stream.ts opens it.
    hooks: { operations: { isQuery: ({ operationId }) => (operationId === "streamEvents" ? false : undefined) } },
  },
  plugins: ["@hey-api/client-fetch", "@hey-api/typescript", "zod", { name: "@hey-api/sdk" }, "@tanstack/react-query"],
});
