import { EventLog } from "./events.ts";
import { BLANK_PROFILE, JOBS, LATER, PAST, PASTED, PROFILE, RESUME, type Sample, toJob, VIEWS } from "./sample.ts";
import type {
  Change,
  Example,
  Job,
  JobList,
  JobPatch,
  ListName,
  Posting,
  Profile,
  ProfilePatch,
  SearchUpdate,
  Status,
  Views,
  Workspace,
} from "./schema.ts";
import { manyPostings } from "./sample-many.ts";
import { tailorResume } from "./tailor.ts";

export class NotFoundError extends Error {}

type Space = {
  profile: Profile;
  views: { matches: Views; tracker: Views };
  onboarding: boolean;
  guide: boolean;
  jobs: Map<string, Job>;
  search: JobList["search"];
};
/** What the server knows besides the jobs. */
type Settings = Omit<Workspace, "qaTools">;
type Undo = { type: "status"; before: Pick<Job, "id" | "status" | "appliedAt" | "history">[] } | { type: "remove"; jobs: Job[] };

const MAX_UNDO = 50;
const PROGRESS_MS = 250;
const IDLE: JobList["search"] = { running: false, done: 0, total: 0, found: [] };

/**
 * Everything one person has. Searching, scoring and tailoring are scripted, but they take time
 * and report progress as the real ones would. Kept in memory: a restart starts again.
 */
export class JobWorkspace {
  /** What happened, for every open page. */
  readonly events = new EventLog();
  readonly #delayMs: number;
  #space: Space;
  #previous: Space | null = null;
  #version = 0;
  #nextId = 1;
  readonly #undo = new Map<string, Undo>();

  constructor({ delayMs = 1800 }: { delayMs?: number } = {}) {
    this.#delayMs = delayMs;
    this.#space = this.#newUser();
  }

