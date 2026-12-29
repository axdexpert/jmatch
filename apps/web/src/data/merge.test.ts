import { describe, expect, it } from "vitest";
import type { Job } from "../api";
import { applyChange, type JobCache, mergeList } from "./merge";

const job = (id: string, version: number) => ({ id, version }) as Job;
const cache = (version: number, ...jobs: Job[]): JobCache => ({ version, jobs, search: { running: false, found: [] }, removed: {} });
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
