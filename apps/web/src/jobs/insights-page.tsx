import {
  Button,
  CartesianChart,
  ChartFrame,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Funnel,
  Segment,
  SegmentedControl,
} from "@twoux/ui";
import { type CSSProperties, type ReactNode, useState } from "react";
import { Score } from "./marks";
import { type Job, overruleOf, plural, REASON, type Status, VERDICT } from "./model";
import { Place } from "./place";

const DAY = 864e5;
const PERIODS: [string, string][] = [
  ["4", "4 weeks"],
  ["12", "12 weeks"],
  ["all", "All time"],
];
const reached = (j: Job, ...s: Status[]) => j.history.some((h) => s.includes(h.status));

/** Every figure comes from the tracker: jobs with an applied date in the period, and what happened to them since. */
function figures(jobs: Job[], period: string) {
  const now = Date.now();
  const all = jobs.filter((j) => j.appliedAt);
  const oldest = Math.max(0, ...all.map((j) => now - j.appliedAt!));
  const weeks = period === "all" ? Math.max(4, Math.floor(oldest / (7 * DAY)) + 1) : Number(period);
  const sent = all.filter((j) => now - j.appliedAt! < weeks * 7 * DAY);
  const interviews = sent.filter((j) => reached(j, "interview", "offer"));
  // A rejection is a reply too.
  const replied = sent.filter((j) => reached(j, "interview", "offer", "rejected"));
  const byWeek = Array.from({ length: weeks }, (_, i) => {
    const ago = weeks - 1 - i;
    return {
      label: new Date(now - (ago * 7 + 6) * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      count: sent.filter((j) => Math.floor((now - j.appliedAt!) / (7 * DAY)) === ago).length,
    };
  });
  return {
    sent,
    replied,
    interviews,
    offers: sent.filter((j) => reached(j, "offer")),
    waiting: sent.filter((j) => j.status === "applied").sort((a, b) => a.appliedAt! - b.appliedAt!),
    byWeek,
  };
}

const Stat = ({ label, value, note }: { label: string; value: string; note: string }) => (
  <div className="grid gap-hair bg-surface p-region">
    <dt className="text-sm text-ink-2">{label}</dt>
    <dd className="tabular text-xl font-semibold text-ink">{value}</dd>
    <dd className="text-sm text-ink-2">{note}</dd>
  </div>
);
const Panel = ({ title, description, children }: { title: string; description: string; children: ReactNode }) => (
  <section aria-label={title} className="grid content-start gap-group rounded-sm border border-line bg-surface p-region shadow-card">
    <div className="grid gap-hair">
      <h2 className="text-md font-semibold text-ink">{title}</h2>
      <p className="text-sm text-ink-2">{description}</p>
    </div>
    {children}
  </section>
);

/** Whether disagreeing with the assistant paid off, and what it keeps getting wrong. */
function Overruled({ jobs }: { jobs: Job[] }) {
  const overruled = jobs.flatMap((job) => {
    const overrule = overruleOf(job);
    return overrule ? [{ job, ...overrule }] : [];
  });
  const sent = overruled.filter(({ job }) => job.appliedAt);
  const interviews = sent.filter(({ job }) => reached(job, "interview", "offer"));
  const reasons = Object.entries(REASON)
    .map(([key, label]) => ({ label, count: overruled.filter(({ reason }) => reason === key).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
  return (
    <Panel title="Where you disagreed" description="All jobs whose advice you changed, and what you said it got wrong">
      {overruled.length === 0 ? (
        <p className="text-base text-ink-2">You haven’t changed any advice. Open a job and choose Disagree if it looks wrong.</p>
      ) : (
        <>
          <p className="text-base text-ink">
            You applied to {sent.length} of {plural(overruled.length, "job")}. {interviews.length} led to an interview.
          </p>
          <ul className="grid divide-y divide-line text-base">
            {reasons.map(({ label, count }) => (
              <li key={label} className="flex justify-between gap-inline py-control">
                <span className="text-ink-2">{label}</span>
                <span className="tabular text-ink">{plural(count, "job")}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

export function InsightsPage({ jobs, onOpen, onAdd }: { jobs: Job[]; onOpen: (j: Job) => void; onAdd: () => void }) {
  const [period, setPeriod] = useState("12");
  const { sent, replied, interviews, offers, waiting, byWeek } = figures(jobs, period);
  const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "0%");
  const funnel = [
    { label: "Applied", value: sent.length },
    { label: "Got a reply", value: replied.length },
    { label: "Interview", value: interviews.length },
    { label: "Offer", value: offers.length },
  ];
  return (
    <div data-grey-page className="grid gap-group px-page pb-page">
      <SegmentedControl value={period} onValueChange={setPeriod} size="sm" aria-label="Period" className="justify-self-start">
        {PERIODS.map(([v, t]) => (
          <Segment key={v} value={v}>
            {t}
          </Segment>
        ))}
      </SegmentedControl>
      {!sent.length ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No applications in this period</EmptyTitle>
            <EmptyDescription>Mark a job as applied, or track one you applied to elsewhere.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={onAdd}>
              Track a job
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <dl
            aria-label="Summary"
            className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-line bg-line shadow-card lg:grid-cols-4"
          >
            <Stat
              label="Applications"
              value={String(sent.length)}
              note={`${(sent.length / byWeek.length).toLocaleString("en-GB", { maximumFractionDigits: 1 })} a week`}
            />
            <Stat
              label="Reply rate"
              value={share(replied.length, sent.length)}
              note={`${replied.length} of ${sent.length}, rejections included`}
            />
            <Stat label="Interviews" value={String(interviews.length)} note={`${share(interviews.length, sent.length)} of applications`} />
            <Stat
              label="Waiting for a reply"
              value={String(waiting.length)}
              note={
                waiting[0]?.appliedAt
                  ? `Longest ${plural(Math.floor((Date.now() - waiting[0].appliedAt) / DAY), "day")}`
                  : "Nothing outstanding"
              }
            />
          </dl>
          <div className="grid gap-group lg:grid-cols-2">
            <ChartFrame
              level={2}
              title="Applications each week"
              description="By the day each week starts"
              table={{ columns: ["Week from", "Applications"], rows: byWeek.map((w) => [w.label, w.count]) }}
            >
              <CartesianChart
                kind="bar"
                height={160}
                x={byWeek.map((w) => w.label)}
                yLabel="applications"
                format={(n) => (Number.isInteger(n) ? String(n) : "")}
                series={[{ id: "sent", label: "Applications", data: byWeek.map((w) => w.count) }]}
                aria-label="Applications each week"
              />
            </ChartFrame>
            <ChartFrame
              level={2}
              title="How far they got"
              description="Each stage counts every application that reached it"
              table={{ columns: ["Stage", "Applications"], rows: funnel.map((f) => [f.label, f.value]) }}
            >
              <Funnel stages={funnel} aria-label="Applications by the stage they reached" />
            </ChartFrame>
            <Panel title="Does the advice hold up?" description="Applications that led to an interview, by what the assistant advised">
              <dl className="grid gap-inline text-base">
                {(["apply", "maybe", "skip"] as const).map((v) => {
                  const of = sent.filter((j) => j.verdict === v);
                  const n = of.filter((j) => interviews.includes(j)).length;
                  return (
                    <div key={v} className="grid grid-cols-3 items-center gap-inline">
                      <dt className="text-ink-2">{VERDICT[v]}</dt>
                      <dd className="tabular col-span-2 flex items-center gap-inline text-ink">
                        <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-hover">
                          <span
                            className="block h-full w-(--w) rounded-full bg-c1"
                            style={{ "--w": of.length ? `${(n / of.length) * 100}%` : "0%" } as CSSProperties}
                          />
                        </span>
                        <span className="w-20 text-right">{of.length ? `${n} of ${of.length}` : "None sent"}</span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </Panel>
            <Overruled jobs={jobs} />
            <Panel title="Waiting for a reply" description="Longest wait first. A short follow-up may help.">
              {waiting.length ? (
                <ul className="grid divide-y divide-line">
                  {waiting.slice(0, 5).map((j) => (
                    <li key={j.id} className="flex items-center gap-inline py-control">
                      <Score job={j} />
                      <div className="grid min-w-0 flex-1 text-base">
                        <a
                          href="#tracker"
                          className="truncate rounded-xs py-hair font-medium text-ink underline-offset-2 hover:underline"
                          onClick={(e) => {
                            e.preventDefault();
                            onOpen(j);
                          }}
                        >
                          {j.title}
                        </a>
                        <span className="text-sm text-ink-2">
                          <Place before={j.company} location={j.location} />
                        </span>
                      </div>
                      <span className="tabular shrink-0 text-sm text-ink-2">
                        {plural(Math.floor((Date.now() - j.appliedAt!) / DAY), "day")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-base text-ink-2">Every application in this period has had a reply.</p>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