  workspace(): Settings {
    const { profile, views, onboarding, guide } = this.#space;
    return { profile, views, onboarding, guide, hasPrevious: this.#previous !== null };
  }

  list(): JobList {
    return { version: this.#version, jobs: [...this.#space.jobs.values()], search: this.#space.search };
  }

  // Jobs

  decide(ids: string[], status: Status): Change {
    const jobs = this.#find(ids).filter((job) => job.status !== status);
    if (jobs.length === 0) return this.#change(null, []);
    const now = Date.now();
    const undo = this.#remember({
      type: "status",
      before: jobs.map(({ id, status, appliedAt, history }) => ({ id, status, appliedAt, history })),
    });
    return this.#change(
      undo,
      jobs.map((job) =>
        this.#save({
          ...job,
          status,
          appliedAt: status === "applied" ? (job.appliedAt ?? now) : job.appliedAt,
          history: [...job.history, { status, at: now }],
        }),
      ),
    );
  }

  remove(ids: string[]): Change {
    const jobs = this.#find(ids);
    for (const { id } of jobs) this.#space.jobs.delete(id);
    this.#version++;
    return this.#change(
      this.#remember({ type: "remove", jobs }),
      [],
      jobs.map(({ id }) => id),
    );
  }

  /** Puts back only what the change touched, so notes written since then stay. */
  undo(changeId: string): Change {
    const undo = this.#undo.get(changeId);
    if (!undo) throw new NotFoundError("That can't be undone any more.");
    this.#undo.delete(changeId);
    if (undo.type === "remove")
      return this.#change(
        null,
        undo.jobs.map((job) => this.#save({ ...job, tailoring: false })),
      );
    const restored = undo.before.flatMap((before) => {
      const job = this.#space.jobs.get(before.id);
      return job ? [this.#save({ ...job, ...before })] : [];
    });
    return this.#change(null, restored);
  }

  edit(id: string, { notes, lines }: JobPatch): Change {
    const [job] = this.#find([id]);
    if (!job) return this.#change(null, []);
    const edits = new Map(lines?.map((line) => [line.id, line]));
    const resume = job.resume && { ...job.resume, lines: job.resume.lines.map((line) => ({ ...line, ...edits.get(line.id) })) };
    return this.#change(null, [this.#save({ ...job, notes: notes ?? job.notes, ...(resume && { resume }) })]);
  }

  /** Starts writing and returns at once. Each job says `tailoring` until its resume is there. */
  tailor(ids: string[]): Change {
    const jobs = this.#find(ids).filter((job) => !job.tailoring);
    const started = jobs.map((job) => this.#save({ ...job, tailoring: true }));
    this.#later((space) => {
      for (const { id } of started) {
        const job = space.jobs.get(id);
        if (job?.tailoring) this.#change(null, [this.#save({ ...job, tailoring: false, resume: tailorResume(job) })]);
      }
    });
    return this.#change(null, started);
  }

  /** Starts a search and returns at once. The first one finds the open sample jobs, the next one the later ones. */
  search(): SearchUpdate {
    const { jobs } = this.#space;
    const postings = jobs.size === 0 ? JOBS.slice(0, 5).map(({ history: _, ...job }): Sample => ({ ...job, ago: 0 })) : LATER;
    const fresh = postings.filter(({ id }) => !jobs.has(id));
    // Finding them takes half the time, then they are scored one by one.
    return this.#score(fresh, (i) => this.#delayMs * (0.5 + (0.5 * (i + 1)) / fresh.length));
  }

  /** A search that finds as much as you like, to see how the page copes. */
  searchMany(count: number, perSecond: number): SearchUpdate {
    const batch = this.#nextId++;
    return this.#score(manyPostings(count, `q${batch}`), (i) => ((i + 1) * 1000) / perSecond);
  }

  /** Scores postings one by one and tells every page about each. `dueMs` says when each score is ready. */
  #score(postings: Sample[], dueMs: (index: number) => number): SearchUpdate {
    if (this.#space.search.running) return { version: this.#version, search: this.#space.search };
    const start = Date.now();
    const found: string[] = [];
    let told = start;
    const step = (space: Space) => {
      const now = Date.now();
      for (let next = postings[found.length]; next && dueMs(found.length) <= now - start; next = postings[found.length]) {
        found.push(next.id);
        this.#change(null, [this.#save(toJob(next))]);
      }
      if (found.length === postings.length)
        return void this.#setSearch(space, { running: false, done: found.length, total: found.length, found });
      if (now - told >= PROGRESS_MS) {
        told = now;
        this.#setSearch(space, { running: true, done: found.length, total: postings.length, found: [] });
      }
      this.#later(step, dueMs(found.length) - (now - start));
    };
    this.#later(step, postings.length > 0 ? dueMs(0) : this.#delayMs);
    return this.#setSearch(this.#space, { running: true, done: 0, total: postings.length, found: [] });
  }

  #setSearch(space: Space, search: JobList["search"]): SearchUpdate {
    space.search = search;
    const update = { version: ++this.#version, search };
    this.events.publish({ type: "search.changed", ...update });
    return update;
  }

  /** Scores a posting someone pasted. Closing the dialog cancels the request, and then nothing is added. */
  async score({ posting, url, applied }: Posting, signal?: AbortSignal): Promise<Change> {
    const space = this.#space;
    await new Promise((resolve) => setTimeout(resolve, this.#delayMs * 0.66));
    if (signal?.aborted || space !== this.#space) return this.#change(null, []);
    const title = posting.split("\n")[0]?.trim().slice(0, 90) || "Untitled job";
    const job = toJob({ ...PASTED, id: `p${this.#nextId++}`, title, description: posting, ...(applied && { history: [["applied", 0]] }) });
    return this.#change(null, [this.#save({ ...job, url: /^https?:\/\//.test(url) ? url : "" })]);
  }

  // Settings

  updateProfile(patch: ProfilePatch): Settings {
    this.#space.profile = { ...this.#space.profile, ...patch };
    return this.workspace();
  }

  updateViews(list: ListName, views: Views): Settings {
    this.#space.views = { ...this.#space.views, [list]: views };
    return this.workspace();
  }

  showGuide(shown: boolean): Settings {
    this.#space.guide = shown;
    return this.workspace();
  }

  finishOnboarding(alertsOn: boolean): Settings {
    this.#space.profile = { ...this.#space.profile, alertsOn };
    this.#space.onboarding = false;
    this.#space.guide = true;
    this.search();
    this.events.publish({ type: "resync" });
    return this.workspace();
  }

  example(): Example {
    return { resume: RESUME, jobs: JOBS.slice(0, 2).map((job) => ({ ...toJob({ ...job, ago: 0 }), version: 0 })) };
  }

  // Whole workspaces

  startAsNewUser(): Settings {
    return this.#swap(this.#newUser(), this.#space);
  }

  useSampleData(): Settings {
    // Leaving set-up for the sample is not something to go back to.
    return this.#swap(this.#sample(), this.#space.onboarding ? null : this.#space);
  }

  restorePrevious(): Settings {
    if (!this.#previous) throw new NotFoundError("There is nothing to go back to.");
    return this.#swap(this.#previous, null);
  }

  #swap(space: Space, previous: Space | null): Settings {
    this.#undo.clear();
    this.#previous = previous;
    this.#space = space;
    // Timers belong to the workspace they started in, so work they never finished is over.
    space.search = IDLE;
    // New versions for every job, so nothing cached from the other workspace counts as newer.
    for (const job of space.jobs.values()) this.#save({ ...job, tailoring: false });
    this.#version++;
    this.events.publish({ type: "resync" });
    return this.workspace();
  }

  #newUser(): Space {
    return { profile: BLANK_PROFILE, views: VIEWS, onboarding: true, guide: false, jobs: new Map(), search: IDLE };
  }

  #sample(): Space {
    const jobs = [...JOBS, ...PAST].map((sample): [string, Job] => [sample.id, { ...toJob(sample), version: 0 }]);
    return { profile: PROFILE, views: VIEWS, onboarding: false, guide: false, jobs: new Map(jobs), search: IDLE };
  }

  #save(job: Omit<Job, "version">): Job {
    const saved: Job = { ...job, version: ++this.#version };
    this.#space.jobs.set(saved.id, saved);
    return saved;
  }

  #find(ids: string[]): Job[] {
    return ids.map((id) => {
      const job = this.#space.jobs.get(id);
      if (!job) throw new NotFoundError("That job is no longer here.");
      return job;
    });
  }

  /** Answers the request, and tells every other page the same. */
  #change(id: string | null, jobs: Job[], removed: string[] = []): Change {
    const change = { version: this.#version, jobs, removed };
    if (jobs.length > 0 || removed.length > 0) this.events.publish({ type: "jobs.changed", ...change });
    return { id, ...change };
  }

  #remember(undo: Undo): string {
    const id = `c${this.#nextId++}`;
    this.#undo.set(id, undo);
    const [oldest] = this.#undo.keys();
    if (oldest && this.#undo.size > MAX_UNDO) this.#undo.delete(oldest);
    return id;
  }

  /** Runs after the scripted delay, unless the workspace was swapped meanwhile. */
  #later(run: (space: Space) => void, delayMs = this.#delayMs): void {
    const space = this.#space;
    setTimeout(() => {
      if (space === this.#space) run(space);
    }, delayMs);
  }
}
