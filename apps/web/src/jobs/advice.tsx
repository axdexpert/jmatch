import { Alert, AlertDescription, Button, Field, FieldLabel, Input, Segment, SegmentedControl, Timestamp } from "@twoux/ui";
import { Bot, UserRound } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import type { NewOverrule, Reason, Verdict } from "../api";
import { errorMessage } from "../data/failure";
import { Picker, Section } from "../lib/shared";
import { StatusLabel } from "./marks";
import { type Job, overruleOf, plural, REASON, VERDICT } from "./model";

export type OnOverrule = (job: Job, overrule: NewOverrule) => Promise<void>;
const VERDICTS = Object.keys(VERDICT) as Verdict[];
const REASONS = Object.entries(REASON) as [Reason, string][];

/** What the assistant advises, and the person's say over it. Its advice stays in view after someone disagrees. */
export function Advice({ job, onOverrule }: { job: Job; onOverrule: OnOverrule }) {
  const [editing, setEditing] = useState(false);
  const overrule = overruleOf(job);
  const theirs = VERDICT[job.verdict];
  // "Apply." after "Assistant: Apply" adds nothing.
  const detail = job.blocker || (job.advice.replace(/\.$/, "") === theirs ? "" : job.advice);
  return (
    <Section
      title="Advice"
      action={
        !editing && (
          <Button variant="ghost" size="xs" onClick={() => setEditing(true)}>
            {overrule ? "Edit" : "Disagree"}
          </Button>
        )
      }
    >
      {overrule && !editing && (
        <Said by="you" title={`You: ${VERDICT[overrule.verdict]}`}>
          <p className="text-ink-2">
            {overrule.reason && REASON[overrule.reason]}
            {overrule.note && `. ${overrule.note}`}
          </p>
        </Said>
      )}
      <Said by="assistant" title={`Assistant: ${theirs}`}>
        {detail && <p className={overrule ? "text-ink-2" : "text-ink"}>{detail}</p>}
      </Said>
      {editing && <Disagree job={job} onOverrule={onOverrule} onDone={() => setEditing(false)} />}
    </Section>
  );
}

const Said = ({ by, title, children }: { by: "you" | "assistant"; title: string; children?: ReactNode }) => (
  <div className="flex items-start gap-inline text-base">
    <span aria-hidden="true" className="mt-hair text-ink-3 [&_svg]:size-4">
      {by === "you" ? <UserRound /> : <Bot />}
    </span>
    <div className="grid min-w-0 flex-1">
      <p className="font-medium text-ink">{title}</p>
      {children}
    </div>
  </div>
);

function Disagree({ job, onOverrule, onDone }: { job: Job; onOverrule: OnOverrule; onDone: () => void }) {
  const now = overruleOf(job);
  const [verdict, setVerdict] = useState<Verdict>(now?.verdict ?? VERDICTS.find((other) => other !== job.verdict) ?? "apply");
  const [reason, setReason] = useState<Reason | "">(now?.reason ?? "");
  const [note, setNote] = useState(now?.note ?? "");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  const send = async (overrule: NewOverrule) => {
    setSaving(true);
    setProblem("");
    try {
      await onOverrule(job, overrule);
      onDone();
    } catch (error) {
      setProblem(errorMessage(error));
      setSaving(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Never filled in for them: a reason nobody chose would spoil what Insights says.
    if (!reason) return setProblem("Choose what it got wrong.");
    if (reason === "other" && !note.trim()) return setProblem("Say what the reason is.");
    void send({ verdict, reason, note: note.trim() });
  };
  return (
    <form className="grid gap-region rounded-sm bg-surface-2 p-region" onSubmit={submit}>
      <SegmentedControl size="sm" aria-label="Your advice" value={verdict} onValueChange={(value) => setVerdict(value as Verdict)}>
        {VERDICTS.filter((value) => value !== job.verdict).map((value) => (
          <Segment key={value} value={value}>
            {VERDICT[value]}
          </Segment>
        ))}
      </SegmentedControl>
      <Picker label="What did it get wrong?" value={reason} options={REASONS} placeholder="Choose a reason" onChange={setReason} />
      <Field className="gap-inline">
        <FieldLabel htmlFor="overrule-note">{reason === "other" ? "Reason" : "Note (optional)"}</FieldLabel>
        <Input id="overrule-note" value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {problem && (
        <Alert variant="destructive">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-inline">
        <Button type="submit" size="sm" loading={saving}>
          Save your advice
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        {now && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => void send({ verdict: null, reason: null, note: "" })}
          >
            Use the assistant’s
          </Button>
        )}
      </div>
    </form>
  );
}

type Entry = { at: number; by: "you" | "assistant"; what: ReactNode; why?: string };

/** Everything that happened to a job, and whether the person or the assistant did it. */
function entries(job: Job): Entry[] {
  const pasted = job.company === "Added by you";
  const scored = `scored it ${job.score}: ${VERDICT[job.verdict]}`;
  const all: Entry[] = job.history.map(({ status, at }): Entry => {
    if (status === "new") return { at, by: "assistant", what: pasted ? `read your posting and ${scored}` : `found it and ${scored}` };
    if (status === "opened") return { at, by: "you", what: "opened the posting" };
    return {
      at,
      by: "you",
      what: (
        <>
          marked it <StatusLabel status={status} />
        </>
      ),
    };
  });
  for (const { at, verdict, reason, note } of job.overrules)
    all.push({
      at,
      by: "you",
      what: verdict ? `changed the advice to ${VERDICT[verdict]}` : "went back to the assistant’s advice",
      ...(reason && { why: `${REASON[reason]}${note && `. ${note}`}` }),
    });
  if (job.resume) {
    const flagged = job.resume.lines.filter(({ flag }) => flag).length;
    all.push({
      at: job.resume.at,
      by: "assistant",
      what: "tailored your resume",
      ...(flagged > 0 && { why: `Left out ${plural(flagged, "line")} your resume doesn’t back up` }),
    });
  }
  return all.sort((a, b) => b.at - a.at);
}

export const WhoDidWhat = ({ job }: { job: Job }) => (
  <Section title="Who did what">
    <ol className="grid gap-inline text-base">
      {entries(job).map(({ at, by, what, why }, index) => (
        <li key={index} className="flex items-start gap-inline">
          <span aria-hidden="true" className="mt-hair text-ink-3 [&_svg]:size-4">
            {by === "you" ? <UserRound /> : <Bot />}
          </span>
          <div className="grid min-w-0 flex-1">
            <span className="text-ink [&>span]:inline-flex [&>span]:align-bottom">
              {by === "you" ? "You" : "Assistant"} {what}
            </span>
            {why && <span className="text-sm text-ink-2">{why}</span>}
          </div>
          <span className="shrink-0 text-sm text-ink-2">
            <Timestamp value={new Date(at)} format="date" />
          </span>
        </li>
      ))}
    </ol>
  </Section>
);
