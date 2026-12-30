import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import type { FilterFieldDef } from "@twoux/ui";
import { useState } from "react";
import type { ListName } from "../api";
import { useSettingsActions } from "../data/actions";
import { useJobs, useWorkspace } from "../data/queries";
import { type ListSearch, type ListState, type PanelTab, readList, writeList } from "../jobs/list-state";
import {
  type Filters,
  filterValue,
  type Group,
  groupMatches,
  isOpen,
  type Job,
  LIST_STATUSES,
  matchesFilters,
  matchesSearch,
  SETUP,
  sortJobs,
  STATUS,
  VERDICT,
  type View,
  type Views,
} from "../jobs/model";
import { JOB_PATH, LIST_PATH } from "./navigation";

const lastChange = (job: Job) => job.history.at(-1)?.at ?? job.addedAt;

/** On the board, next and previous go down a column before they go to the next one. */
const byColumn = (jobs: Job[], board: boolean) =>
  board ? [...jobs].sort((a, b) => LIST_STATUSES.tracker.indexOf(a.status) - LIST_STATUSES.tracker.indexOf(b.status)) : jobs;

function fieldsFor(list: ListName, found: Job[], filters: Filters): FilterFieldDef[] {
  // Each value says how many jobs it would show together with the other filters.
  // Counted in one pass for each filter: this runs again with every score that comes in.
  const options = (field: string, values: [string, string][]) => {
    const counts = new Map<string, number>();
    for (const job of found) {
      if (!matchesFilters(job, filters, field)) continue;
      const value = filterValue(job, field);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return values.map(([value, label]) => ({ value, label, count: counts.get(value) ?? 0 }));
  };
  return [
    {
      id: "status",
      label: "Status",
      valueNoun: { one: "status", many: "statuses" },
      options: options(
        "status",
        LIST_STATUSES[list].map((status) => [status, STATUS[status]]),
      ),
    },
    { id: "advice", label: "Advice", valueNoun: { one: "advice", many: "advice" }, options: options("advice", Object.entries(VERDICT)) },
    { id: "setup", label: "Work set-up", valueNoun: { one: "set-up", many: "set-ups" }, options: options("setup", Object.entries(SETUP)) },
    {
      id: "resume",
      label: "Tailored resume",
      valueNoun: { one: "answer", many: "answers" },
      options: options("resume", [
        ["yes", "Ready"],
        ["no", "Not tailored"],
      ]),
    },
  ];
}

/**
 * The list on screen: which jobs it shows and in what order, read from the address,
 * and every way to change that, written back to it.
 */
export function useList(name: ListName) {
  const { jobs } = useJobs();
  const { views } = useWorkspace();
  const { saveViews } = useSettingsActions();
  const search: ListSearch = useSearch({ strict: false });
  const { jobId } = useParams({ strict: false });
  const navigate = useNavigate();
  const [checked, setChecked] = useState<string[]>([]);

  const state = readList(search, views[name]);
  const all = jobs.filter((job) => isOpen(job) === (name === "matches"));
  const found = all.filter((job) => matchesSearch(job, state.query));
  // Tailoring the open job, or changing its advice, can take it out of a filter. It stays until it is closed, so the result is seen.
  const visible = found.filter(
    (job) =>
      matchesFilters(job, state.filters) ||
      (job.id === jobId && ["resume", "advice"].some((field) => matchesFilters(job, state.filters, field))),
  );
  const groups: Group[] =
    name === "tracker"
      ? [
          {
            id: "all",
            label: "",
            jobs: byColumn(
              sortJobs(
                [...visible].sort((a, b) => lastChange(b) - lastChange(a)),
                state.sort,
              ),
              state.board,
            ),
          },
        ]
      : groupMatches(visible).map((group) => ({ ...group, jobs: sortJobs(group.jobs, state.sort) }));
  const shown = groups.flatMap((group) => group.jobs);
  const job = shown.find(({ id }) => id === jobId);
  const shownIds = new Set(shown.map(({ id }) => id));

  const goTo = (next: ListSearch, replace: boolean) => void navigate({ to: LIST_PATH[name], search: next, replace });
  // Changing what the list shows drops the open job and the selection, so an action never touches a job that is out of sight.
  const show = (patch: Partial<ListState>) => {
    setChecked([]);
    goTo(writeList({ ...state, ...patch }), false);
  };
  const open = (id: string, tab: PanelTab | undefined = job && search.tab) => {
    setChecked([]);
    // Going from job to job is one visit, so Back closes the panel.
    void navigate({
      to: JOB_PATH[name],
      params: { jobId: id },
      search: { ...writeList(state), ...(tab && { tab }) },
      replace: job !== undefined,
    });
  };
  const close = () => goTo(writeList(state), true);

  return {
    name,
    state,
    views: views[name],
    fields: fieldsFor(name, found, state.filters),
    /** Every job in the list, those matching the search, and those on screen. */
    all,
    found,
    shown,
    groups,
    job,
    tab: search.tab ?? "fit",
    /** The state to come back to. */
    search: writeList(state),
    checked: checked.filter((id) => shownIds.has(id)),
    // The panel and the selection never compete for the same keys: starting one ends the other.
    check: (ids: string[]) => {
      setChecked(ids);
      if (ids.length > 0 && job) close();
    },
    open,
    close,
    openTab: (tab: PanelTab) => job && open(job.id, tab),
    setQuery: (query: string) => {
      setChecked([]);
      goTo(writeList({ ...state, query }), true);
    },
    setFilters: (filters: Filters) => show({ filters }),
    setSort: (sort: ListState["sort"]) =>
      void navigate({ to: ".", search: { ...writeList({ ...state, sort }), ...(search.tab && { tab: search.tab }) }, replace: true }),
    setBoard: (board: boolean) => show({ board }),
    showAll: () => show({ filters: {}, query: "" }),
    openView: (view: View, changes?: Pick<ListState, "filters" | "sort">) =>
      show({ view, filters: view.filters, sort: view.sort, ...changes }),
    saveViews: (next: Views) => {
      // Names the open view in the address first, so a new default doesn't move an open list.
      if (search.view === undefined && next.views.some(({ id }) => id === state.view.id)) goTo(writeList(state), true);
      saveViews(name, next);
    },
    neighbour: (id: string) => {
      const index = shown.findIndex((other) => other.id === id);
      return (shown[index + 1] ?? shown[index - 1])?.id;
    },
  };
}
export type List = ReturnType<typeof useList>;
