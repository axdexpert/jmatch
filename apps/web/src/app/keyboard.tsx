import { type ShortcutGroup, ShortcutSheet, useShortcutsEnabled } from "@twoux/ui";
import { useEffect, useRef } from "react";
import type { Page } from "./navigation";

const TYPING =
  "input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=true], [role=combobox], [role=listbox], [role=menu]";
/** A dialog or menu owns the keys. The job panel is a dialog on narrow screens, and its keys must keep working. */
const blocked = () =>
  [
    ...document.querySelectorAll(
      "[role=dialog][data-state=open], [role=alertdialog][data-state=open], [role=menu][data-state=open], [role=listbox][data-state=open]",
    ),
  ].some((l) => !l.querySelector("[data-job-panel]"));

/**
 * Keys that don't belong to a button. "G M" is a sequence, "⌘Z" needs ⌘ or Ctrl.
 * Runs before button shortcuts, so the T in "G T" never also tailors a resume.
 */
export function useKeys(map: Record<string, () => boolean | void>) {
  const single = useShortcutsEnabled();
  const latest = useRef(map);
  latest.current = map;
  useEffect(() => {
    let prefix = "";
    let timer = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.altKey || ["Shift", "Meta", "Control"].includes(e.key)) return;
      if ((e.target instanceof Element && e.target.closest(TYPING)) || blocked()) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod && !single) return;
      const key = `${mod ? "⌘" : ""}${e.shiftKey && /^[a-z]$/i.test(e.key) ? "⇧" : ""}${e.key.toUpperCase()}`;
      const full = prefix + key;
      prefix = "";
      clearTimeout(timer);
      // In a set of options the arrows choose an option.
      if (key.startsWith("ARROW") && e.target instanceof Element && e.target.closest("[role=radio], [role=separator]")) return;
      const run = latest.current[full];
      if (run) {
        if (run() !== false) e.preventDefault();
        return;
      }
      if (Object.keys(latest.current).some((k) => k.startsWith(`${key} `))) {
        prefix = `${key} `;
        timer = window.setTimeout(() => {
          prefix = "";
        }, 1200);
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [single]);
}

export const GO: { page: Page; label: string; key: string }[] = [
  { page: "matches", label: "Matches", key: "M" },
  { page: "tracker", label: "Tracker", key: "T" },
  { page: "insights", label: "Insights", key: "I" },
  { page: "profile", label: "Profile", key: "P" },
  { page: "alerts", label: "Alerts", key: "A" },
];

export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: "Go to",
    items: [
      { keys: ["⌘", "K"], action: "Search jobs and actions" },
      ...GO.map((g) => ({ keys: ["G", g.key], action: g.label })),
      { keys: ["/"], action: "Search the list" },
      { keys: ["F"], action: "Filter the list" },
    ],
  },
  {
    title: "List",
    items: [
      { keys: ["↓", "J"], action: "Next job" },
      { keys: ["↑", "K"], action: "Previous job" },
      { keys: ["X"], action: "Select job" },
      { keys: ["⇧", "J"], action: "Extend selection" },
      { keys: ["↵"], action: "Open job" },
      { keys: ["Esc"], action: "Close job or clear selection" },
    ],
  },
  {
    title: "Open job",
    items: [
      { keys: ["A"], action: "Mark applied" },
      { keys: ["⇧", "N"], action: "Not applying" },
      { keys: ["O"], action: "Apply, or open the posting" },
      { keys: ["T"], action: "Tailor resume" },
      { keys: ["D"], action: "Download resume (PDF)" },
      { keys: ["1", "2", "3", "4"], action: "Switch tab" },
    ],
  },
  {
    title: "Do",
    items: [
      { keys: ["N"], action: "Check for new jobs" },
      { keys: ["C"], action: "Score a job, or track one" },
      { keys: ["⇧", "E"], action: "Export CSV" },
      { keys: ["⌘", "↵"], action: "Save or submit" },
      { keys: ["⌘", "Z"], action: "Undo" },
    ],
  },
];

/** For narrow windows, where the sidebar and its popover are away. */
export const Shortcuts = () => <ShortcutSheet groups={SHORTCUTS} />;
