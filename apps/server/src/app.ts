import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { streamSSE } from "hono/streaming";
import type { Envelope } from "./events.ts";
import { LiveProblem } from "./live.ts";
import { Qa } from "./qa.ts";
import {
  ChangeSchema,
  DecisionSchema,
  DropSchema,
  ExampleSchema,
  FinishOnboardingSchema,
  GuideSchema,
  JobIdsSchema,
  JobListSchema,
  JobPatchSchema,
  ListNameSchema,
  NewOverruleSchema,
  LoadSchema,
  PostingSchema,
  ProblemSchema,
  ProfilePatchSchema,
  SampleSizeSchema,
  SearchUpdateSchema,
  StreamMessageSchema,
  TroubleSchema,
  ViewsSchema,
  type Workspace,
  WorkspaceSchema,
} from "./schema.ts";
import { type JobWorkspace, NotFoundError } from "./workspace.ts";

const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { "application/json": { schema } } });
const body = <T extends z.ZodType>(schema: T) => ({ required: true, content: { "application/json": { schema } } });
const param = <const Name extends string, T extends z.ZodType>(name: Name, schema: T) =>
  z.object({ [name]: schema.openapi({ param: { name, in: "path" } }) } as { [K in Name]: T });
const problems = { 400: json(ProblemSchema, "The request is not valid"), 404: json(ProblemSchema, "It is no longer there") };
const change = { 200: json(ChangeSchema, "What changed"), ...problems };
const workspaceResponse = { 200: json(WorkspaceSchema, "The workspace as it is now"), ...problems };

const HEARTBEAT_MS = 15_000;
/** A page further behind than this is quicker to load again than to catch up. */
const MAX_WAITING = 1000;

