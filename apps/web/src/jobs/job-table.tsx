import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  type BulkAction,
  BulkActionBar,
  Button,
  Checkbox,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Table,
  TableBody,
  TableCell,
  TableGroupRow,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
  Timestamp,
  useRowKeyboard,
} from "@twoux/ui";
import { Check, ChevronDown, CircleSlash, Download, Ellipsis, ExternalLink, FileText, PanelRightOpen, Trash2, Undo2 } from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { useKeys } from "../app/keyboard";
import { Picker, useMedia } from "../lib/shared";
import { DownloadItems } from "./download";
import { GROUP_BAND, GroupIcon, Score, StatusLabel } from "./marks";
import { type Group, isUndecided, type Job, nextSort, plural, postingLabel, type Sort, STATUS_OPTIONS, type Status } from "./model";
import { Place } from "./place";
import { useRowInView, useVirtualRows } from "./use-virtual-rows";

type Props = {
  label: string;
  groups: Group[];
  /** Changes when the list is sorted or filtered another way, not when jobs come and go. */
  order: string;
  selected: string | null;
  onOpen: (id: string) => void;
  tracker?: boolean;
  sort: Sort | null;
  onSort: (s: Sort | null) => void;
  /** The address of a job, for its link. */ hrefOf: (id: string) => string;
  checked: string[];
  onCheck: (ids: string[]) => void;
  actions: JobActions;
};
/** Everything that can be done to one job or many. A row's menu passes one id, the bulk bar passes the selection. */
export type JobActions = {
  decide: (ids: string[], s: Status) => void;
  tailor: (ids: string[]) => void;
  remove: (ids: string[]) => void;
  exportCsv: (ids: string[]) => void;
};

