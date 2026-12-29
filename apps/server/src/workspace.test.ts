import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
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

describe("work that takes time", () => {
  it("adds new jobs once, however often a search is started", () => {
    const space = sample();
    space.search();
    expect(space.search().search.running).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(space.list().search).toEqual({ running: false, found: ["b1", "b2"] });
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
  it("changes nothing when one of the jobs is gone", async () => {
    const space = sample();
    const response = await send(space, "/api/jobs/decide", { ids: ["a1", "nope"], status: "applied" });
    expect(response.status).toBe(404);
    expect(job(space, "a1")?.status).toBe("new");
  });
});
