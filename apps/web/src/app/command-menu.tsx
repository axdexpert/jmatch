import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut, Kbd } from "@twoux/ui";
import type { ReactNode } from "react";
import type { Job } from "../jobs/model";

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
  const item = ({ label, icon, keys = [], run }: Command) => (
    <CommandItem
      key={label}
      value={label}
      onSelect={() => {
        onOpenChange(false);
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
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search" description="Search jobs and actions">
      <CommandInput placeholder="Search jobs and actions" />
      <CommandList>
        <CommandEmpty>No results. Try a company, a job title or “alerts”.</CommandEmpty>
        <CommandGroup heading="Actions">{actions.map(item)}</CommandGroup>
        <CommandGroup heading="Go to">{pages.map(item)}</CommandGroup>
        <CommandGroup heading="Jobs">
          {jobs.map((job) => (
            <CommandItem
              key={job.id}
              value={`${job.title} ${job.company} ${job.id}`}
              onSelect={() => {
                onOpenChange(false);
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
