import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { Button, Segment, SegmentedControl, Switch } from "@twoux/ui";
import type { ReactNode } from "react";
import type { Trouble } from "../api";
import { causeTroubleMutation, dropConnectionsMutation, findManyJobsMutation, getTroubleOptions } from "../api/@tanstack/react-query.gen";
import { saveSearch, useJobs } from "../data/queries";
import { streamStore } from "../data/stream";

const JOBS = 2000;
const PER_SECOND = 500;
const SLOW = [
  { ms: 0, label: "Off" },
  { ms: 1000, label: "1 second" },
  { ms: 3000, label: "3 seconds" },
];
const STATUS = { connecting: "Connecting", live: "Live", reconnecting: "Reconnecting" };
const number = (n: number) => n.toLocaleString("en-GB");

const Row = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-inline border-t border-line px-region py-inline first:border-t-0">
    <div className="grid">
      <span className="text-base font-medium text-ink">{title}</span>
      <span className="text-sm text-ink-2">{hint}</span>
    </div>
    <div className="flex flex-wrap items-center gap-tight">{children}</div>
  </div>
);
const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="grid gap-hair bg-surface p-region">
    <dt className="text-sm text-ink-2">{label}</dt>
    <dd className="tabular text-xl font-semibold text-ink">{value}</dd>
  </div>
);

/** Bad days on demand. The browser tests use the same switches, so what they check can be repeated here by hand. */
export function QaPage() {
  const client = useQueryClient();
  const { jobs, search } = useJobs();
  const { status, messages, delays } = useSelector(streamStore, (state) => state);
  const options = getTroubleOptions();
  const trouble = useQuery(options).data ?? { slowMs: 0, refuseNext: false };
  const cause = useMutation({ ...causeTroubleMutation(), onSuccess: (now) => client.setQueryData(options.queryKey, now) });
  const load = useMutation({ ...findManyJobsMutation(), onSuccess: (update) => void saveSearch(client, update) });
  const drop = useMutation(dropConnectionsMutation());
  const set = (change: Partial<Trouble>) => cause.mutate({ body: { ...trouble, ...change } });

  const sorted = [...delays].sort((a, b) => a - b);
  const delay = (share: number) => {
    const value = sorted[Math.ceil(sorted.length * share) - 1];
    return value === undefined ? "None yet" : `${number(value)} ms`;
  };

  return (
    <div data-grey-page className="grid gap-group px-page pb-page">
      <section aria-label="Live connection">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-line bg-line shadow-card sm:grid-cols-3 xl:grid-cols-5">
          <Stat label="Live connection" value={STATUS[status]} />
          <Stat label="Messages since you opened the page" value={number(messages)} />
          <Stat label="Typical delay to the screen" value={delay(0.5)} />
          <Stat label="Slowest 5% start at" value={delay(0.95)} />
          <Stat label="Jobs" value={number(jobs.length)} />
        </dl>
      </section>
      <section aria-label="Trouble" className="rounded-sm border border-line bg-surface shadow-card">
        <Row title="Many jobs at once" hint={`${number(JOBS)} made-up jobs, ${PER_SECOND} a second`}>
          <Button
            variant="outline"
            size="sm"
            loading={search.running}
            onClick={() => load.mutate({ body: { jobs: JOBS, perSecond: PER_SECOND } })}
          >
            Bring in {number(JOBS)} jobs
          </Button>
        </Row>
        <Row title="Cut the live connection" hint="For every open page. It reconnects and catches up by itself.">
          <Button variant="outline" size="sm" onClick={() => drop.mutate({ body: { seconds: 0 } })}>
            Cut once
          </Button>
          <Button variant="outline" size="sm" onClick={() => drop.mutate({ body: { seconds: 10 } })}>
            Cut for 10 seconds
          </Button>
        </Row>
        <Row title="Refuse the next change" hint="Then decide on a job. It should go back, and the page should say why.">
          <Switch aria-label="Refuse the next change" checked={trouble.refuseNext} onCheckedChange={(refuseNext) => set({ refuseNext })} />
        </Row>
        <Row title="Slow answers" hint="Added to every request, until you turn it off">
          <SegmentedControl
            aria-label="Slow answers"
            size="sm"
            value={String(trouble.slowMs)}
            onValueChange={(ms) => ms && set({ slowMs: Number(ms) })}
          >
            {SLOW.map(({ ms, label }) => (
              <Segment key={ms} value={String(ms)}>
                {label}
              </Segment>
            ))}
          </SegmentedControl>
        </Row>
      </section>
    </div>
  );
}
