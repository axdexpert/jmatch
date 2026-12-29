import {
  AiOrigin,
  Button,
  CheckboxField,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldLabel,
  Input,
  Kbd,
  Segment,
  SegmentedControl,
  SidePanel,
  SplitButton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Timestamp,
} from "@twoux/ui";
import {
  Banknote,
  Building2,
  CalendarDays,
  Check,
  CircleSlash,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";
import type { JobPatch, ResumeLine, TailoredResume } from "../api";
import { useKeys } from "../app/keyboard";
import { useJobEdit } from "../data/use-job-edit";
import { Bullets, Picker, Section, useMedia } from "../lib/shared";
import { DownloadItems, downloadResume } from "./download";
import type { PanelTab } from "./list-state";
import { Score, StatusLabel } from "./marks";
import { isOpen, isUndecided, type Job, plural, postingLabel, SCORE_PARTS, type Status, STATUS_OPTIONS, VERDICT } from "./model";
import { Place } from "./place";
import { TailoredPreview } from "./resume-preview";

function ScoreRows({ parts }: { parts: Job["parts"] }) {
  return (
    <dl className="grid gap-inline text-base">
      {SCORE_PARTS.map(({ key: k, label: name, max }) => (
        <div key={k} className="grid grid-cols-3 items-center gap-inline">
          <dt className="text-ink-2">{name}</dt>
          <dd className="tabular col-span-2 flex items-center gap-inline text-ink">
            <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-hover">
              <span className="block h-full w-(--w) rounded-full bg-c1" style={{ "--w": `${(parts[k] / max) * 100}%` } as CSSProperties} />
            </span>
            <span className="w-16 text-right">
              {parts[k]} of {max}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Tailored({
  job,
  resume: r,
  update,
  onTailor,
}: {
  job: Job;
  resume: TailoredResume;
  update: (p: JobPatch) => void;
  onTailor: () => void;
}) {
  const [part, setPart] = useState("preview");
  const flagged = r.lines.filter((l) => l.flag);
  const patch = ({ id, text, on }: ResumeLine, p: Partial<Pick<ResumeLine, "text" | "on">>) => update({ lines: [{ id, text, on, ...p }] });
  return (
    <div className="grid gap-group">
      {flagged.length > 0 && (
        <fieldset className="grid gap-inline rounded-sm bg-surface-2 p-region">
          <legend className="sr-only">Lines without a source in your resume</legend>
          <p className="text-base text-ink">
            <span className="font-medium">{plural(flagged.length, "line")} not found in your resume.</span> Left out of the download. Add
            one only if it is true.
          </p>
          {flagged.map((l) => (
            <CheckboxField
              key={l.id}
              id={`flag-${job.id}-${l.id}`}
              label={l.text}
              checked={l.on}
              onCheckedChange={(v) => patch(l, { on: v === true })}
            />
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center justify-between gap-inline">
        <SegmentedControl value={part} onValueChange={setPart} size="sm" aria-label="Tailored resume">
          <Segment value="preview">Preview</Segment>
          <Segment value="changes">What changed</Segment>
          <Segment value="lines">Read and edit</Segment>
        </SegmentedControl>
        <Button variant="outline" size="sm" onClick={onTailor}>
          <RefreshCw />
          Tailor again
        </Button>
      </div>
      {part === "changes" ? (
        <Bullets items={r.changes} />
      ) : part === "preview" ? (
        <TailoredPreview job={job} />
      ) : (
        <div className="grid gap-inline">
          {r.lines
            .filter((l) => !l.flag || l.on)
            .map((l, i) => (
              <div key={l.id} className="flex items-start gap-inline">
                <CheckboxField
                  id={`line-${job.id}-${l.id}`}
                  label=""
                  aria-label={`Include line ${i + 1}`}
                  checked={l.on}
                  onCheckedChange={(v) => patch(l, { on: v === true })}
                />
                {l.text.length > 55 ? (
                  <Textarea aria-label={`Line ${i + 1}`} rows={2} value={l.text} onChange={(e) => patch(l, { text: e.target.value })} />
                ) : (
                  <Input aria-label={`Line ${i + 1}`} value={l.text} onChange={(e) => patch(l, { text: e.target.value })} />
                )}
              </div>
            ))}
        </div>
      )}
      <AiOrigin from="your resume and this posting" />
    </div>
  );
}

/** The posting as it was written: paragraphs, short headings and lists. */
function Posting({ text }: { text: string }) {
  const blocks: string[][] = [];
  text
    .split("\n")
    .map((l) => l.trim())
    .forEach((l, i, all) => {
      if (!l) return;
      const bullet = l.startsWith("•");
      const last = blocks[blocks.length - 1];
      if (bullet && last?.[0]?.startsWith("•") && all[i - 1]) last.push(l);
      else blocks.push([l]);
    });
  return (
    <div className="grid gap-inline text-base text-ink">
      {blocks.map((b, i) =>
        b[0]?.startsWith("•") ? (
          <Bullets key={i} items={b.map((l) => l.replace(/^•\s*/, ""))} />
        ) : (
          <p key={i} className={blocks[i + 1]?.[0]?.startsWith("•") ? "font-medium" : undefined}>
            {b[0]}
          </p>
        ),
      )}
    </div>
  );
}

/** What to do with a job sits in the footer: not applying on the left, apply and the resume on the right. The header only asks when an answer is due, with small filled buttons level with the score. The solid colour stays with the one main action, in the footer. */
const YES = "border border-primary/30 bg-primary-soft text-primary-ink hover:border-primary hover:bg-primary-soft";
const NO = "border border-line-strong bg-hover text-ink hover:border-input-hover hover:bg-hover";

/** The button goes away once it is used, so focus moves to its tab instead of getting lost. */
const focusTab = (el: HTMLElement) =>
  document.getElementById(el.closest("[role=tabpanel]")?.getAttribute("aria-labelledby") ?? "")?.focus({ preventScroll: true });

export function JobPanel({
  job,
  list,
  tab,
  onTab,
  onTailor,
  onOpen,
  onClose,
  decide,
  onRemove,
}: {
  job: Job;
  list: Job[];
  tab: PanelTab;
  onTab: (t: PanelTab) => void;
  onTailor: () => void;
  onOpen: (id: string) => void;
  onClose: () => void;
  decide: (s: Status) => void;
  onRemove: () => void;
}) {
  const update = useJobEdit(job.id);
  const busy = job.tailoring;
  const wide = useMedia("(min-width: 1100px)");
  // The empty Tailored resume tab has this button itself, so the footer leaves it out there.
  const ctaInTab = tab === "resume" && !job.resume && !busy;
  const undecided = isUndecided(job);
  useKeys({
    // Apply takes the place of this button when there is a posting to open. With rows selected, the key belongs to them.
    A: () => {
      if (!undecided || !job.url || document.querySelector("tbody [role=checkbox][data-state=checked]")) return false;
      decide("applied");
    },
    1: () => onTab("fit"),
    2: () => onTab("post"),
    3: () => onTab("resume"),
    4: () => onTab("tracking"),
    ARROWDOWN: () => step(1),
    ARROWUP: () => step(-1),
  });
  const index = Math.max(
    0,
    list.findIndex((j) => j.id === job.id),
  );
  const advice = VERDICT[job.verdict];
  const facts: [string, ReactNode, ReactNode][] = [
    ["Company", <Building2 />, job.company],
    ["Place", <MapPin />, <Place location={job.location} />],
    ["Pay", <Banknote />, job.pay || "Not stated"],
    ["Found", <CalendarDays />, <Timestamp value={new Date(job.addedAt)} format="date" />],
    // Glassdoor gives other products no access to its ratings, so this finds the page instead of showing a score.
    ...(job.company === "Added by you"
      ? []
      : [
          [
            "Reviews",
            <Star />,
            <a
              href={`https://www.google.com/search?q=${encodeURIComponent(`"${job.company}" Glassdoor reviews`)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Find on Glassdoor: ${job.company}, opens in a new tab`}
              className="inline-flex items-center gap-control rounded-xs text-primary-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary [&_svg]:size-3.5"
            >
              Find on Glassdoor
              <ExternalLink aria-hidden="true" />
            </a>,
          ] as [string, ReactNode, ReactNode],
        ]),
  ];
  // "Apply." under a pill that already says Apply adds nothing.
  const next = job.blocker || (job.advice.replace(/\.$/, "") === advice ? "" : job.advice);
  const step = (d: number) => {
    const next = list[index + d];
    if (next) onOpen(next.id);
  };
  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      mode={wide ? "push" : "overlay"}
      label="Job details"
      title={job.title}
      meta={
        <div data-job-head className="grid gap-inline">
          <span className="flex flex-wrap items-center gap-x-control">
            <Place before={job.company} location={job.location} />
            {job.pay && <span>· {job.pay}</span>}
          </span>
          <div className="flex flex-wrap items-center gap-control">
            <Score job={job} advice />
            {job.status === "opened" ? (
              <>
                <span className="px-tight font-medium text-ink">Did you apply?</span>
                <div className="flex basis-full flex-wrap items-center gap-control">
                  <Button size="xs" variant="secondary" className={YES} shortcut="A" onClick={() => decide("applied")}>
                    <Check />
                    Yes, applied
                  </Button>
                  <Button size="xs" variant="secondary" className={NO} onClick={() => decide("saved")}>
                    Not yet
                  </Button>
                  <Button size="xs" variant="secondary" className={NO} shortcut="⇧N" onClick={() => decide("skipped")}>
                    <CircleSlash />
                    Not applying
                  </Button>
                </div>
              </>
            ) : (
              !undecided && (
                <>
                  <span className="px-tight font-medium text-ink">
                    <StatusLabel status={job.status} />
                  </span>
                  {tab !== "tracking" && (
                    <Button size="xs" variant="secondary" className={NO} onClick={() => onTab("tracking")}>
                      Change status
                    </Button>
                  )}
                </>
              )
            )}
          </div>
        </div>
      }
      position={{ index, total: list.length }}
      onPrevious={() => step(-1)}
      onNext={() => step(1)}
      footer={
        <div data-toast-avoid data-job-panel className="flex w-full flex-wrap justify-end gap-inline">
          {undecided && (
            <Button
              variant="secondary"
              size="sm"
              shortcut="⇧N"
              className={`mr-auto ${NO}`}
              aria-label="Not applying"
              data-not-applying
              onClick={() => decide("skipped")}
            >
              <CircleSlash />
              <span>Not applying</span>
            </Button>
          )}
          {undecided && !job.url && (
            <Button variant="outline" size="sm" shortcut="A" onClick={() => decide("applied")}>
              <Check />
              Mark applied
            </Button>
          )}
          {job.url && (
            <Button variant="outline" size="sm" shortcut="O" asChild>
              <a href={job.url} target="_blank" rel="noopener" onClick={() => undecided && setTimeout(() => decide("opened"), 50)}>
                <ExternalLink />
                {postingLabel(job)}
                <Kbd>O</Kbd>
              </a>
            </Button>
          )}
          {job.resume && !busy ? (
            <SplitButton
              variant="default"
              shortcut="D"
              onClick={() => void downloadResume(job, "pdf")}
              menuLabel="More download formats"
              menu={<DownloadItems job={job} />}
            >
              <Download />
              Download resume
            </SplitButton>
          ) : (
            !ctaInTab && (
              <Button size="sm" shortcut="T" loading={busy} onClick={onTailor}>
                <FileText />
                Tailor resume
              </Button>
            )
          )}
        </div>
      }
    >
      <Tabs value={tab} onValueChange={(v) => onTab(v as PanelTab)} className="gap-0">
        <TabsList aria-label="Job details">
          <TabsTrigger value="fit">Fit</TabsTrigger>
          <TabsTrigger value="post">Job post</TabsTrigger>
          <TabsTrigger value="resume">Tailored resume</TabsTrigger>
          <TabsTrigger value="tracking">Tracking</TabsTrigger>
        </TabsList>
        <TabsContent value="fit" className="grid gap-group">
          {next && (
            <Section title="What to do">
              <p className="text-base text-ink">{next}</p>
            </Section>
          )}
          <Section title="Why it fits">
            <Bullets items={job.why} />
          </Section>
          <Section title="Missing or unclear">
            <Bullets items={job.gaps} />
          </Section>
          <Section title="Score">
            <ScoreRows parts={job.parts} />
          </Section>
          <AiOrigin from="your resume, your profile and the posting" />
        </TabsContent>
        <TabsContent value="post" className="grid gap-group">
          <Section title="Details">
            <dl className="grid gap-tight text-base">
              {facts.map(([k, icon, v]) => (
                <div key={k} className="grid min-h-6 grid-cols-3 items-center gap-inline">
                  <dt className="flex items-center gap-inline text-ink-2 [&_svg]:size-4 [&_svg]:text-ink-3">
                    {icon}
                    {k}
                  </dt>
                  <dd className="col-span-2 text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section title="Posting">
            <Posting text={job.description} />
          </Section>
        </TabsContent>
        <TabsContent value="resume" className="pt-region">
          {busy ? (
            <p role="status" className="text-base text-ink-2">
              Matching each line to your resume
            </p>
          ) : job.resume ? (
            <Tailored key={`${job.id} ${job.resume.at}`} job={job} resume={job.resume} update={update} onTailor={onTailor} />
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Not tailored yet</EmptyTitle>
                <EmptyDescription>
                  Your own lines get reordered and reworded for this job. Anything your resume doesn’t back up is flagged and left out.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  size="sm"
                  shortcut="T"
                  onClick={(e) => {
                    focusTab(e.currentTarget);
                    onTailor();
                  }}
                >
                  <FileText />
                  Tailor resume
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </TabsContent>
        <TabsContent value="tracking" className="grid gap-group pt-region">
          <Picker
            label="Status"
            value={job.status}
            options={STATUS_OPTIONS}
            render={(v, text) => <StatusLabel status={v}>{text}</StatusLabel>}
            onChange={decide}
          />
          <Field className="gap-inline">
            <FieldLabel htmlFor="notes">Notes</FieldLabel>
            <Textarea id="notes" rows={3} value={job.notes} onChange={(e) => update({ notes: e.target.value })} />
          </Field>
          <Section title="History">
            <ol className="grid gap-tight text-base text-ink-2">
              {[...job.history].reverse().map((h, i) => (
                <li key={i} className="flex justify-between gap-inline">
                  <span className="text-ink">
                    <StatusLabel status={h.status}>
                      {h.status === "new" ? "Found" : h.status === "opened" ? "Posting opened" : undefined}
                    </StatusLabel>
                  </span>
                  <Timestamp value={new Date(h.at)} format="date" />
                </li>
              ))}
            </ol>
          </Section>
          <Button variant="outline" size="sm" className="justify-self-start" onClick={onRemove}>
            <Trash2 />
            Remove job
          </Button>
        </TabsContent>
      </Tabs>
    </SidePanel>
  );
}
