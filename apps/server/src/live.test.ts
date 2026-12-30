import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
import { createLive, type Live, liveFromEnv, LiveProblem } from "./live.ts";
import { BLANK_PROFILE, RESUME } from "./sample.ts";
import { JobWorkspace } from "./workspace.ts";

afterEach(() => void vi.restoreAllMocks());

const profile = { ...BLANK_PROFILE, resume: RESUME, roles: ["Designer, product"], setup: "Remote only" };
const none = new AbortController().signal;
const answer = {
  title: "From Claude",
  company: "From Claude",
  location: "Remote, Europe",
  pay: "",
  skills: 99,
  level: 20,
  prefs: -3,
  place: 10,
  blocker: "",
  why: ["You ran 45 interviews."],
  gaps: [],
  advice: "Apply.",
};
const claude = (reply: unknown) => {
  const parse = vi.fn(async (_body: unknown, _options: unknown) => reply);
  return { parse, client: { beta: { messages: { parse } } } as unknown as Anthropic };
};
const theirStack = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("finding jobs", () => {
  const live = (request: typeof fetch, theirStackKey = "key") =>
    createLive({ theirStackKey, limit: 5, countries: ["PT"], client: claude(null).client, request });

  it("asks for the person's titles, within the limit, without what was bought before", async () => {
    const request = theirStack(200, { data: [{ id: 7, job_title: "Designer", company_object: { name: "Größe" }, description: null }] });
    expect(await live(request).find(profile, ["3"], none)).toEqual([
      { id: "7", title: "Designer", company: "Größe", location: "", pay: "", url: "", description: "Designer" },
    ]);
    const [url, init] = request.mock.calls[0] ?? [];
    expect(url).toBe("https://api.theirstack.com/v1/jobs/search");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer key" });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      job_title_or: ["Designer product"],
      workplace_types_or: ["remote"],
      job_country_code_or: ["PT"],
      job_id_not: [3],
      limit: 5,
    });
  });
  it.each([
    [401, "didn't accept the key"],
    [402, "no credits left"],
    [500, "turned the search down (500)"],
  ])("explains a %i, and asks only once", async (status, message) => {
    quiet();
    const request = theirStack(status, {});
    await expect(live(request).find(profile, [], none)).rejects.toThrow(message);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("buys nothing without a key or a job title", async () => {
    const request = theirStack(200, { data: [] });
    await expect(live(request, "").find(profile, [], none)).rejects.toThrow("THEIRSTACK_API_KEY");
    await expect(live(request).find({ ...profile, roles: [" , "] }, [], none)).rejects.toThrow("Add a job title");
    expect(request).not.toHaveBeenCalled();
  });
});

describe("scoring with Claude", () => {
  const settings = { theirStackKey: "", limit: 5, countries: [] };
  it("keeps points in range, and TheirStack's facts over Claude's", async () => {
    const { client, parse } = claude({ stop_reason: "end_turn", parsed_output: answer });
    const posting = { id: "7", title: "Designer", company: "Ledgerly", url: "javascript:alert(1)", description: "Design things." };
    expect(await createLive({ ...settings, client }).score(posting, profile, none)).toMatchObject({
      title: "Designer",
      company: "Ledgerly",
      url: "",
      parts: [40, 20, 0, 10],
      gaps: ["None found in the posting."],
    });
    expect(JSON.stringify(parse.mock.calls[0]?.[0])).toContain("45 customer interviews");
  });
  it.each(["max_tokens", "refusal"])("doesn't use an answer that stopped at %s", async (stop_reason) => {
    const { client } = claude({ stop_reason, parsed_output: answer });
    await expect(createLive({ ...settings, client }).score({ id: "7", url: "", description: "" }, profile, none)).rejects.toThrow(
      LiveProblem,
    );
  });
});

