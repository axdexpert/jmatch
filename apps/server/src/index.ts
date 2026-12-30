import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.ts";
import { liveFromEnv } from "./live.ts";
import { JobWorkspace } from "./workspace.ts";

const port = Number(process.env["PORT"] ?? 8788);
const live = liveFromEnv(process.env);
const space = new JobWorkspace({ delayMs: Number(process.env["DELAY_MS"] ?? 1800), live });
const app = createApp(space, { qaTools: process.env["QA_TOOLS"] === "1" });

// After `pnpm build`, this one server runs the whole app. In development Vite serves the web part.
const web = fileURLToPath(new URL("../../web/dist", import.meta.url));
if (existsSync(web)) {
  app.all("/api/*", (c) => c.json({ message: "No such endpoint." }, 404));
  app.use(serveStatic({ root: web }));
  app.get("*", serveStatic({ root: web, path: "index.html" }));
}

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () =>
  console.log(
    `jmatch on http://127.0.0.1:${port}, ${live ? "live: searches and scores spend credits" : "scripted: nothing is searched or sent"}`,
  ),
);
