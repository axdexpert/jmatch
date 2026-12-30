import { describe, expect, it } from "vitest";
import type { Views } from "../api";
import { listSearchSchema, type ListState, readList, writeList } from "./list-state";

const all = { id: "all", name: "All", filters: {}, sort: null };
const strong = { id: "strong", name: "Strong fits", filters: { advice: ["apply"] }, sort: { by: "pay", dir: "desc" as const } };
const views: Views = { views: [all, strong], defaultId: "strong" };

describe("a list in the URL", () => {
  it.each<[string, ListState, object]>([
    ["a view as saved", { view: strong, filters: strong.filters, sort: strong.sort, query: "", board: false }, { view: "strong" }],
    [
      "filters and sort taken off a view",
      { view: strong, filters: {}, sort: null, query: "", board: false },
      { view: "strong", filters: "none", sort: "none" },
    ],
    [
      "filters, sort and search",
      {
        view: all,
        filters: { advice: ["apply", "maybe"], setup: ["remote"] },
        sort: { by: "score", dir: "asc" },
        query: "größe & söhne",
        board: true,
      },
      { view: "all", layout: "board", q: "größe & söhne", filters: "advice.apply.maybe_setup.remote", sort: "score.asc" },
    ],
  ])("writes and reads back %s", (_, state, search) => {
    expect(writeList(state)).toEqual(search);
    expect(readList(writeList(state), views)).toEqual(state);
  });
  it("opens the default view when the link names none, or one that was deleted", () => {
    expect(readList({}, views).view).toBe(strong);
    expect(readList({ view: "gone" }, views).view).toBe(strong);
  });
  it("ignores what it doesn't know", () => {
    const search = listSearchSchema.parse({ view: 3, filters: "advice.apply.always_colour.red", sort: "constructor.asc", tab: "secrets" });
    expect(search).toMatchObject({ view: undefined, tab: undefined });
    expect(readList({ ...search, view: "all" }, views)).toMatchObject({ filters: { advice: ["apply"] }, sort: null });
  });
});
