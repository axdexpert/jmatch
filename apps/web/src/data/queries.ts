import { type QueryClient, queryOptions, useMutationState, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import type { Change, Job, JobPatch, SearchUpdate, Status, Workspace } from "../api";
import { getWorkspaceOptions, listJobsOptions } from "../api/@tanstack/react-query.gen";
import { listJobs } from "../api/sdk.gen";
import { applyChange, applySearch, type JobCache, mergeList } from "./merge";

const jobsKey = listJobsOptions().queryKey;

export const jobsQuery = queryOptions({
  queryKey: jobsKey,
  queryFn: async ({ client, signal }): Promise<JobCache> => {
    const { data } = await listJobs({ signal, throwOnError: true });
    // Read after the fetch: a change can have arrived while it ran.
    return mergeList(client.getQueryData<JobCache>(jobsKey), data);
  },
  // Never out of date by itself: changes come over the live connection.
  staleTime: Number.POSITIVE_INFINITY,
});

export const workspaceQuery = queryOptions({
  ...getWorkspaceOptions(),
  staleTime: Number.POSITIVE_INFINITY,
  // Settings aren't live. Another tab can have changed them.
  refetchOnWindowFocus: "always",
});

export const saveWorkspace = (client: QueryClient, workspace: Workspace) => client.setQueryData(workspaceQuery.queryKey, workspace);
export const updateJobs = (client: QueryClient, update: (cache: JobCache) => JobCache) =>
  client.setQueryData<JobCache>(jobsKey, (cache) => cache && update(cache));
export const saveChange = (client: QueryClient, change: Change) => updateJobs(client, (cache) => applyChange(cache, change));
export const saveSearch = (client: QueryClient, search: SearchUpdate) => updateJobs(client, (cache) => applySearch(cache, search));

let turn = 0;
let loading: Promise<void> = Promise.resolve();
/**
 * Loads everything again, the jobs first, so the page never shows the old ones in a new workspace.
 * When it is asked for twice at once, both wait for the later one.
 */
export function reload(client: QueryClient): Promise<void> {
  const mine = ++turn;
  loading = (async () => {
    await client.refetchQueries({ queryKey: jobsKey });
    if (mine !== turn) return loading;
    await client.refetchQueries({ queryKey: workspaceQuery.queryKey });
  })();
  return loading;
}

/** Shows an edit before it is sent. The job keeps its version, so the server's answer replaces it. */
export const showEdit = (client: QueryClient, id: string, { notes, lines }: JobPatch) =>
  updateJobs(client, (cache) => {
    const edits = new Map(lines?.map((line) => [line.id, line]));
    const edit = (job: Job): Job => ({
      ...job,
      notes: notes ?? job.notes,
      ...(job.resume && { resume: { ...job.resume, lines: job.resume.lines.map((line) => ({ ...line, ...edits.get(line.id) })) } }),
    });
    return { ...cache, jobs: cache.jobs.map((job) => (job.id === id ? edit(job) : job)) };
  });

const NO_SEARCH: JobCache["search"] = { running: false, done: 0, total: 0, found: [] };
export const DECIDE = ["decide"];
export const REMOVE = ["remove"];

/**
 * The jobs, with decisions and removals the server hasn't confirmed yet already in place.
 * They are drawn from the running mutations, so one that fails needs no rollback: it stops being drawn.
 */
export function useJobs() {
  const query = useQuery(jobsQuery);
  const deciding = useMutationState({
    filters: { mutationKey: DECIDE, status: "pending" },
    select: ({ state }) => ({ ...(state.variables as { body: { ids: string[]; status: Status } }).body, at: state.submittedAt }),
  });
  const removing = useMutationState({
    filters: { mutationKey: REMOVE, status: "pending" },
    select: ({ state }) => (state.variables as { body: { ids: string[] } }).body.ids,
  }).flat();

  let jobs = query.data?.jobs ?? [];
  if (removing.length > 0) jobs = jobs.filter((job) => !removing.includes(job.id));
  for (const { ids, status, at } of deciding) {
    jobs = jobs.map((job) =>
      ids.includes(job.id) ? { ...job, status, appliedAt: status === "applied" ? (job.appliedAt ?? at) : job.appliedAt } : job,
    );
  }
  return { ...query, jobs, search: query.data?.search ?? NO_SEARCH };
}

export const useWorkspace = () => useSuspenseQuery(workspaceQuery).data;
