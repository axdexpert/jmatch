import { type QueryClient, queryOptions, useMutationState, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import type { Change, Job, JobList, JobPatch, Status, Workspace } from "../api";
import { getWorkspaceOptions, listJobsOptions } from "../api/@tanstack/react-query.gen";
import { listJobs } from "../api/sdk.gen";
import { applyChange, type JobCache, mergeList } from "./merge";

const WORKING_MS = 400;
const jobsKey = listJobsOptions().queryKey;

export const jobsQuery = queryOptions({
  queryKey: jobsKey,
  queryFn: async ({ client, signal }): Promise<JobCache> => {
    const { data } = await listJobs({ signal, throwOnError: true });
    // Read after the fetch: a change can have arrived while it ran.
    return mergeList(client.getQueryData<JobCache>(jobsKey), data);
  },
  staleTime: Number.POSITIVE_INFINITY,
  // Another tab can have changed things.
  refetchOnWindowFocus: "always",
  // Searching and tailoring finish on the server, so the list is asked for again until they do.
  refetchInterval: ({ state: { data } }) => (data && (data.search.running || data.jobs.some((job) => job.tailoring)) ? WORKING_MS : false),
});

export const workspaceQuery = queryOptions({
  ...getWorkspaceOptions(),
  staleTime: Number.POSITIVE_INFINITY,
  refetchOnWindowFocus: "always",
});

export const saveWorkspace = (client: QueryClient, workspace: Workspace) => client.setQueryData(workspaceQuery.queryKey, workspace);
export const saveChange = (client: QueryClient, change: Change) =>
  client.setQueryData<JobCache>(jobsKey, (cache) => cache && applyChange(cache, change));
export const saveList = (client: QueryClient, list: JobList) => client.setQueryData<JobCache>(jobsKey, (cache) => mergeList(cache, list));

/** Shows an edit before it is sent. The job keeps its version, so the server's answer replaces it. */
export const showEdit = (client: QueryClient, id: string, { notes, lines }: JobPatch) =>
  client.setQueryData<JobCache>(jobsKey, (cache) => {
    if (!cache) return cache;
    const edits = new Map(lines?.map((line) => [line.id, line]));
    const edit = (job: Job): Job => ({
      ...job,
      notes: notes ?? job.notes,
      ...(job.resume && { resume: { ...job.resume, lines: job.resume.lines.map((line) => ({ ...line, ...edits.get(line.id) })) } }),
    });
    return { ...cache, jobs: cache.jobs.map((job) => (job.id === id ? edit(job) : job)) };
  });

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
  return { ...query, jobs, search: query.data?.search ?? { running: false, found: [] } };
}

export const useWorkspace = () => useSuspenseQuery(workspaceQuery).data;
