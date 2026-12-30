import { type Announcements, type CollisionDetection, type KeyboardCoordinateGetter, pointerWithin } from "@dnd-kit/core";
import { type Job, LIST_STATUSES, STATUS, type Status } from "./model";

/** In the order an application moves through them. */
export const COLUMNS = LIST_STATUSES.tracker;
export const columnFrom = (over: { id: unknown } | null): Status | undefined => COLUMNS.find((status) => status === over?.id);
export const jobFrom = (active: { data: { current?: Record<string, unknown> } }) => active.data.current?.["job"] as Job;

/** A drop lands on the column under the pointer or, for a keyboard drag, under the top of the card. */
export const collision: CollisionDetection = (args) => {
  const { left, width, top } = args.collisionRect;
  return pointerWithin({ ...args, pointerCoordinates: args.pointerCoordinates ?? { x: left + width / 2, y: top + 1 } });
};

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** An arrow key moves the card a whole column, not a few pixels. */
export const columnCoordinates: KeyboardCoordinateGetter = (event, { context: { active, over, droppableRects, collisionRect } }) => {
  const step = STEP[event.code];
  if (!step || !active || !collisionRect) return undefined;
  event.preventDefault();
  // `over` isn't there until the drag has been drawn once, so an early key press starts from the job's own column.
  const from = COLUMNS.indexOf(columnFrom(over) ?? jobFrom(active).status);
  const target = COLUMNS[Math.max(0, Math.min(COLUMNS.length - 1, from + step))];
  const rect = target && droppableRects.get(target);
  if (!rect) return undefined;
  // The top edge: aiming lower makes dnd-kit scroll the page instead of moving the card.
  return { x: rect.left + (rect.width - collisionRect.width) / 2, y: rect.top };
};

const place = (status: Status) => `${STATUS[status]}, column ${COLUMNS.indexOf(status) + 1} of ${COLUMNS.length}`;

export const announcements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${jobFrom(active).title}.`,
  onDragOver: ({ over }) => {
    const column = columnFrom(over);
    return column ? place(column) : "Not over a column.";
  },
  onDragEnd: ({ active, over }) => {
    const column = columnFrom(over);
    const { title, status } = jobFrom(active);
    return column && column !== status ? `${title} moved to ${place(column)}.` : `${title} put back.`;
  },
  onDragCancel: ({ active }) => `${jobFrom(active).title} put back.`,
};
