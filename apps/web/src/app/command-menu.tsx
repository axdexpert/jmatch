import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut, Kbd } from "@twoux/ui";
import { type ReactNode, useState } from "react";
import { type Job, matchesSearch } from "../jobs/model";

/** cmdk draws every item it gets, so it only gets the first jobs that match. */
const MAX_JOBS = 30;

export type Command = { label: string; icon: ReactNode; keys?: string[]; run: () => void };

export function CommandMenu({
  open,
  onOpenChange,
  actions,
  pages,
  jobs,
  onJob,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: Command[];
  pages: Command[];
  jobs: Job[];
  onJob: (job: Job) => void;
}) {
  const [query, setQuery] = useState("");
  const words = query.split(/\s+/).filter(Boolean);
  const found: Job[] = [];
  for (const job of open ? jobs : []) {
    if (words.every((word) => matchesSearch(job, word))) found.push(job);
    if (found.length === MAX_JOBS) break;
  }
  const change = (next: boolean) => {
    if (!next) setQuery("");
    onOpenChange(next);
  };
  const item = ({ label, icon, keys = [], run }: Command) => (
    <CommandItem
      key={label}
      value={label}
      onSelect={() => {
        change(false);
        setTimeout(run, 0);
      }}
    >
      {icon}
      {label}
      {keys.length > 0 && (
        <CommandShortcut>
          {keys.map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
        </CommandShortcut>
      )}
    </CommandItem>
  );
  return (
    <CommandDialog open={open} onOpenChange={change} title="Search" description="Search jobs and actions">
      <CommandInput placeholder="Search jobs and actions" value={query} onValueChange={setQuery} />
      <CommandList>
        <CommandEmpty>No results. Try a company, a job title or “alerts”.</CommandEmpty>
        <CommandGroup heading="Actions">{actions.map(item)}</CommandGroup>
        <CommandGroup heading="Go to">{pages.map(item)}</CommandGroup>
        <CommandGroup heading="Jobs">
          {found.map((job) => (
            <CommandItem
              key={job.id}
              value={`${job.title} ${job.company} ${job.location} ${job.notes} ${job.id}`}
              onSelect={() => {
                change(false);
                onJob(job);
              }}
            >
              <span className="tabular text-ink-2">{job.score}</span>
              <span className="min-w-0 truncate">
                {job.title}, {job.company}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
