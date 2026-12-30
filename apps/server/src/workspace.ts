import { EventLog } from "./events.ts";
import { type Found, type Live, LiveProblem } from "./live.ts";
import { BLANK_PROFILE, JOBS, LATER, PAST, PASTED, PROFILE, RESUME, type Sample, toJob, VIEWS } from "./sample.ts";
import type {
  Change,
  Example,
  Job,
  JobList,
  JobPatch,
  ListName,
  NewOverrule,
  Posting,
  Profile,
  ProfilePatch,
  SearchUpdate,
  Status,
  Views,
  Workspace,
} from "./schema.ts";
import { manyPostings } from "./sample-many.ts";
import { checkDraft, tailorResume } from "./tailor.ts";

export class NotFoundError extends Error {}

type Space = {
  profile: Profile;
  views: { matches: Views; tracker: Views };
  onboarding: boolean;
  guide: boolean;
  jobs: Map<string, Job>;
  search: JobList["search"];
  /** Always scripted, so looking around never costs anything. */
  sample: boolean;
  /** Postings already paid for, also those removed since, and those that have no score yet. */
  bought: Set<string>;
  unscored: Found[];
  /** Stops work that is still running when someone leaves this workspace. */
  left: AbortController;
};
/** What the server knows besides the jobs. */
type Settings = Omit<Workspace, "qaTools">;
type Undo =
  | { type: "status"; before: Pick<Job, "id" | "status" | "appliedAt" | "history">[] }
  | { type: "overrule"; before: Pick<Job, "id" | "overrules">[] }
  | { type: "remove"; jobs: Job[] };

const MAX_UNDO = 50;
const PROGRESS_MS = 250;
/** How many postings Claude reads at once. */
const READERS = 4;
const IDLE: JobList["search"] = { running: false, done: 0, total: 0, found: [] };

const EMPTY = () => ({
  views: VIEWS,
  guide: false,
  jobs: new Map<string, Job>(),
  search: IDLE,
  bought: new Set<string>(),
  unscored: [],
  left: new AbortController(),
});
/** What to tell the person. Anything unexpected goes to the log. */
function reason(error: unknown): string {
  if (error instanceof LiveProblem) return error.message;
  console.error(error);
  return "Something went wrong. The server's log says why.";
}

/**
 * Everything one person has. Searching, scoring and tailoring are scripted unless the server is live,
 * but they take time and report progress as the real ones do. Kept in memory: a restart starts again.
 */
export class JobWorkspace {
  /** What happened, for every open page. */
  readonly events = new EventLog();
  readonly #delayMs: number;
  readonly #services: Live | null;
  #space: Space;
  #previous: Space | null = null;
  #version = 0;
  #nextId = 1;
  readonly #undo = new Map<string, Undo>();

  constructor({ delayMs = 1800, live = null }: { delayMs?: number; live?: Live | null } = {}) {
    this.#delayMs = delayMs;
    this.#services = live;
    this.#space = this.#newUser();
  }

  workspace(): Settings {
    const { profile, views, onboarding, guide } = this.#space;
    return { profile, views, onboarding, guide, hasPrevious: this.#previous !== null, live: this.#live !== null };
  }

  /** The real services, when this workspace uses them. */
  get #live(): Live | null {
    return this.#space.sample ? null : this.#services;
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

  /** The assistant's own advice stays on record, so both can be compared with what happened. */
  overrule(id: string, { verdict, reason, note }: NewOverrule): Change {
    const [job] = this.#find([id]);
    if (!job) return this.#change(null, []);
    const last = job.overrules.at(-1);
    // Agreeing with the assistant is not overruling it.
    const next = verdict === job.verdict ? null : verdict;
    if (next === null && !last?.verdict) return this.#change(null, []);
    const undo = this.#remember({ type: "overrule", before: [{ id, overrules: job.overrules }] });
    const overrule = { verdict: next, reason: next && reason, note: next ? note : "", at: Date.now() };
    return this.#change(undo, [this.#save({ ...job, overrules: [...job.overrules, overrule] })]);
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
    const started = jobs.map((job) => this.#save({ ...job, tailoring: true, problem: undefined }));
    const live = this.#live;
    if (live) {
      for (const job of started) void this.#write(live, job);
      return this.#change(null, started);
    }
    this.#later((space) => {
      for (const { id } of started) {
        const job = space.jobs.get(id);
        if (job?.tailoring) this.#change(null, [this.#save({ ...job, tailoring: false, resume: tailorResume(job) })]);
      }
    });
    return this.#change(null, started);
  }

