import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
import { EventLog } from "./events.ts";
import { RESUME } from "./sample.ts";
import { tailorResume, unsupported } from "./tailor.ts";
import { JobWorkspace } from "./workspace.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const sample = () => {
  const space = new JobWorkspace({ delayMs: 1000 });
  space.useSampleData();
  return space;
};
const job = (space: JobWorkspace, id: string) => space.list().jobs.find((j) => j.id === id);

describe("undo", () => {
  it("puts back the decision and keeps notes written since", () => {
    const space = sample();
    const before = job(space, "a1");
    const change = space.decide(["a1"], "applied");
    expect(job(space, "a1")?.appliedAt).not.toBeNull();
    space.edit("a1", { notes: "Call on Monday" });
    space.undo(change.id ?? "");
    expect(job(space, "a1")).toMatchObject({ status: "new", appliedAt: null, notes: "Call on Monday", history: before?.history });
  });
  it("brings removed jobs back with a newer version", () => {
    const space = sample();
    const { id, version, removed } = space.remove(["a1", "a2"]);
    expect(removed).toEqual(["a1", "a2"]);
    expect(space.undo(id ?? "").jobs.every((j) => j.version > version)).toBe(true);
  });
  it("works once, and not across workspaces", () => {
    const space = sample();
    const once = space.decide(["a1"], "applied").id ?? "";
    space.undo(once);
    expect(() => space.undo(once)).toThrow("can't be undone");
    const other = space.decide(["a1"], "applied").id ?? "";
    space.startAsNewUser();
    expect(() => space.undo(other)).toThrow("can't be undone");
  });
  it("keeps the first applied date", () => {
    const space = sample();
    const applied = job(space, "a6")?.appliedAt;
    space.decide(["a6"], "rejected");
    space.decide(["a6"], "applied");
    expect(job(space, "a6")?.appliedAt).toBe(applied);
  });
});

describe("overruling the advice", () => {
  const mine = { verdict: "apply", reason: "pay", note: "" } as const;
  it("keeps what the assistant said", () => {
    const space = sample();
    const before = job(space, "a4");
    space.overrule("a4", mine);
    expect(job(space, "a4")).toMatchObject({ verdict: before?.verdict, score: before?.score, overrules: [mine] });
  });
  it("can be undone, and taken back without losing that it happened", () => {
    const space = sample();
    const { id } = space.overrule("a4", mine);
    space.undo(id ?? "");
    expect(job(space, "a4")?.overrules).toEqual([]);
    space.overrule("a4", mine);
    space.overrule("a4", { verdict: null, reason: null, note: "" });
    expect(job(space, "a4")?.overrules.map(({ verdict }) => verdict)).toEqual(["apply", null]);
  });
  it("records nothing when the person agrees", () => {
    const space = sample();
    expect(space.overrule("a4", { ...mine, verdict: job(space, "a4")?.verdict ?? "skip" })).toMatchObject({ id: null, jobs: [] });
  });
});

describe("work that takes time", () => {
  it("adds new jobs once, however often a search is started", () => {
    const space = sample();
    space.search();
    expect(space.search().search.running).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(space.list().search).toEqual({ running: false, done: 2, total: 2, found: ["b1", "b2"] });
    space.search();
    vi.advanceTimersByTime(1000);
    expect(space.list().search.found).toEqual([]);
  });
  it("never finishes in a workspace it didn't start in", () => {
    const space = sample();
    space.search();
    space.tailor(["a1"]);
    space.startAsNewUser();
    vi.advanceTimersByTime(1000);
    expect(space.list().jobs).toEqual([]);
    space.restorePrevious();
    expect(space.list().search.running).toBe(false);
    expect(job(space, "a1")).toMatchObject({ tailoring: false });
  });
  it("skips a job that was removed while its resume was written", () => {
    const space = sample();
    space.tailor(["a1", "a2"]);
    space.remove(["a1"]);
    vi.advanceTimersByTime(1000);
    expect(job(space, "a1")).toBeUndefined();
    expect(job(space, "a2")?.resume).toBeDefined();
  });
  it("adds nothing when the person cancels scoring", async () => {
    const space = sample();
    const cancel = new AbortController();
    const before = space.list().jobs.length;
    const result = space.score({ posting: "Designer\n".repeat(20), url: "", applied: false }, cancel.signal);
    cancel.abort();
    await vi.advanceTimersByTimeAsync(1000);
    expect((await result).jobs).toEqual([]);
    expect(space.list().jobs).toHaveLength(before);
  });
});

