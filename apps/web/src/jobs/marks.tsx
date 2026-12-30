import type { ReactNode } from "react";
import { adviceOf, type Group, type Job, STATUS, type Status, VERDICT } from "./model";

/**
 * Colour lives in these small marks; the text beside them stays neutral.
 * They are always next to the words they stand for, so they are hidden from screen readers.
 */
const ADVICE_COLOUR: Record<Job["verdict"], string> = { apply: "text-c6", maybe: "text-c4", skip: "text-ink-3" };

/** The score as a ring that fills up, coloured by the advice. `advice` spells the advice out in the same pill. */
export const Score = ({ job, advice }: { job: Job; advice?: boolean }) => {
  const verdict = adviceOf(job);
  return (
    <span
      className="tabular inline-flex h-6 shrink-0 items-center gap-control rounded-full border border-line bg-surface px-inline text-sm font-medium text-ink"
      title={VERDICT[verdict]}
    >
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
        data-mark={verdict}
        className={`size-4 shrink-0 -rotate-90 ${ADVICE_COLOUR[verdict]}`}
      >
        <circle cx="8" cy="8" r="6" opacity="0.2" />
        <circle cx="8" cy="8" r="6" pathLength="100" strokeDasharray={`${job.score} 100`} />
      </svg>
      {job.score}
      {advice ? <span className="font-normal text-ink-2">{VERDICT[verdict]}</span> : <span className="sr-only">, {VERDICT[verdict]}</span>}
    </span>
  );
};

type Mark = { colour: string; fill?: number; done?: ReactNode; dashed?: boolean };
const CHECK = <path d="M5 8.2 7.1 10.3 11 6" />;
const CROSS = <path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" />;
const DASH = <path d="M5.3 8h5.4" />;
/** The further along an application is, the fuller its circle. Closed ones are solid. */
const STATUS_MARK: Record<Status, Mark> = {
  new: { colour: "text-ink-3", dashed: true },
  saved: { colour: "text-ink-3" },
  opened: { colour: "text-c7", fill: 50 },
  applied: { colour: "text-c4", fill: 33 },
  interview: { colour: "text-c6", fill: 66 },
  offer: { colour: "text-c6", done: CHECK },
  rejected: { colour: "text-c8", done: CROSS },
  skipped: { colour: "text-ink-3", done: DASH },
};
function Circle({ mark, name }: { mark: Mark; name: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      data-mark={name}
      className={`size-4 shrink-0 ${mark.colour}`}
    >
      {mark.done ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" stroke="none" />
          <g className="text-surface" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {mark.done}
          </g>
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.2" strokeWidth="1.6" strokeDasharray={mark.dashed ? "2.4 1.5" : undefined} />
          {mark.fill && (
            <circle cx="8" cy="8" r="2" strokeWidth="4" pathLength="100" strokeDasharray={`${mark.fill} 100`} transform="rotate(-90 8 8)" />
          )}
        </>
      )}
    </svg>
  );
}
export const StatusLabel = ({ status, children }: { status: Status; children?: ReactNode }) => (
  <span className="flex min-w-0 items-center gap-inline">
    <Circle mark={STATUS_MARK[status]} name={status} />
    <span className="truncate">{children ?? STATUS[status]}</span>
  </span>
);

/** Group rows: the icon says what the group is, the band behind it is barely tinted. */
export const GROUP_BAND: Partial<Record<Group["id"], string>> = {
  confirm: "bg-primary-soft/50 hover:bg-primary-soft/50",
  apply: "bg-ok-bg/60 hover:bg-ok-bg/60",
  maybe: "bg-warn-bg/60 hover:bg-warn-bg/60",
  skip: "bg-bg hover:bg-bg",
};
const GROUP_MARK: Record<Exclude<Group["id"], "all">, Mark> = {
  confirm: STATUS_MARK.opened,
  apply: { colour: "text-c6", done: CHECK },
  maybe: { colour: "text-c4", fill: 50 },
  skip: { colour: "text-ink-3", done: DASH },
};
export const GroupIcon = ({ id }: { id: Exclude<Group["id"], "all"> }) => (
  <span className="-order-1">
    <Circle mark={GROUP_MARK[id]} name={id} />
  </span>
);
