import type { ListName } from "../api";

export type Page = ListName | "insights" | "profile" | "alerts" | "qa";
const PAGES: Page[] = ["matches", "tracker", "insights", "profile", "alerts", "qa"];
export const pageOf = (pathname: string): Page => PAGES.find((page) => page === pathname.split("/")[1]) ?? "matches";

/** Where a list and a job in it live. Written out in full so the router can check them. */
export const LIST_PATH = { matches: "/matches", tracker: "/tracker" } as const;
export const JOB_PATH = { matches: "/matches/$jobId", tracker: "/tracker/$jobId" } as const;
export const isList = (page: Page): page is ListName => page === "matches" || page === "tracker";
