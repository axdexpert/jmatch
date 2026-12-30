import { toast } from "@twoux/ui";
import { useEffect, useRef } from "react";
import { useJobs, useWorkspace } from "../data/queries";
import { matchesFilters, matchesSearch, plural } from "../jobs/model";
import type { List } from "./use-list";

/** Says when work on the server is done. It compares what is there now with what was there before, so it doesn't matter who started it. */
export function useNews(matches: Pick<List, "name" | "state" | "showAll">): void {
  const { jobs, search } = useJobs();
  const { live } = useWorkspace();
  const before = useRef<{ searching: boolean; tailoring: string[] }>({ searching: false, tailoring: [] });

  useEffect(() => {
    const { searching, tailoring } = before.current;
    before.current = { searching: search.running, tailoring: jobs.filter((job) => job.tailoring).map((job) => job.id) };

    if (searching && !search.running) {
      const ids = new Set(search.found);
      const found = jobs.filter((job) => ids.has(job.id));
      const { filters, query } = matches.state;
      const hidden =
        matches.name === "matches" ? found.filter((job) => !matchesFilters(job, filters) || !matchesSearch(job, query)).length : 0;
      if (search.problem)
        toast.error(found.length > 0 ? `${plural(found.length, "job")} scored, then something went wrong` : "The search didn’t finish", {
          description: search.problem,
        });
      else if (found.length === 0) toast("No new jobs since the last check");
      else if (found.length === jobs.length)
        toast.success(`${plural(found.length, "job")} scored`, {
          description: live ? undefined : "In this demo, these are the same sample jobs whatever you answer.",
        });
      else
        toast.success(
          `${plural(found.length, "new job")} scored`,
          hidden > 0
            ? { description: `${hidden} hidden by your search or filters.`, action: { label: "Show all", onClick: matches.showAll } }
            : undefined,
        );
    }

    const written = jobs.filter((job) => tailoring.includes(job.id) && !job.tailoring);
    const failed = written.filter((job) => job.problem);
    if (failed.length > 0)
      toast.error(failed.length === 1 ? `Resume for ${failed[0]?.company} not written` : `${failed.length} resumes not written`, {
        description: failed[0]?.problem,
      });
    const ready = written.filter((job) => job.resume && !job.problem);
    if (ready.length > 0)
      toast.success(
        ready.length === 1
          ? `Resume for ${ready[0]?.company} ready`
          : `${ready.length} resumes ready. Open a job to check its flagged lines.`,
      );
  });
}