function RowMenu({
  job,
  tracker,
  disabled,
  onOpen,
  actions,
}: {
  job: Job;
  tracker?: boolean;
  disabled: boolean;
  onOpen: () => void;
  actions: JobActions;
}) {
  const ids = [job.id];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${job.title} at ${job.company}`} disabled={disabled}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onOpen}>
          <PanelRightOpen />
          Open job
        </DropdownMenuItem>
        {job.url && (
          <DropdownMenuItem asChild onSelect={() => isUndecided(job) && setTimeout(() => actions.decide(ids, "opened"), 50)}>
            <a href={job.url} target="_blank" rel="noopener">
              <ExternalLink />
              {postingLabel(job)}
            </a>
          </DropdownMenuItem>
        )}
        {job.resume ? (
          <DownloadItems job={job} />
        ) : (
          <DropdownMenuItem
            onSelect={() => {
              onOpen();
              actions.tailor(ids);
            }}
          >
            <FileText />
            Tailor resume
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {tracker ? (
          <DropdownMenuItem onSelect={() => actions.decide(ids, "saved")}>
            <Undo2 />
            Move back to Matches
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onSelect={() => actions.decide(ids, "applied")}>
              <Check />
              Mark applied
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.decide(ids, "skipped")}>
              <CircleSlash />
              Not applying
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(ids)}>
          <Trash2 />
          Remove job
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** From here on it is worth saying that only part of the list is drawn. */
const LONG = 200;

type Line = { key: string; group: Group & { id: Exclude<Group["id"], "all"> } } | { key: string; job: Job; index: number };
const isJobKey = (key: string) => key.startsWith("job:");

export function JobTable({ label, groups, order, selected, onOpen, tracker, sort, onSort, checked, onCheck, actions, hrefOf }: Props) {
  const jobs = groups.flatMap((g) => g.jobs);
  // ⇧J calls this twice in one keypress, so each call builds on the one before it.
  const latest = useRef(checked);
  latest.current = checked;
  const toggle = (id: string, on = !latest.current.includes(id)) => {
    latest.current = on ? [...new Set([...latest.current, id])] : latest.current.filter((x) => x !== id);
    onCheck(latest.current);
  };
  const keys = useRowKeyboard({
    count: jobs.length,
    onToggle: (i, v) => {
      const job = jobs[i];
      if (job) toggle(job.id, v);
    },
    onOpen: (i) => {
      const job = jobs[i];
      if (job) onOpen(job.id);
    },
    onClear: () => onCheck([]),
    selected: checked.length,
  });
  const [confirm, setConfirm] = useState(false);
  const n = checked.length;
  const remove = () => (n > 1 ? setConfirm(true) : actions.remove(checked));
  const checkedIds = new Set(checked);
  const untailored = jobs.filter((j) => checkedIds.has(j.id) && !j.resume).map((j) => j.id);
  const tailorAction: BulkAction = {
    label: n === 1 ? "Tailor resume" : "Tailor resumes",
    icon: <FileText />,
    shortcut: "T",
    disabled: !untailored.length,
    onSelect: () => actions.tailor(untailored),
  };
  const removeAction: BulkAction = { label: n === 1 ? "Remove job" : "Remove jobs", icon: <Trash2 />, destructive: true, onSelect: remove };
  const bulk: BulkAction[] = tracker
    ? [tailorAction, { label: "Export CSV", icon: <Download />, shortcut: "⇧E", onSelect: () => actions.exportCsv(checked) }, removeAction]
    : [
        { label: "Mark applied", icon: <Check />, shortcut: "A", onSelect: () => actions.decide(checked, "applied") },
        { label: "Not applying", icon: <CircleSlash />, shortcut: "⇧N", onSelect: () => actions.decide(checked, "skipped") },
        tailorAction,
        removeAction,
      ];
  const roomy = useMedia("(min-width: 700px)");
  const full = roomy && !selected;
  // Company and place get their own columns when they fit; with less room, place folds under company, then both fold under the title.
  const ownCompany = useMedia("(min-width: 960px)") && !selected;
  const ownPlace = useMedia("(min-width: 1200px)") && !selected;
  const at = jobs.findIndex((j) => j.id === selected);

  // Headings and jobs in one run, which is what is scrolled through.
  const lines: Line[] = [];
  let index = 0;
  for (const group of groups) {
    if (group.id !== "all") lines.push({ key: `group:${group.id}`, group: { ...group, id: group.id } });
    for (const job of group.jobs) lines.push({ key: `job:${job.id}`, job, index: index++ });
  }
  const allKeys = lines.map(({ key }) => key).join(" ");
  const lineKeys = useMemo(() => allKeys.split(" "), [allKeys]);
  const root = useRef<HTMLDivElement>(null);
  const virtual = useVirtualRows({ root, keys: lineKeys, isAnchor: isJobKey, rowHeight: ownPlace ? 36 : ownCompany ? 47 : 45, order });
  const focusedJob = jobs[keys.focused];

  // The open job and the focused row are the same row, whichever one moved.
  useEffect(() => {
    if (at >= 0) keys.setFocused(at);
  }, [selected, at]);
  const focusedId = useRef<string | undefined>(undefined);
  useEffect(() => {
    const j = jobs[keys.focused];
    focusedId.current = j?.id;
    if (selected && j && j.id !== selected) onOpen(j.id);
  }, [keys.focused]);
  // Focus is a position, and jobs coming in move the positions. It stays with the job.
  useEffect(() => {
    const moved = jobs.findIndex(({ id }) => id === focusedId.current);
    if (moved >= 0) keys.setFocused(moved);
    else focusedId.current = jobs[keys.focused]?.id;
  }, [lineKeys]);
  useRowInView(virtual, lineKeys, at >= 0 ? `job:${selected}` : focusedJob && `job:${focusedJob.id}`);

  // The arrows, J and K start the list from anywhere on the page; from then on the list and the panel handle them.
  const start = (key: string) => () => {
    const body = document.querySelector<HTMLElement>("tbody[data-focus-fallback]");
    if (selected || !body || body.contains(document.activeElement)) return false;
    body.focus();
    body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  };
  useKeys({ J: start("j"), K: start("k"), ARROWDOWN: start("j"), ARROWUP: start("k") });

  const cols = 4 + (ownCompany ? 1 : 0) + (ownPlace ? 1 : 0) + (tracker ? (roomy ? 1 : 0) + (full ? 1 : 0) : full ? 2 : 0);
  const row = (j: Job, i: number, line: number) => (
    <TableRow
      key={j.id}
      {...keys.rowProps(i)}
      // Without it TwoUX leaves scrolling to this table, which knows about the rows that aren't drawn.
      data-row-index={undefined}
      ref={virtual.measureElement}
      data-index={line}
      aria-rowindex={line + 2}
      data-state={selected === j.id || checkedIds.has(j.id) ? "selected" : undefined}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("a, button, [role=listbox], [role=option], [role=menu], [data-own-click]")) onOpen(j.id);
      }}
      className="cursor-default"
    >
      <TableCell data-own-click className="w-9">
        <Checkbox
          aria-label={`Select ${j.title} at ${j.company}`}
          checked={checkedIds.has(j.id)}
          onCheckedChange={(v) => toggle(j.id, v === true)}
        />
      </TableCell>
      <TableCell className="w-16">
        <Score job={j} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <div className="flex flex-wrap items-center gap-x-inline">
          <a
            href={hrefOf(j.id)}
            className="rounded-xs py-hair font-medium text-ink underline-offset-2 hover:underline"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              onOpen(j.id);
            }}
          >
            {j.title}
          </a>
          {!tracker && j.status === "saved" && <Badge variant="secondary">Saved</Badge>}
          {j.resume && <Badge variant="outline">Resume ready</Badge>}
        </div>
        {!ownCompany && (
          <div className="text-ink-2">
            <Place before={j.company} location={j.location} />
          </div>
        )}
      </TableCell>
      {ownCompany && (
        <TableCell className="text-ink">
          <div className="max-w-48 truncate" title={j.company}>
            {j.company}
          </div>
          {!ownPlace && j.location && (
            <div className="text-ink-2">
              <Place location={j.location} />
            </div>
          )}
        </TableCell>
      )}
      {ownPlace && (
        <TableCell className="text-ink-2">
          <Place location={j.location} />
        </TableCell>
      )}
      {tracker && roomy && (
        <TableCell className="w-44">
          <Picker
            small
            hideLabel
            label={`Status of ${j.title} at ${j.company}`}
            value={j.status}
            options={STATUS_OPTIONS}
            render={(v, text) => <StatusLabel status={v}>{text}</StatusLabel>}
            onChange={(v) => actions.decide([j.id], v)}
          />
        </TableCell>
      )}
      {tracker && full && (
        <TableCell className="w-32 text-ink-2">
          {j.appliedAt ? <Timestamp value={new Date(j.appliedAt)} format="date" short /> : "Not applied"}
        </TableCell>
      )}
      {!tracker && full && (
        <>
          <TableCell className="text-ink-2">{j.pay || "Not stated"}</TableCell>
          <TableCell className="w-24 text-ink-2">
            <Timestamp value={new Date(j.addedAt)} short />
          </TableCell>
        </>
      )}
      <TableCell data-own-click className="w-10 text-right">
        <RowMenu job={j} tracker={tracker} disabled={n > 0} onOpen={() => onOpen(j.id)} actions={actions} />
      </TableCell>
    </TableRow>
  );
  // Matches come best score first until another column is chosen. Its groups keep their order; sorting works inside each one.
  const now = sort ?? (tracker ? null : { by: "score", dir: "desc" as const });
  const head = (by: string, name: string, width?: string) => (
    <TableSortHead className={width} sorted={now?.by === by ? now.dir : false} onSort={() => onSort(nextSort(now, by))}>
      {name}
    </TableSortHead>
  );
  const drawn = virtual.getVirtualItems();
  const above = (drawn[0]?.start ?? 0) - (drawn[0] ? virtual.options.scrollMargin : 0);
  const below = virtual.getTotalSize() + virtual.options.scrollMargin - (drawn.at(-1)?.end ?? virtual.options.scrollMargin);
  const space = (height: number) =>
    height > 0 && (
      <tr aria-hidden="true" style={{ "--h": `${height}px` } as CSSProperties} className="h-(--h)">
        <td colSpan={cols} className="p-0" />
      </tr>
    );
  return (
    <div ref={root} data-full-width className="border-b border-line">
      <BulkActionBar count={n} noun={n === 1 ? "job" : "jobs"} onClear={() => onCheck([])} actions={bulk} className="px-page">
        {tracker && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                Change status
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {STATUS_OPTIONS.filter(([v]) => v !== "new" && v !== "opened").map(([v, t]) => (
                <DropdownMenuItem key={v} onSelect={() => actions.decide(checked, v)}>
                  <StatusLabel status={v}>{t}</StatusLabel>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </BulkActionBar>
      {/* Fixed columns: sized by what is in them, they would shift as rows scroll in. Nothing sticks out sideways, so the header can stick to the page. */}
      <Table aria-label={label} aria-rowcount={lines.length + 1} className="table-fixed" containerClassName="overflow-x-visible">
        <TableHeader>
          <TableRow>
            <TableHead className="w-9">
              <Checkbox
                aria-label="Select all jobs"
                checked={n > 0 && n === jobs.length ? true : n > 0 ? "indeterminate" : false}
                onCheckedChange={(v) => onCheck(v ? jobs.map((j) => j.id) : [])}
              />
            </TableHead>
            {head("score", "Score", "w-22")}
            {head("title", "Job")}
            {ownCompany && head("company", "Company", "w-48")}
            {ownPlace && head("place", "Place", "w-44")}
            {tracker && roomy && head("status", "Status", "w-48")}
            {tracker && full && head("applied", "Applied", "w-32")}
            {!tracker && full && (
              <>
                {head("pay", "Pay", "w-48")}
                {head("found", "Found", "w-24")}
              </>
            )}
            <TableHead className="w-14">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody {...keys.bodyProps}>
          {space(above)}
          {drawn.map(({ index }) => {
            const line = lines[index];
            if (!line) return null;
            if ("job" in line) return row(line.job, line.index, index);
            const { id, label, jobs } = line.group;
            return (
              <TableGroupRow key={line.key} label={label} count={jobs.length} colSpan={cols} className={GROUP_BAND[id]}>
                <GroupIcon id={id} />
              </TableGroupRow>
            );
          })}
          {space(below)}
        </TableBody>
      </Table>
      {lines.length > LONG && (
        <p
          data-drawn
          className="tabular sticky bottom-0 z-10 flex flex-wrap gap-x-inline border-t border-line bg-surface px-page py-control text-sm text-ink-2"
        >
          <span className="font-medium text-ink">{jobs.length.toLocaleString("en-GB")} jobs</span>
          <span>{drawn.length} rows drawn. The rest are added as you scroll.</span>
        </p>
      )}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {plural(n, "job")}?</AlertDialogTitle>
            <AlertDialogDescription>
              Their notes, history and tailored resumes go too. You can undo this straight after.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep jobs</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => actions.remove(checked)}>
              Remove jobs
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