export function createApp(space: JobWorkspace, { qaTools = false }: { qaTools?: boolean } = {}) {
  const qa = new Qa();
  const settings = (workspace: Omit<Workspace, "qaTools">): Workspace => ({ ...workspace, qaTools });
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ message: result.error.issues[0]?.message ?? "The request is not valid." }, 400);
    },
  });

  app.onError((error, c) => {
    if (error instanceof NotFoundError) return c.json({ message: error.message }, 404);
    if (error instanceof LiveProblem) return c.json({ message: error.message }, 502);
    console.error(error);
    return c.json({ message: "The server couldn't finish the request." }, 500);
  });

  // The server listens on this computer without a password, and can spend credits. Other websites open in the same browser may not use it.
  app.use("/api/*", async (c, next) => {
    if (c.req.method !== "GET" && c.req.header("Sec-Fetch-Site") === "cross-site")
      return c.json({ message: "Requests from other websites are turned down." }, 403);
    await next();
  });
  if (qaTools) app.use("/api/*", qa.middleware);

  // Jobs
  app.openapi(
    createRoute({ method: "get", path: "/api/jobs", operationId: "listJobs", responses: { 200: json(JobListSchema, "Every job") } }),
    (c) => c.json(space.list(), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/jobs",
      operationId: "scorePosting",
      request: { body: body(PostingSchema) },
      responses: change,
    }),
    async (c) => c.json(await space.score(c.req.valid("json"), c.req.raw.signal), 200),
  );
  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/jobs/{id}",
      operationId: "editJob",
      request: { params: param("id", z.string()), body: body(JobPatchSchema) },
      responses: change,
    }),
    (c) => c.json(space.edit(c.req.valid("param").id, c.req.valid("json")), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/jobs/decide",
      operationId: "decideJobs",
      request: { body: body(DecisionSchema) },
      responses: change,
    }),
    (c) => {
      const { ids, status } = c.req.valid("json");
      return c.json(space.decide(ids, status), 200);
    },
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/jobs/{id}/overrule",
      operationId: "overruleAdvice",
      request: { params: param("id", z.string()), body: body(NewOverruleSchema) },
      responses: change,
    }),
    (c) => c.json(space.overrule(c.req.valid("param").id, c.req.valid("json")), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/jobs/remove",
      operationId: "removeJobs",
      request: { body: body(JobIdsSchema) },
      responses: change,
    }),
    (c) => c.json(space.remove(c.req.valid("json").ids), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/jobs/tailor",
      operationId: "tailorResumes",
      request: { body: body(JobIdsSchema) },
      responses: change,
    }),
    (c) => c.json(space.tailor(c.req.valid("json").ids), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/changes/{id}/undo",
      operationId: "undoChange",
      request: { params: param("id", z.string()) },
      responses: change,
    }),
    (c) => c.json(space.undo(c.req.valid("param").id), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/search",
      operationId: "startSearch",
      responses: { 200: json(SearchUpdateSchema, "The search is running") },
    }),
    (c) => c.json(space.search(), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/api/events",
      operationId: "streamEvents",
      description: "Server-sent events. Say what you saw last, and you get what came after it.",
      request: { query: z.object({ after: z.string().optional() }) },
      responses: {
        200: { description: "A stream of messages", content: { "text/event-stream": { schema: StreamMessageSchema } } },
        503: json(ProblemSchema, "Live updates are off for now"),
      },
    }),
    (c) => {
      if (qa.offline) return c.json({ message: "Cut off on purpose, from the QA page." }, 503);
      // The browser sends the header when it reconnects by itself. The page sends `after` when it has to do it.
      const lastId = c.req.header("Last-Event-ID") ?? c.req.valid("query").after;
      return streamSSE(c, async (stream) => {
        let queue: Envelope[] = [];
        let open = true;
        let wake = () => {};
        const close = () => {
          open = false;
          wake();
        };
        const unsubscribe = space.events.subscribe((envelope) => {
          queue.push(envelope);
          if (queue.length > MAX_WAITING) queue = [space.events.resync()];
          wake();
        });
        const forget = qa.onDrop(close);
        stream.onAbort(close);
        // Subscribed first and read straight after, so nothing falls between what was missed and what is new.
        queue.unshift(...space.events.since(lastId));
        await stream.write("retry: 1000\n\n");

        while (open) {
          const next = queue.shift();
          if (next) {
            await stream.writeSSE({ id: next.id, data: JSON.stringify(next.message) });
            continue;
          }
          let timer: ReturnType<typeof setTimeout> | undefined;
          const idle = await Promise.race([
            new Promise<false>((resolve) => (wake = () => resolve(false))),
            new Promise<true>((resolve) => (timer = setTimeout(() => resolve(true), HEARTBEAT_MS))),
          ]);
          clearTimeout(timer);
          if (idle) await stream.write(": still here\n\n");
        }
        unsubscribe();
        forget();
      });
    },
  );

  // Settings
  app.openapi(createRoute({ method: "get", path: "/api/workspace", operationId: "getWorkspace", responses: workspaceResponse }), (c) =>
    c.json(settings(space.workspace()), 200),
  );
  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/profile",
      operationId: "updateProfile",
      request: { body: body(ProfilePatchSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(settings(space.updateProfile(c.req.valid("json"))), 200),
  );
  app.openapi(
    createRoute({
      method: "put",
      path: "/api/views/{list}",
      operationId: "updateViews",
      request: { params: param("list", ListNameSchema), body: body(ViewsSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(settings(space.updateViews(c.req.valid("param").list, c.req.valid("json"))), 200),
  );
  app.openapi(
    createRoute({
      method: "put",
      path: "/api/guide",
      operationId: "showGuide",
      request: { body: body(GuideSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(settings(space.showGuide(c.req.valid("json").shown)), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/api/example",
      operationId: "getExample",
      responses: { 200: json(ExampleSchema, "A sample resume and jobs") },
    }),
    (c) => c.json(space.example(), 200),
  );

  // Whole workspaces
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/workspace/finish-onboarding",
      operationId: "finishOnboarding",
      request: { body: body(FinishOnboardingSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(settings(space.finishOnboarding(c.req.valid("json").alertsOn)), 200),
  );
  app.openapi(
    createRoute({ method: "post", path: "/api/workspace/new-user", operationId: "startAsNewUser", responses: workspaceResponse }),
    (c) => c.json(settings(space.startAsNewUser()), 200),
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/api/workspace/sample",
      operationId: "useSampleData",
      request: { query: SampleSizeSchema },
      responses: workspaceResponse,
    }),
    (c) => c.json(settings(space.useSampleData(c.req.valid("query").jobs)), 200),
  );
  app.openapi(
    createRoute({ method: "post", path: "/api/workspace/previous", operationId: "restorePrevious", responses: workspaceResponse }),
    (c) => c.json(settings(space.restorePrevious()), 200),
  );

  if (qaTools) {
    const trouble = { 200: json(TroubleSchema, "The trouble switched on now") };
    app.openapi(createRoute({ method: "get", path: "/api/qa", operationId: "getTrouble", responses: trouble }), (c) =>
      c.json(qa.trouble, 200),
    );
    app.openapi(
      createRoute({
        method: "put",
        path: "/api/qa",
        operationId: "causeTrouble",
        request: { body: body(TroubleSchema) },
        responses: { ...trouble, 400: problems[400] },
      }),
      (c) => c.json((qa.trouble = c.req.valid("json")), 200),
    );
    app.openapi(
      createRoute({
        method: "post",
        path: "/api/qa/load",
        operationId: "findManyJobs",
        request: { body: body(LoadSchema) },
        responses: { 200: json(SearchUpdateSchema, "The jobs are coming in"), 400: problems[400] },
      }),
      (c) => {
        const { jobs, perSecond } = c.req.valid("json");
        return c.json(space.searchMany(jobs, perSecond), 200);
      },
    );
    app.openapi(
      createRoute({
        method: "post",
        path: "/api/qa/drop",
        operationId: "dropConnections",
        request: { body: body(DropSchema) },
        responses: { 200: json(DropSchema, "Every live connection is cut"), 400: problems[400] },
      }),
      (c) => {
        qa.drop(c.req.valid("json").seconds);
        return c.json(c.req.valid("json"), 200);
      },
    );
  }

  return app;
}

export const openApiInfo = { openapi: "3.1.0", info: { title: "Job match API", version: "0.1.0" } };
