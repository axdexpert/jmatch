import { toast } from "@twoux/ui";

/** One undo at a time, from its message or with ⌘Z. */
let last: { undo: () => void; toastId: string | number } | null = null;

export function undoable(message: string, undo: () => void): void {
  if (last) toast.dismiss(last.toastId);
  last = { undo, toastId: toast.success(message, { action: { label: "Undo", onClick: () => void undoLast() } }) };
}

/** False when there is nothing to undo. */
export function undoLast(): boolean {
  if (!last) return false;
  const { undo, toastId } = last;
  last = null;
  toast.dismiss(toastId);
  undo();
  return true;
}

export function forgetUndo(): void {
  last = null;
  toast.dismiss();
}