  async #write(live: Live, { id, title, company, description }: Job): Promise<void> {
    const space = this.#space;
    const { resume } = space.profile;
    let done: Pick<Job, "resume" | "problem">;
    try {
      const draft = await live.write({ title, company, description }, resume, space.left.signal);
      done = { resume: checkDraft(draft, resume) };
    } catch (error) {
      done = { problem: reason(error) };
    }
    const job = space.jobs.get(id);
    if (space === this.#space && job?.tailoring) this.#change(null, [this.#save({ ...job, ...done, tailoring: false })]);
  }

  /** Buys new postings, then has several read at once. One that fails is kept and read by the next search, not bought again. */
  async #findAndScore(live: Live, space: Space): Promise<void> {
    const { signal } = space.left;
    const found: string[] = [];
    let problem: string | undefined;
    let done = 0;
    try {
      for (const posting of await live.find(space.profile, [...space.bought], signal)) {
        if (space.bought.has(posting.id)) continue;
        space.bought.add(posting.id);
        space.unscored.push(posting);
      }
    } catch (error) {
      problem = reason(error);
    }
    const waiting = [...space.unscored];
    const total = waiting.length;
    if (space !== this.#space) return;
    this.#setSearch(space, { running: true, done, total, found: [] });
    const read = async () => {
      for (let posting = waiting.shift(); posting; posting = waiting.shift()) {
        const { id } = posting;
        try {
          const { url, ...scored } = await live.score(posting, space.profile, signal);
          if (space !== this.#space) return;
          space.unscored = space.unscored.filter((other) => other.id !== id);
          const job = this.#save({ ...toJob({ ...scored, id: `t${id}` }), url });
          found.push(job.id);
          this.#change(null, [job]);
        } catch (error) {
          problem = reason(error);
        }
        if (space !== this.#space) return;
        this.#setSearch(space, { running: true, done: ++done, total, found: [] });
      }
    };
    await Promise.all(Array.from({ length: READERS }, read));
    if (space === this.#space) this.#setSearch(space, { running: false, done: found.length, total, found, ...(problem && { problem }) });
  }

  /** Starts a search and returns at once. The first one finds the open sample jobs, the next one the later ones. */
  search(): SearchUpdate {
    const live = this.#live;
    if (live) {
      if (this.#space.search.running) return { version: this.#version, search: this.#space.search };
      const update = this.#setSearch(this.#space, { running: true, done: 0, total: 0, found: [] });
      void this.#findAndScore(live, this.#space);
      return update;
    }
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
    const live = this.#live;
    if (live) {
      const id = `p${this.#nextId++}`;
      const either = AbortSignal.any([space.left.signal, ...(signal ? [signal] : [])]);
      const scored = await live.score({ id, url, description: posting }, space.profile, either).catch((error: unknown) => {
        if (either.aborted) return null;
        throw error;
      });
      if (!scored || either.aborted || space !== this.#space) return this.#change(null, []);
      const job = toJob({ ...scored, ...(applied && { history: [["applied", 0]] }) });
      return this.#change(null, [this.#save({ ...job, url: scored.url })]);
    }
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

  /** The hand-written jobs at once, and as many more as asked for, live. */
  useSampleData(more = 0): Settings {
    // Leaving set-up for the sample is not something to go back to.
    this.#swap(this.#sample(), this.#space.onboarding ? null : this.#space);
    if (more > 0) this.searchMany(more, 500);
    return this.workspace();
  }

  restorePrevious(): Settings {
    if (!this.#previous) throw new NotFoundError("There is nothing to go back to.");
    return this.#swap(this.#previous, null);
  }

  #swap(space: Space, previous: Space | null): Settings {
    this.#undo.clear();
    this.#space.left.abort();
    space.left = new AbortController();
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
    return { ...EMPTY(), profile: BLANK_PROFILE, onboarding: true, sample: false };
  }

  #sample(): Space {
    const jobs = [...JOBS, ...PAST].map((sample): [string, Job] => [sample.id, { ...toJob(sample), version: 0 }]);
    return { ...EMPTY(), profile: PROFILE, onboarding: false, sample: true, jobs: new Map(jobs) };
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
