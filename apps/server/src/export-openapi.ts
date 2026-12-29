import { writeFileSync } from "node:fs";
import { createApp, openApiInfo } from "./app.ts";
import { JobWorkspace } from "./workspace.ts";

const document = createApp(new JobWorkspace(), { qaTools: true }).getOpenAPI31Document(openApiInfo);
writeFileSync(new URL("../../../openapi.json", import.meta.url), `${JSON.stringify(document, null, 2)}\n`);
console.log("Wrote openapi.json");
