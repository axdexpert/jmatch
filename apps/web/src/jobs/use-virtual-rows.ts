import { useVirtualizer } from "@tanstack/react-virtual";
import { type RefObject, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";

/** The table header stays in view and covers this much of the list. */
const HEAD = 36;

/**
 * Draws only the rows on screen, in a list that changes while someone reads it.
 * New rows above the ones in view would push those down, so the page scrolls along and they stay where they are.
 */
export function useVirtualRows({
  root,
  keys,
  isAnchor,
  rowHeight,
  order,
}: {
  root: RefObject<HTMLElement | null>;
  /** One for each row, the same row always having the same one. */
  keys: string[];
  /** Whether a row can be held in place. Group headings can't: rows move in under them. */
  isAnchor: (key: string) => boolean;
  /** A first guess. Rows are measured once they are drawn. */
  rowHeight: number;
  /** Changes when someone sorts or filters. Then the list starts from the top. */
  order: string;
}) {
  const scroller = () => root.current?.closest("main") ?? null;
  const [margin, setMargin] = useState(0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const virtual = useVirtualizer({
    count: keys.length,
    getScrollElement: scroller,
    getItemKey: (index) => keys[index] ?? index,
    estimateSize: () => rowHeight,
    overscan: 8,
    scrollMargin: margin,
    scrollPaddingStart: HEAD,
  });

  // Read before this update is drawn. Measuring its rows can already scroll the page.
  const scrolled = scroller()?.scrollTop ?? 0;
  const last = useRef({ order, keys, rows: virtual.measurementsCache });
  useLayoutEffect(() => {
    const element = scroller();
    const body = root.current?.querySelector("tbody");
    if (!element || !body) return;
    setMargin(Math.round(body.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop));

    const before = last.current;
    // Takes in the rows measured just now, for the first time.
    virtual.getTotalSize();
    const rows = virtual.measurementsCache;
    last.current = { order, keys, rows };
    if (before.keys === keys) return;

    const top = scrolled + HEAD;
    const first = before.rows[0];
    if (!first || top <= first.start) return;
    let target: number | undefined;
    if (before.order !== order) target = first.start - HEAD;
    else {
      const now = new Map(keys.map((key, index) => [key, index]));
      const held = before.rows.find(({ end, key }) => end > top && isAnchor(String(key)) && now.has(String(key)));
      const moved = held && rows[now.get(String(held.key)) ?? -1];
      if (held && moved) target = scrolled + moved.start - held.start;
    }
    if (target === undefined || target === element.scrollTop) return;
    element.scrollTop = target;
    // Told now rather than by the scroll event, which comes a frame late and would show a gap.
    virtual.scrollOffset = element.scrollTop;
    redraw();
  });

  return virtual;
}

/** Keeps a row in view when someone moves to it, but not when the list moves around it. */
export function useRowInView(virtual: { scrollToIndex: (index: number) => void }, keys: string[], key: string | undefined) {
  useEffect(() => {
    const index = key === undefined ? -1 : keys.indexOf(key);
    if (index >= 0) virtual.scrollToIndex(index);
  }, [key]);
}
