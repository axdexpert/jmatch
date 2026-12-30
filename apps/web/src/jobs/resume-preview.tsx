import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@twoux/ui";
import { Check, FileText, Maximize2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Profile } from "../api";
import { type Block, layOut } from "../lib/resume-files";
import { type Job, plural } from "./model";

const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const KIND: Record<string, string> = { pdf: "PDF", docx: "Word", txt: "Text", md: "Text" };

/** What the resume is called and where it came from. */
export function describeResume({ file, resume }: Profile): { name: string; details: string } {
  if (!file)
    return resume.startsWith("Marta Reis\n")
      ? { name: "Sample resume", details: "Upload yours to replace it" }
      : { name: "Your resume", details: "Pasted as text" };
  const added = new Date(file.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return {
    name: file.name,
    details: [KIND[file.name.split(".").pop()?.toLowerCase() ?? ""], file.pages && plural(file.pages, "page"), size(file.size), `${added}`]
      .filter(Boolean)
      .join(", "),
  };
}

/** Lays plain resume text out as a page: the first line is the name, a short line that opens a block is a heading. */
function TextPage({ text }: { text: string }) {
  const out: ReactNode[] = [];
  text
    .trim()
    .split(/\n\s*\n/)
    .forEach((block, b) =>
      block
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((line, i, lines) => {
          const key = `${b}-${i}`;
          const bullet = line.match(/^[•▪●*–-]\s+(.*)/)?.[1];
          if (!b && !i)
            out.push(
              <p key={key} className="text-lg font-semibold text-ink">
                {line}
              </p>,
            );
          else if (!i && lines.length > 1 && line.length < 40 && !/[|,.@\d]/.test(line))
            out.push(
              <p key={key} className="mt-inline border-b border-line font-semibold text-ink">
                {line}
              </p>,
            );
          else if (line.includes(" | ") && b)
            out.push(
              <p key={key} className="mt-tight font-medium text-ink">
                {line}
              </p>,
            );
          else
            out.push(
              <p key={key} className={bullet ? "pl-inline text-ink" : "text-ink"}>
                {bullet ? `• ${bullet}` : line}
              </p>,
            );
        }),
    );
  return (
    <div data-resume-page className="grid gap-hair border border-line bg-surface p-region text-sm shadow-xs">
      {out}
    </div>
  );
}

function Pages({ profile: { file, resume } }: { profile: Profile }) {
  if (!file?.images?.length) return <TextPage text={resume} />;
  return (
    <div className="grid gap-inline">
      {file.images.map((src, i) => (
        <img
          key={i}
          data-resume-page
          src={src}
          alt={`Page ${i + 1} of ${file.pages} of ${file.name}`}
          className="w-full border border-line shadow-xs"
        />
      ))}
      {(file.pages ?? 0) > file.images.length && (
        <p className="text-sm text-ink-2">{`The preview shows the first ${file.images.length} of ${file.pages} pages. The text has all of them.`}</p>
      )}
    </div>
  );
}

/** A tailored resume laid out like its download: only the lines that are kept, in the same order. */
function TailoredPage({ job }: { job: Job }) {
  const style: Record<Block["type"], string> = {
    name: "text-lg font-semibold",
    heading: "mt-inline border-b border-line font-semibold",
    job: "mt-tight font-medium",
    item: "ml-region list-item list-disc pl-hair",
    text: "",
  };
  return (
    <div data-resume-page className="grid gap-hair border border-line bg-surface p-region text-sm text-ink shadow-xs">
      {job.resume &&
        layOut(job.resume).map(({ type, text }, i) => (
          <p key={i} className={style[type]}>
            {text}
          </p>
        ))}
    </div>
  );
}

/** The larger view of a resume. */
export function ResumeDialog({
  open,
  onOpenChange,
  title,
  details,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  details: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader className="min-w-0">
          <DialogTitle title={title} className="truncate pr-region">
            {title}
          </DialogTitle>
          <DialogDescription>{details}</DialogDescription>
        </DialogHeader>
        <div
          data-resume-full
          role="region"
          aria-label="Resume pages"
          tabIndex={0}
          className="min-w-0 overflow-y-auto rounded-sm border border-line bg-surface-2 p-inline focus-visible:outline-2 focus-visible:outline-primary"
        >
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A resume as it looks, small where it stands and larger in a dialog. */
function Preview({
  title,
  details,
  caption,
  scroll,
  children,
}: {
  title: string;
  details: string;
  caption: string;
  /** Keeps a long resume in its own box. The job panel already scrolls. */ scroll?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div data-resume-frame className="overflow-hidden rounded-sm border border-line bg-surface-2">
      <div className="flex items-center justify-between gap-inline border-b border-line bg-surface px-inline py-tight">
        <p className="min-w-0 text-sm text-ink-2">{caption}</p>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
          <Maximize2 />
          View larger
        </Button>
      </div>
      <div
        data-resume-preview
        role="region"
        aria-label="Resume preview"
        tabIndex={scroll ? 0 : undefined}
        className={`p-inline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${scroll ? "max-h-96 overflow-y-auto" : ""}`}
      >
        {children}
      </div>
      <ResumeDialog open={open} onOpenChange={setOpen} title={title} details={details}>
        {children}
      </ResumeDialog>
    </div>
  );
}

export function ResumePreview({ profile }: { profile: Profile }) {
  const { name, details } = describeResume(profile);
  return (
    <Preview
      scroll
      title={name}
      details={details}
      caption={profile.file?.images?.length ? "Your file as uploaded." : "The text of your resume, laid out simply."}
    >
      <Pages profile={profile} />
    </Preview>
  );
}
export const TailoredPreview = ({ job }: { job: Job }) => (
  <Preview
    title={`Resume for ${job.company}`}
    details={job.title}
    caption="As downloaded: one column, real text and standard headings, so applicant tracking systems (ATS) can read it."
  >
    <TailoredPage job={job} />
  </Preview>
);

/** The resume in use, filled in green so it is seen at a glance. Buttons that act on it go inside. */
export function AttachedResume({ profile, children }: { profile: Profile; children?: ReactNode }) {
  const { name, details } = describeResume(profile);
  return (
    <div data-attached className="flex min-w-0 items-center gap-inline rounded-sm border border-ok-line bg-ok-bg p-inline">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xs border border-line bg-surface text-c1">
        <FileText className="size-5" />
      </span>
      <div className="grid min-w-0 flex-1">
        <span title={name} className="truncate text-base font-medium text-ink">
          {name}
        </span>
        <span className="flex flex-wrap items-center gap-x-control text-sm text-ink-2">
          <span className="inline-flex items-center gap-hair font-medium text-ok">
            <Check aria-hidden="true" className="size-3.5" />
            Added
          </span>
          {details}
        </span>
      </div>
      {children}
    </div>
  );
}
