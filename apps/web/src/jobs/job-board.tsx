import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  Timestamp,
} from "@twoux/ui";
import { Ellipsis, GripVertical } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { announcements, collision, COLUMNS, columnCoordinates, columnFrom, jobFrom } from "./board-drag";
import { Score, StatusLabel } from "./marks";
import { type Job, STATUS, type Status } from "./model";
import { Place } from "./place";

/** A column draws this many cards, and as many again each time someone asks for more. */
const BATCH = 50;

type Props = {
  jobs: Job[];
  selected: string | null;
  onOpen: (id: string) => void;
  hrefOf: (id: string) => string;
  onMove: (id: string, status: Status) => void;
};

/** The tracker as columns. A card moves by dragging, from the keyboard, or from its menu. */
export function JobBoard({ jobs, selected, onOpen, hrefOf, onMove }: Props) {
  const [dragged, setDragged] = useState<Job | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnCoordinates }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: "Press Space to pick up the job, the arrow keys to change column, Space to drop it, Escape to put it back.",
        },
      }}
      onDragStart={({ active }) => setDragged(jobFrom(active))}
      onDragCancel={() => setDragged(null)}
      onDragEnd={({ active, over }) => {
        setDragged(null);
        const status = columnFrom(over);
        // Another tab can have moved or removed the job while it was in the air.
        const job = jobs.find(({ id }) => id === active.id);
        if (job && status && status !== job.status) onMove(job.id, status);
      }}
    >
      <div data-board-scroller className="scroll-px-3 overflow-x-auto p-page">
        <div className="grid gap-inline md:min-w-240 md:grid-cols-5">
          {COLUMNS.map((status) => (
            <Column key={status} status={status} jobs={jobs.filter((job) => job.status === status)} dragged={dragged}>
              {(job) => (
                <JobCard key={job.id} job={job} selected={job.id === selected} href={hrefOf(job.id)} onOpen={onOpen} onMove={onMove} />
              )}
            </Column>
          ))}
        </div>
      </div>
      <DragOverlay>
        {dragged && (
          <Frame className="cursor-grabbing shadow-pop">
            <p className="text-base font-medium text-ink">{dragged.title}</p>
            <p className="text-sm text-ink-2">{dragged.company}</p>
          </Frame>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  jobs,
  dragged,
  children,
}: {
  status: Status;
  jobs: Job[];
  dragged: Job | null;
  children: (job: Job) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const [most, setMost] = useState(BATCH);
  const target = dragged !== null && dragged.status !== status;
  const heading = `column-${status}`;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={heading}
      className={cn(
        "flex min-w-0 flex-col gap-inline rounded-sm border border-transparent bg-surface-2 p-inline md:min-h-96",
        target && "border-dashed border-primary",
        target && isOver && "border-solid bg-primary-soft",
      )}
    >
      <h2 id={heading} className="flex items-center gap-inline text-sm font-medium text-ink">
        <StatusLabel status={status} />
        <span className="tabular font-normal text-ink-2">{jobs.length}</span>
      </h2>
      {jobs.length > 0 ? (
        <ul className="grid gap-inline">{jobs.slice(0, most).map(children)}</ul>
      ) : (
        <p className="text-sm text-ink-2">No jobs</p>
      )}
      {jobs.length > most && (
        <Button variant="ghost" size="sm" onClick={() => setMost(most + BATCH)}>
          Show {Math.min(BATCH, jobs.length - most)} more
        </Button>
      )}
    </section>
  );
}

function JobCard({
  job,
  selected,
  href,
  onOpen,
  onMove,
}: { job: Job; selected: boolean; href: string } & Pick<Props, "onOpen" | "onMove">) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useDraggable({ id: job.id, data: { job } });
  const place = useRef<HTMLLIElement>(null);
  // Opening a job makes room for its panel, which can push its card out of sight.
  useEffect(() => {
    const scroller = place.current?.closest("[data-board-scroller]");
    if (!selected || !scroller) return;
    // Runs once straight away, and again while the panel takes its width.
    const resize = new ResizeObserver(() => place.current?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    resize.observe(scroller);
    return () => resize.disconnect();
  }, [selected]);
  return (
    <li ref={place}>
      <Frame ref={setNodeRef} className={cn(selected && "border-primary bg-selected", isDragging && "opacity-40")}>
        <div className="flex items-start gap-hair">
          <a
            href={href}
            aria-current={selected || undefined}
            className="min-w-0 flex-1 rounded-xs text-base font-medium wrap-break-word text-ink underline-offset-2 hover:underline"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              onOpen(job.id);
            }}
          >
            {job.title}
          </a>
          <Button
            ref={setActivatorNodeRef}
            variant="ghost"
            size="icon-xs"
            className="cursor-grab touch-none"
            {...attributes}
            {...listeners}
            aria-label={`Drag ${job.title} at ${job.company}`}
          >
            <GripVertical />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label={`Move ${job.title} at ${job.company}`}>
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Move to</DropdownMenuLabel>
              {COLUMNS.filter((status) => status !== job.status).map((status) => (
                <DropdownMenuItem key={status} onSelect={() => onMove(job.id, status)}>
                  <StatusLabel status={status}>{STATUS[status]}</StatusLabel>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="text-sm text-ink-2">
          <Place before={job.company} location={job.location} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-tight text-sm text-ink-2">
          <Score job={job} />
          {job.appliedAt && <Timestamp value={new Date(job.appliedAt)} format="date" short />}
        </div>
      </Frame>
    </li>
  );
}

const Frame = ({ className, ...props }: ComponentProps<"article">) => (
  <article className={cn("grid gap-tight rounded-sm border border-line bg-surface p-inline shadow-card", className)} {...props} />
);
