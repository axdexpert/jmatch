import { describe, expect, it } from "vitest";
import type { Job } from "../api";
import { applyChange, applySearch, type JobCache, mergeList } from "./merge";

const job = (id: string, version: number) => ({ id, version }) as Job;
const search = (done: number, running = true) => ({ running, done, total: 9, found: [] });
const cache = (version: number, ...jobs: Job[]): JobCache => ({ version, jobs, search: search(0), searchVersion: version, removed: {} });
const show = ({ jobs }: JobCache) => jobs.map(({ id, version }) => `${id}${version}`);

describe("applyChange", () => {
  it("takes newer jobs in place and ignores older ones", () => {
    const next = applyChange(cache(5, job("a", 1), job("b", 5)), { version: 6, jobs: [job("a", 6), job("b", 4)], removed: [] });
    expect(show(next)).toEqual(["a6", "b5"]);
  });
  it("doesn't bring a job back when an older answer arrives after its removal", () => {
    const gone = applyChange(cache(5, job("a", 1)), { version: 8, jobs: [], removed: ["a"] });
    expect(show(applyChange(gone, { version: 7, jobs: [job("a", 7)], removed: [] }))).toEqual([]);
  });
  it("brings it back when the removal is undone", () => {
    const gone = applyChange(cache(5, job("a", 1)), { version: 8, jobs: [], removed: ["a"] });
    expect(show(applyChange(gone, { version: 9, jobs: [job("a", 9)], removed: [] }))).toEqual(["a9"]);
  });
  it("keeps a job whose restore arrives before its removal", () => {
    const back = applyChange(cache(5, job("a", 1)), { version: 9, jobs: [job("a", 9)], removed: [] });
    expect(show(applyChange(back, { version: 8, jobs: [], removed: ["a"] }))).toEqual(["a9"]);
  });
});

describe("news that comes twice", () => {
  it("changes nothing the second time, so nothing is drawn again", () => {
    const change = { version: 8, jobs: [job("a", 7)], removed: ["b"] };
    const once = applyChange(cache(5, job("a", 1), job("b", 2)), change);
    expect(applyChange(once, change)).toBe(once);
  });
});

describe("the search", () => {
  it("never goes back", () => {
    const now = applySearch(cache(5), { version: 9, search: search(4) });
    expect(applySearch(now, { version: 8, search: search(3) })).toBe(now);
  });
  it("stays over when a list fetched before that arrives", () => {
    const over = applySearch(cache(5), { version: 9, search: search(9, false) });
    expect(mergeList(over, cache(7)).search.running).toBe(false);
  });
});

describe("mergeList", () => {
  it("keeps changes made while the list was fetched", () => {
    const current = applyChange(cache(5, job("a", 1), job("b", 2)), { version: 7, jobs: [job("a", 7)], removed: ["b"] });
    expect(show(mergeList(current, cache(6, job("a", 1), job("b", 2), job("c", 6))))).toEqual(["a7", "c6"]);
  });
  it("replaces everything when the workspace was swapped", () => {
    expect(show(mergeList(cache(5, job("mine", 5)), cache(20, job("a", 19))))).toEqual(["a19"]);
  });
  it("ignores a list older than the one on screen", () => {
    const current = cache(9, job("a", 9));
    expect(mergeList(current, cache(4, job("a", 4)))).toBe(current);
  });
});