describe("a live workspace", () => {
  const posting = (id: string) => ({ id, url: "https://example.com/a", title: `Job ${id}`, description: "Design things." });
  const fake = () => ({
    find: vi.fn<Live["find"]>(async (_, seen) => ["1", "2"].filter((id) => !seen.includes(id)).map(posting)),
    score: vi.fn<Live["score"]>(async ({ id, url, description }) => ({
      id,
      url,
      description,
      title: `Job ${id}`,
      company: "Ledgerly",
      location: "",
      parts: [40, 20, 10, 10],
      why: [],
      gaps: [],
      advice: "",
    })),
    write: vi.fn<Live["write"]>(async () => ({
      name: "Marta Reis",
      contact: "",
      summary: "",
      skills: [],
      experience: [],
      other: [{ heading: "Work", items: [{ text: "Led 12 designers", source: "Led 12 designers" }] }],
      changes: [],
    })),
  });
  const start = (live: Live) => {
    const space = new JobWorkspace({ live });
    space.updateProfile(profile);
    return space;
  };
  const idle = (space: JobWorkspace) => vi.waitFor(() => expect(space.list().search.running).toBe(false));

  it("scores what it finds, and never buys a job twice, also when it was removed", async () => {
    const live = fake();
    const space = start(live);
    space.search();
    await idle(space);
    expect(space.list().search.found).toEqual(["t1", "t2"]);
    expect(space.list().jobs[0]?.url).toBe("https://example.com/a");
    space.remove(["t1"]);
    space.search();
    await idle(space);
    expect(live.find.mock.calls[1]?.[1]).toEqual(["1", "2"]);
    expect(space.list().jobs).toHaveLength(1);
  });
  it("keeps a job that couldn't be scored for the next search", async () => {
    const live = fake();
    live.score.mockRejectedValueOnce(new LiveProblem("Claude is busy."));
    const space = start(live);
    space.search();
    await idle(space);
    expect(space.list().search).toMatchObject({ total: 2, problem: "Claude is busy.", found: ["t2"] });
    space.search();
    await idle(space);
    expect(space.list().search.found).toEqual(["t1"]);
    expect(space.list().search.problem).toBeUndefined();
  });
  it("flags what Claude makes up in a resume", async () => {
    const space = start(fake());
    space.search();
    await idle(space);
    space.tailor(["t1"]);
    await vi.waitFor(() => expect(space.list().jobs[0]?.tailoring).toBe(false));
    expect(space.list().jobs[0]?.resume?.lines.at(-1)).toMatchObject({ text: "Led 12 designers", on: false });
  });
  it("says why a resume couldn't be written", async () => {
    const space = start({ ...fake(), write: async () => Promise.reject(new LiveProblem("No credits.")) });
    space.search();
    await idle(space);
    space.tailor(["t1"]);
    await vi.waitFor(() => expect(space.list().jobs[0]).toMatchObject({ tailoring: false, problem: "No credits." }));
  });
  it("stops reading when the person leaves", async () => {
    let stopped = false;
    const score: Live["score"] = (_, __, signal) =>
      new Promise((_, stop) => signal.addEventListener("abort", () => stop((stopped = true))));
    const space = start({ ...fake(), score });
    quiet();
    space.search();
    await vi.waitFor(() => expect(space.list().search.total).toBe(2));
    space.useSampleData();
    expect(stopped).toBe(true);
    expect(space.list().search.running).toBe(false);
  });
  it("never uses the services for the sample", () => {
    const live = fake();
    const space = start(live);
    expect(space.workspace().live).toBe(true);
    expect(space.useSampleData().live).toBe(false);
    space.search();
    space.tailor(["a1"]);
    expect(live.find).not.toHaveBeenCalled();
    expect(live.write).not.toHaveBeenCalled();
    space.startAsNewUser();
  });
});

describe("spending", () => {
  it("needs LIVE=1, not only a key", () => {
    expect(liveFromEnv({ THEIRSTACK_API_KEY: "key", ANTHROPIC_API_KEY: "key" })).toBeNull();
    expect(() => liveFromEnv({ LIVE: "1", THEIRSTACK_LIMIT: "500" })).toThrow("from 1 to 25");
  });
  it("can't be started by another website", async () => {
    const app = createApp(new JobWorkspace());
    const from = (site: string) => app.request("/api/search", { method: "POST", headers: { "Sec-Fetch-Site": site } });
    expect((await from("cross-site")).status).toBe(403);
    expect((await from("same-origin")).status).toBe(200);
  });
});