describe("tailoring", () => {
  it("leaves out what the resume doesn't say", () => {
    const { lines } = tailorResume({ title: "Senior product designer" });
    expect(lines.filter((line) => line.flag).map((line) => [line.text, line.on])).toEqual([
      ["Motion design", false],
      ["Led a team of 4 designers across billing", false],
    ]);
  });
  it.each([
    ["Cut support tickets by 28%", null, ""],
    ["Cut support tickets by 82%", null, "new number: 82"],
    ["Worked with Sketch daily", null, "new name or tool: Sketch"],
    ["Ran workshops", "Ran workshops for the board", "no matching line in your resume"],
  ])("%s", (text, source, problem) => expect(unsupported(text, source, RESUME)).toBe(problem));
});

describe("the API", () => {
  const send = (space: JobWorkspace, path: string, payload: unknown) =>
    createApp(space).request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

  it("explains a posting that is too short", async () => {
    const response = await send(sample(), "/api/jobs", { posting: "https://example.com", url: "", applied: false });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: "Paste the full posting, not only the link." });
  });
  it.each([
    [{ verdict: "apply", reason: null, note: "" }, "Say why, so the advice can be checked later."],
    [{ verdict: "apply", reason: "other", note: " " }, "Say what the reason is."],
  ])("wants a reason for overruling", async (payload, message) => {
    const response = await send(sample(), "/api/jobs/a4/overrule", payload);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message });
  });
  it("changes nothing when one of the jobs is gone", async () => {
    const space = sample();
    const response = await send(space, "/api/jobs/decide", { ids: ["a1", "nope"], status: "applied" });
    expect(response.status).toBe(404);
    expect(job(space, "a1")?.status).toBe("new");
  });
});

describe("events", () => {
  it("replays only what was missed", () => {
    const log = new EventLog({ epoch: "e" });
    for (let i = 0; i < 3; i++) log.publish({ type: "resync" });
    expect(log.since("e.1").map(({ id }) => id)).toEqual(["e.2", "e.3"]);
    expect(log.since("e.3")).toEqual([]);
  });
  it.each([
    ["on the first visit", undefined],
    ["after a restart", "old.2"],
    ["when too much was missed", "e.1"],
  ])("asks for everything again %s", (_, lastId) => {
    const log = new EventLog({ epoch: "e", capacity: 2 });
    for (let i = 0; i < 5; i++) log.publish({ type: "resync" });
    expect(log.since(lastId).map(({ id, message }) => [id, message.event.type])).toEqual([["e.5", "resync"]]);
  });
  it("says each score as it is ready, then that the search is over", () => {
    const space = sample();
    space.search();
    const seen: string[] = [];
    space.events.subscribe(({ message: { event } }) => seen.push(event.type === "jobs.changed" ? `job ${event.jobs[0]?.id}` : event.type));
    vi.advanceTimersByTime(750);
    expect(seen[0]).toBe("job b1");
    expect(seen).not.toContain("job b2");
    vi.advanceTimersByTime(250);
    expect(seen.slice(-2)).toEqual(["job b2", "search.changed"]);
  });
  it("scores thousands at the pace asked for", () => {
    const space = sample();
    const before = space.list().jobs.length;
    space.searchMany(2000, 500);
    vi.advanceTimersByTime(2000);
    expect(space.list().jobs.length - before).toBe(1000);
    vi.advanceTimersByTime(2000);
    expect(space.list().search).toMatchObject({ running: false, done: 2000 });
  });
});

describe("the QA switches", () => {
  const change = (app: ReturnType<typeof createApp>) => app.request("/api/search", { method: "POST" });
  it("refuse one change, not the one after", async () => {
    const app = createApp(sample(), { qaTools: true });
    const headers = { "Content-Type": "application/json" };
    await app.request("/api/qa", { method: "PUT", headers, body: JSON.stringify({ slowMs: 0, refuseNext: true }) });
    expect((await app.request("/api/jobs")).status).toBe(200);
    expect((await change(app)).status).toBe(503);
    expect((await change(app)).status).toBe(200);
  });
  it("aren't there unless the server is started with them", async () => {
    expect((await createApp(sample()).request("/api/qa")).status).toBe(404);
  });
});
