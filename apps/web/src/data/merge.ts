import type { Change, Job, JobList } from "../api";

/** The job list, plus the version at which each removed job went, so a late answer can't bring one back. */
export type JobCache = JobList & { removed: Record<string, number> };

/**
 * Jobs reach the cache from fetches and from the answers to changes, in any order.
 * These two rules decide what wins: the newer version of a job, and the newer list.
 */

export function applyChange(cache: JobCache, change: Pick<Change, "version" | "jobs" | "removed">): JobCache {
  const incoming = new Map(change.jobs.map((job) => [job.id, job]));
  const gone = new Set(change.removed);
  const known = new Set(cache.jobs.map(({ id }) => id));
  const removed = { ...cache.removed };
  for (const id of gone) removed[id] = Math.max(removed[id] ?? 0, change.version);

  const kept = cache.jobs
    .filter((job) => !(gone.has(job.id) && job.version <= change.version))
    .map((job) => {
      const next = incoming.get(job.id);
      return next && next.version > job.version ? next : job;
    });
  // Older than the list and missing from it means it was removed.
  const added = change.jobs.filter((job) => !known.has(job.id) && job.version > cache.version && job.version > (removed[job.id] ?? 0));
  return { ...cache, jobs: [...kept, ...added], removed };
}

/** A whole list arrived: take it, but keep changes made after it. */
export function mergeList(current: JobCache | undefined, incoming: JobList): JobCache {
  if (!current) return { ...incoming, removed: {} };
  if (incoming.version < current.version) return current;
  const removed = Object.fromEntries(Object.entries(current.removed).filter(([, version]) => version > incoming.version));
  const base: JobCache = { ...incoming, jobs: incoming.jobs.filter((job) => !(job.id in removed)), removed };
  const newer: Job[] = current.jobs.filter((job) => job.version > incoming.version);
  return applyChange(base, { version: incoming.version, jobs: newer, removed: [] });
}
