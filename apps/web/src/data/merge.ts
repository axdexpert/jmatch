import type { Change, Job, JobList, SearchUpdate } from "../api";

export type JobCache = JobList & {
  /** The version at which each removed job went, so a late answer can't bring one back. */
  removed: Record<string, number>;
  /** The version the search is at. It moves between two lists, as jobs do. */
  searchVersion: number;
};
export type Changed = Pick<Change, "version" | "jobs" | "removed">;

/**
 * Jobs reach the cache from fetches, from the answers to changes and from the live connection, in any order.
 * These rules decide what wins: the newer version of a job, the newer search, and the newer list.
 */

export function applyChange(cache: JobCache, change: Changed): JobCache {
  const at = new Map(cache.jobs.map((job, index) => [job.id, index]));
  const jobs = [...cache.jobs];
  const removed = { ...cache.removed };
  const gone = new Set<string>();
  let changed = false;

  for (const id of change.removed) {
    if (change.version <= (removed[id] ?? 0)) continue;
    changed = true;
    removed[id] = change.version;
    const index = at.get(id);
    const job = index === undefined ? undefined : jobs[index];
    if (job && job.version <= change.version) gone.add(id);
  }
  for (const job of change.jobs) {
    const index = at.get(job.id);
    const known = index === undefined ? undefined : jobs[index];
    if (index !== undefined && known) {
      if (job.version <= known.version) continue;
      jobs[index] = job;
      gone.delete(job.id);
    } else {
      // Older than the list and missing from it means it was removed.
      if (job.version <= cache.version || job.version <= (removed[job.id] ?? 0)) continue;
      at.set(job.id, jobs.push(job) - 1);
    }
    changed = true;
  }
  // The same news often comes twice, as an answer and over the live connection. The second time nothing is drawn again.
  if (!changed) return cache;
  return { ...cache, jobs: gone.size > 0 ? jobs.filter(({ id }) => !gone.has(id)) : jobs, removed };
}

export const applySearch = (cache: JobCache, { version, search }: SearchUpdate): JobCache =>
  version > cache.searchVersion ? { ...cache, search, searchVersion: version } : cache;

/** A whole list arrived: take it, but keep changes made after it. */
export function mergeList(current: JobCache | undefined, incoming: JobList): JobCache {
  const fresh: JobCache = { ...incoming, removed: {}, searchVersion: incoming.version };
  if (!current) return fresh;
  if (incoming.version < current.version) return current;
  const removed = Object.fromEntries(Object.entries(current.removed).filter(([, version]) => version > incoming.version));
  const base: JobCache = { ...fresh, jobs: incoming.jobs.filter((job) => !(job.id in removed)), removed };
  const newer: Job[] = current.jobs.filter((job) => job.version > incoming.version);
  return applySearch(applyChange(base, { version: incoming.version, jobs: newer, removed: [] }), {
    version: current.searchVersion,
    search: current.search,
  });
}
