import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  type ErrorComponentProps,
  notFound,
  Outlet,
  redirect,
  type RouterHistory,
  useRouter,
} from "@tanstack/react-router";
import { Alert, AlertAction, AlertDescription, AlertTitle, Button, Skeleton } from "@twoux/ui";
import { z } from "zod";
import type { ListName } from "../api";
import { errorMessage } from "../data/failure";
import { jobsQuery, workspaceQuery } from "../data/queries";
import { listSearchSchema } from "../jobs/list-state";
import { listOf } from "../jobs/model";
import { SetupPage } from "../setup/setup-page";
import { JOB_PATH, LIST_PATH } from "./navigation";
import { AlertsRoute, InsightsRoute, ListRoute, ProfileRoute, QaRoute, Shell } from "./shell";

const rootRoute = createRootRouteWithContext<{ client: QueryClient }>()({ component: Outlet });

const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  validateSearch: z.object({ step: z.number().int().min(1).max(3).catch(1).default(1) }),
  beforeLoad: async ({ context: { client } }) => {
    const { onboarding } = await client.ensureQueryData(workspaceQuery);
    if (!onboarding) throw redirect({ to: "/matches" });
  },
  component: SetupPage,
});

/** Everything behind set-up: the sidebar, the lists and the settings. */
const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "shell",
  beforeLoad: async ({ context: { client } }) => {
    const { onboarding } = await client.ensureQueryData(workspaceQuery);
    if (onboarding) throw redirect({ to: "/setup", search: { step: 1 } });
  },
  loader: ({ context: { client } }) => client.ensureQueryData(jobsQuery),
  component: Shell,
});

const indexRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/matches" });
  },
});

const listRoute = <const Path extends "/matches" | "/tracker">(path: Path) =>
  createRoute({ getParentRoute: () => shellRoute, path, validateSearch: listSearchSchema, component: ListRoute });
const matchesRoute = listRoute("/matches");
const trackerRoute = listRoute("/tracker");

/** A shared link still works after the job was decided on: it opens in the list the job is in now. */
async function openInItsList(client: QueryClient, list: ListName, jobId: string) {
  const { jobs } = await client.ensureQueryData(jobsQuery);
  const job = jobs.find(({ id }) => id === jobId);
  if (!job) throw redirect({ to: LIST_PATH[list] });
  const actual = listOf(job);
  if (actual !== list) throw redirect({ to: JOB_PATH[actual], params: { jobId } });
}
const matchRoute = createRoute({
  getParentRoute: () => matchesRoute,
  path: "$jobId",
  // Only when the page opens. While someone works through the list, deciding on a job already opens the next one.
  beforeLoad: ({ context: { client }, params, cause }) => (cause === "enter" ? openInItsList(client, "matches", params.jobId) : undefined),
});
const trackedRoute = createRoute({
  getParentRoute: () => trackerRoute,
  path: "$jobId",
  beforeLoad: ({ context: { client }, params, cause }) => (cause === "enter" ? openInItsList(client, "tracker", params.jobId) : undefined),
});

/** Only on servers started with the QA tools. */
const qaRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/qa",
  beforeLoad: async ({ context: { client } }) => {
    const { qaTools } = await client.ensureQueryData(workspaceQuery);
    if (!qaTools) throw notFound();
  },
  component: QaRoute,
});

const routeTree = rootRoute.addChildren([
  setupRoute,
  shellRoute.addChildren([
    indexRoute,
    matchesRoute.addChildren([matchRoute]),
    trackerRoute.addChildren([trackedRoute]),
    createRoute({ getParentRoute: () => shellRoute, path: "/insights", component: InsightsRoute }),
    createRoute({ getParentRoute: () => shellRoute, path: "/profile", component: ProfileRoute }),
    createRoute({ getParentRoute: () => shellRoute, path: "/alerts", component: AlertsRoute }),
    qaRoute,
  ]),
]);

function Loading() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-group p-page">
      <Skeleton className="h-6" />
      <Skeleton className="h-48" />
    </div>
  );
}

function LoadError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="p-page">
      <Alert variant="destructive">
        <AlertTitle>Your jobs didn't load</AlertTitle>
        <AlertDescription>{errorMessage(error)}</AlertDescription>
        <AlertAction>
          <Button variant="outline" size="xs" onClick={() => void router.invalidate()}>
            Try again
          </Button>
        </AlertAction>
      </Alert>
    </main>
  );
}

function NotFound() {
  const router = useRouter();
  return (
    <main className="p-page">
      <Alert>
        <AlertTitle>There is no page here</AlertTitle>
        <AlertDescription>The link may be old or cut short.</AlertDescription>
        <AlertAction>
          <Button variant="outline" size="xs" onClick={() => void router.navigate({ to: "/matches" })}>
            Open matches
          </Button>
        </AlertAction>
      </Alert>
    </main>
  );
}

export const createAppRouter = (client: QueryClient, history?: RouterHistory) =>
  createRouter({
    routeTree,
    context: { client },
    defaultPendingComponent: Loading,
    defaultErrorComponent: LoadError,
    defaultNotFoundComponent: NotFound,
    ...(history && { history }),
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
