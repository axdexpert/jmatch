import type { Job, ListName, Reason, Sort, Status, Verdict, View } from "../api";

export type { Job, ListName, Sort, Status, View, Views } from "../api";
export type Filters = View["filters"];

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const STATUS: Record<Status, string> = {
  new: "New",
  saved: "Saved",
  opened: "Applied?",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  skipped: "Not applying",
};
/** In the order an application moves through them. */
export const STATUSES = Object.keys(STATUS) as Status[];
export const STATUS_OPTIONS = STATUSES.map((status): [Status, string] => [
  status,
  status === "opened" ? "Opened, not confirmed" : STATUS[status],
]);
export const VERDICT: Record<Verdict, string> = { apply: "Apply", maybe: "Worth a look", skip: "Skip" };
export const SETUP = { remote: "Remote", hybrid: "Hybrid", site: "On site", unknown: "Not stated" };
export const REASON: Record<Reason, string> = {
  skills: "My skills",
  level: "The level",
  pay: "The pay",
  place: "The place or set-up",
  company: "The company",
  other: "Something else",
};
/** Where the person disagreed with the assistant, if they still do. */
export function overruleOf(job: Job) {
  const last = job.overrules.at(-1);
  return last?.verdict ? { ...last, verdict: last.verdict } : null;
}
/** The advice that counts: the person's when they disagreed, otherwise the assistant's. */
export const adviceOf = (job: Job): Verdict => overruleOf(job)?.verdict ?? job.verdict;
/** What the score is made of, and the most each part can add. */
export const SCORE_PARTS: { key: keyof Job["parts"]; label: string; max: number }[] = [
  { key: "skills", label: "Skills", max: 40 },
  { key: "level", label: "Level", max: 25 },
  { key: "prefs", label: "What you want", max: 20 },
  { key: "place", label: "Place and set-up", max: 15 },
];

const OPEN: Status[] = ["new", "saved", "opened"];
/** Matches holds the jobs still waiting for a decision. The tracker holds the rest. */
export const isOpen = (job: Job) => OPEN.includes(job.status);
/** Not decided on, and not waiting for an answer to "Did you apply?". */
export const isUndecided = (job: Job) => job.status === "new" || job.status === "saved";
export const listOf = (job: Job): ListName => (isOpen(job) ? "matches" : "tracker");
export const LIST_STATUSES: Record<ListName, Status[]> = { matches: OPEN, tracker: STATUSES.filter((status) => !OPEN.includes(status)) };
/** The link to the company's page: a way to apply until the job is decided, then only the posting. */
export const postingLabel = (job: Job) => (isOpen(job) ? "Apply" : "Open posting");

export type Group = { id: "all" | "apply" | "confirm" | "maybe" | "skip"; label: string; jobs: Job[] };

/** Matches, in the order a person should take them. */
export function groupMatches(jobs: Job[]): Group[] {
  const open = jobs.filter(isOpen).sort((a, b) => b.score - a.score);
  const advised = (verdict: Verdict) => open.filter((job) => job.status !== "opened" && adviceOf(job) === verdict);
  const groups: Group[] = [
    { id: "apply", label: VERDICT.apply, jobs: advised("apply") },
    { id: "confirm", label: "Did you apply?", jobs: open.filter((job) => job.status === "opened") },
    { id: "maybe", label: VERDICT.maybe, jobs: advised("maybe") },
    { id: "skip", label: VERDICT.skip, jobs: advised("skip") },
  ];
  return groups.filter((group) => group.jobs.length > 0);
}

function setupOf({ location }: Job): keyof typeof SETUP {
  if (/remote/i.test(location)) return "remote";
  if (/hybrid/i.test(location)) return "hybrid";
  return /on.?site/i.test(location) ? "site" : "unknown";
}
const FILTER_VALUE: Record<string, (job: Job) => string> = {
  status: (job) => job.status,
  advice: adviceOf,
  resume: (job) => (job.resume ? "yes" : "no"),
  setup: setupOf,
};
export const filterValue = (job: Job, field: string) => FILTER_VALUE[field]?.(job) ?? "";
/** Every value a filter can have. Anything else in a link is ignored. */
export const FILTER_VALUES: Record<string, string[]> = {
  status: STATUSES,
  advice: Object.keys(VERDICT),
  setup: Object.keys(SETUP),
  resume: ["yes", "no"],
};
/** `skip` leaves one filter out, to count what each of its values would show. */
export const matchesFilters = (job: Job, filters: Filters, skip?: string) =>
  Object.entries(filters).every(([key, values]) => key === skip || values.length === 0 || values.includes(filterValue(job, key)));
export const matchesSearch = (job: Job, query: string) =>
  `${job.title} ${job.company} ${job.location} ${job.notes}`.toLowerCase().includes(query.trim().toLowerCase());

/** What each column sorts by, and which way it goes first: numbers and dates from the top, names from A. */
const COLUMNS: Record<string, { value: (job: Job) => string | number | null; first: Sort["dir"] }> = {
  score: { value: (job) => job.score, first: "desc" },
  title: { value: (job) => job.title, first: "asc" },
  company: { value: (job) => job.company, first: "asc" },
  place: { value: (job) => job.location || null, first: "asc" },
  status: { value: (job) => STATUSES.indexOf(job.status), first: "asc" },
  applied: { value: (job) => job.appliedAt, first: "desc" },
  found: { value: (job) => job.addedAt, first: "desc" },
  pay: { value: (job) => Number(job.pay.match(/\d[\d.,]*/)?.[0].replace(/\D/g, "")) || null, first: "desc" },
};
export const isColumn = (by: string) => Object.hasOwn(COLUMNS, by);

/** A click sorts, the next one turns it round, the third goes back to the list's own order. */
export function nextSort(now: Sort | null, by: string): Sort | null {
  const first = COLUMNS[by]?.first ?? "asc";
  if (now?.by !== by) return { by, dir: first };
  return now.dir === first ? { by, dir: now.dir === "asc" ? "desc" : "asc" } : null;
}

/** Jobs without a value stay last in both directions. */
export function sortJobs(jobs: Job[], sort: Sort | null): Job[] {
  const column = sort && COLUMNS[sort.by];
  if (!column) return jobs;
  return [...jobs].sort((a, b) => {
    const [x, y] = [column.value(a), column.value(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y)) * (sort.dir === "asc" ? 1 : -1);
  });
}

/** These views always mean the same thing, so they can't be renamed, changed or deleted. */
export const isFixedView = (id: string) => id === "all" || id === "active";
