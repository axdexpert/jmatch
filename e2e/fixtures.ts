import { test as base } from "@playwright/test";
import { portFor } from "./servers";

/** Every test starts from the sample data. */
export const test = base.extend<{ sample: void }>({
  baseURL: async ({}, use, { parallelIndex }) => use(`http://127.0.0.1:${portFor(parallelIndex)}`),
  sample: [
    async ({ request }, use) => {
      // Twice, so nothing from the test before is left to go back to.
      await request.post("/api/workspace/new-user");
      await request.post("/api/workspace/sample");
      await request.put("/api/qa", { data: { slowMs: 0, refuseNext: false } });
      await request.post("/api/qa/drop", { data: { seconds: 0 } });
      await use();
    },
    { auto: true },
  ],
});
export { expect } from "@playwright/test";
