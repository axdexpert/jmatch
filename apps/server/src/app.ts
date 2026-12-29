import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  ChangeSchema,
  DecisionSchema,
  ExampleSchema,
  FinishOnboardingSchema,
  GuideSchema,
  JobIdsSchema,
  JobListSchema,
  JobPatchSchema,
  ListNameSchema,
  PostingSchema,
  ProblemSchema,
  ProfilePatchSchema,
  ViewsSchema,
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

export function createApp(space: JobWorkspace) {
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ message: result.error.issues[0]?.message ?? "The request is not valid." }, 400);
    },
  });

  app.onError((error, c) => {
    if (error instanceof NotFoundError) return c.json({ message: error.message }, 404);
    console.error(error);
    return c.json({ message: "The server couldn't finish the request." }, 500);
  });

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
      responses: { 200: json(JobListSchema, "The search is running") },
    }),
    (c) => c.json(space.search(), 200),
  );

  // Settings
  app.openapi(createRoute({ method: "get", path: "/api/workspace", operationId: "getWorkspace", responses: workspaceResponse }), (c) =>
    c.json(space.workspace(), 200),
  );
  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/profile",
      operationId: "updateProfile",
      request: { body: body(ProfilePatchSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(space.updateProfile(c.req.valid("json")), 200),
  );
  app.openapi(
    createRoute({
      method: "put",
      path: "/api/views/{list}",
      operationId: "updateViews",
      request: { params: param("list", ListNameSchema), body: body(ViewsSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(space.updateViews(c.req.valid("param").list, c.req.valid("json")), 200),
  );
  app.openapi(
    createRoute({
      method: "put",
      path: "/api/guide",
      operationId: "showGuide",
      request: { body: body(GuideSchema) },
      responses: workspaceResponse,
    }),
    (c) => c.json(space.showGuide(c.req.valid("json").shown), 200),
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
    (c) => c.json(space.finishOnboarding(c.req.valid("json").alertsOn), 200),
  );
  app.openapi(
    createRoute({ method: "post", path: "/api/workspace/new-user", operationId: "startAsNewUser", responses: workspaceResponse }),
    (c) => c.json(space.startAsNewUser(), 200),
  );
  app.openapi(
    createRoute({ method: "post", path: "/api/workspace/sample", operationId: "useSampleData", responses: workspaceResponse }),
    (c) => c.json(space.useSampleData(), 200),
  );
  app.openapi(
    createRoute({ method: "post", path: "/api/workspace/previous", operationId: "restorePrevious", responses: workspaceResponse }),
    (c) => c.json(space.restorePrevious(), 200),
  );

  return app;
}

export const openApiInfo = { openapi: "3.1.0", info: { title: "Job match API", version: "0.1.0" } };
