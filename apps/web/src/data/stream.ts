import type { QueryClient } from "@tanstack/react-query";
import { createStore } from "@tanstack/react-store";
import type { ServerEvent } from "../api";
import { zStreamMessage } from "../api/zod.gen";
import { applyChange, applySearch, type JobCache } from "./merge";
import { reload, updateJobs } from "./queries";

type Stream = {
  status: "connecting" | "live" | "reconnecting";
  /** Messages received since the page opened. */
  messages: number;
  /** For the last updates: from the server saying something to it being on screen, in milliseconds. */
  delays: number[];
};
export const streamStore = createStore<Stream>({ status: "connecting", messages: 0, delays: [] });

type Update = Exclude<ServerEvent, { type: "resync" }>;

const FLUSH_MS = 100;
const MAX_RETRY_MS = 15_000;
const KEPT_DELAYS = 200;

/** Adding an event type to the server's schema fails the build here until it is handled. */
function apply(cache: JobCache, event: Update): JobCache {
  switch (event.type) {
    case "jobs.changed":
      return applyChange(cache, event);
    case "search.changed":
      return applySearch(cache, event);
    default:
      return event satisfies never;
  }
}

/** Many scores can come in at once. Merging them into one change keeps the work the same however many there are. */
function squash(updates: Update[]): Update[] {
  return updates.reduce<Update[]>((all, event) => {
    const last = all.at(-1);
    if (last?.type !== "jobs.changed" || event.type !== "jobs.changed" || last.removed.length > 0 || event.removed.length > 0)
      return [...all, event];
    return [...all.slice(0, -1), { ...event, jobs: last.jobs.concat(event.jobs) }];
  }, []);
}

/**
 * The only place that knows about server-sent events. They go into the Query cache,
 * so every component that reads the cache is live without code of its own.
 */
export function connectStream(client: QueryClient): () => void {
  let source: EventSource | undefined;
  let lastId = "";
  let retries = 0;
  let retryTimer: number | undefined;
  let flushTimer: number | undefined;
  let waiting: { at: number; event: Update }[] = [];
  let received = 0;

  const flush = () => {
    flushTimer = undefined;
    const [oldest] = waiting;
    const updates = squash(waiting.map(({ event }) => event));
    waiting = [];
    updateJobs(client, (cache) => updates.reduce(apply, cache));
    // A page in the background isn't drawn, so there is nothing to time.
    if (document.hidden) return;
    // The next frame but one starts after this update is drawn.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const delay = oldest ? Date.now() - oldest.at : 0;
        // Observers get the measure. Clearing it keeps a page that is open for days from collecting them.
        performance.measure("live-update", { start: performance.now() - delay, end: performance.now() });
        performance.clearMeasures("live-update");
        streamStore.setState((now) => ({ ...now, messages: received, delays: [...now.delays, delay].slice(-KEPT_DELAYS) }));
      }),
    );
  };

  const startOver = () => {
    // Everything is about to be loaded, so what is waiting is in there already.
    waiting = [];
    window.clearTimeout(flushTimer);
    flushTimer = undefined;
    void reload(client);
  };

  const receive = ({ data, lastEventId }: MessageEvent<string>) => {
    lastId = lastEventId;
    received++;
    const parsed = zStreamMessage.safeParse(JSON.parse(data));
    if (!parsed.success) {
      console.error("A message this version of the page doesn't know, loading everything again", parsed.error);
      return startOver();
    }
    const { at, event } = parsed.data;
    if (event.type === "resync") return startOver();
    waiting.push({ at, event });
    flushTimer ??= window.setTimeout(flush, FLUSH_MS);
  };

  const open = () => {
    source = new EventSource(`/api/events${lastId && `?after=${encodeURIComponent(lastId)}`}`);
    source.onopen = () => {
      retries = 0;
      streamStore.setState((now) => ({ ...now, status: "live" }));
    };
    source.onmessage = receive;
    source.onerror = () => {
      streamStore.setState((now) => ({ ...now, status: "reconnecting" }));
      // The browser reconnects by itself when a connection drops, but gives up for good when the server answers with an error.
      if (source?.readyState !== EventSource.CLOSED) return;
      retryTimer = window.setTimeout(open, Math.min(1000 * 2 ** retries++, MAX_RETRY_MS));
    };
  };
  open();

  return () => {
    window.clearTimeout(retryTimer);
    window.clearTimeout(flushTimer);
    source?.close();
  };
}
