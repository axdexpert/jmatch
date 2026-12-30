import { z } from "zod";
import type { Sort, View, Views } from "../api";
import { FILTER_VALUES, type Filters, isColumn } from "./model";

export const PANEL_TABS = ["fit", "post", "resume", "tracking"] as const;
export type PanelTab = (typeof PANEL_TABS)[number];

/**
 * A list's state as it is written in the URL, so a link opens the same list and a reload changes nothing.
 * `filters` and `sort` are only there when they differ from the view: filters=advice.apply.maybe_setup.remote, sort=score.desc.
 */
export const listSearchSchema = z.object({
  view: z.string().optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  filters: z.string().optional().catch(undefined),
  sort: z.string().optional().catch(undefined),
  /** Only the tracker has a board. */
  layout: z.enum(["board"]).optional().catch(undefined),
  /** The open job's tab. */
  tab: z.enum(PANEL_TABS).optional().catch(undefined),
});
export type ListSearch = z.infer<typeof listSearchSchema>;
export type ListState = { view: View; filters: Filters; sort: Sort | null; query: string; board: boolean };

const NONE = "none";

function writeFilters(filters: Filters): string {
  const used = Object.entries(filters).filter(([, values]) => values.length > 0);
  return (
    used
      .map(([key, values]) => [key, ...[...values].sort()].join("."))
      .sort()
      .join("_") || NONE
  );
}
function readFilters(text: string): Filters {
  const filters: Filters = {};
  for (const part of text.split("_")) {
    const [key = "", ...values] = part.split(".");
    const known = values.filter((value) => FILTER_VALUES[key]?.includes(value));
    if (known.length > 0) filters[key] = known;
  }
  return filters;
}
const writeSort = (sort: Sort | null) => (sort ? `${sort.by}.${sort.dir}` : NONE);
function readSort(text: string): Sort | null {
  const [by = "", dir] = text.split(".");
  return isColumn(by) && (dir === "asc" || dir === "desc") ? { by, dir } : null;
}

export const sameFilters = (a: Filters, b: Filters) => writeFilters(a) === writeFilters(b);
export const sameSort = (a: Sort | null, b: Sort | null) => writeSort(a) === writeSort(b);

export function readList(search: ListSearch, { views, defaultId }: Views): ListState {
  const find = (id?: string) => views.find((view) => view.id === id);
  const view = find(search.view) ?? find(defaultId) ?? views[0];
  if (!view) throw new Error("A list always has at least one view.");
  return {
    view,
    filters: search.filters === undefined ? view.filters : readFilters(search.filters),
    sort: search.sort === undefined ? view.sort : readSort(search.sort),
    query: search.q ?? "",
    board: search.layout === "board",
  };
}

/** The view is always written, so changing the default view doesn't change what an open list shows. */
export function writeList({ view, filters, sort, query, board }: ListState): ListSearch {
  return {
    view: view.id,
    ...(board && { layout: "board" as const }),
    ...(query && { q: query }),
    ...(!sameFilters(filters, view.filters) && { filters: writeFilters(filters) }),
    ...(!sameSort(sort, view.sort) && { sort: writeSort(sort) }),
  };
}
