import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { JobPatch } from "../api";
import { editJobMutation } from "../api/@tanstack/react-query.gen";
import { saveChange, showEdit } from "./queries";

const PAUSE_MS = 400;

const combine = (a: JobPatch, b: JobPatch): JobPatch => {
  const lines = new Map([...(a.lines ?? []), ...(b.lines ?? [])].map((line) => [line.id, line]));
  return { ...a, ...b, ...(lines.size > 0 && { lines: [...lines.values()] }) };
};

/**
 * Saves typing in a job without a Save button. The page shows each keystroke at once,
 * and what changed is sent when the typing pauses, or when another job opens.
 */
export function useJobEdit(id: string): (patch: JobPatch) => void {
  const client = useQueryClient();
  const unsent = useRef<{ id: string; patch: JobPatch } | null>(null);
  const timer = useRef<number>(undefined);
  const { mutate } = useMutation({
    ...editJobMutation(),
    // An answer to older typing must not replace what was typed since.
    onSuccess: (change, { path }) => {
      if (unsent.current?.id !== path.id) saveChange(client, change);
    },
  });

  const send = useRef(() => {});
  send.current = () => {
    window.clearTimeout(timer.current);
    if (!unsent.current) return;
    const { id, patch } = unsent.current;
    unsent.current = null;
    mutate({ path: { id }, body: patch });
  };
  useEffect(() => () => send.current(), [id]);

  return (patch) => {
    showEdit(client, id, patch);
    unsent.current = { id, patch: combine(unsent.current?.patch ?? {}, patch) };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => send.current(), PAUSE_MS);
  };
}
