import { Kbd, Tooltip, TooltipContent, TooltipTrigger } from "@twoux/ui";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

type Tip = { key: string; left: number; top: number; width: number; height: number };
/** The search box keeps its key in view: it has the room, and it looks like a field. */
const HAS_KEY = "[data-slot=button]:not([data-shows-key])";

/**
 * Buttons don't show their shortcut key. It appears in a tooltip when a mouse rests on the button, or Tab reaches it.
 * One tooltip for the whole app, so buttons inside TwoUX components have it too.
 */
export function KeyTips() {
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    let over: Element | null = null;
    let tabbed = false;
    let timer = 0;
    const hide = () => {
      clearTimeout(timer);
      setTip(null);
    };
    const show = (el: Element, wait: number) => {
      clearTimeout(timer);
      const key = el.querySelector("kbd")?.textContent;
      if (!key) return;
      timer = window.setTimeout(() => {
        if (!el.isConnected) return;
        const { left, top, width, height } = el.getBoundingClientRect();
        setTip({ key, left, top, width, height });
      }, wait);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = (e.target as Element).closest?.(HAS_KEY) ?? null;
      if (el === over) return;
      over = el;
      hide();
      if (el) show(el, 300);
    };
    const onFocus = (e: FocusEvent) => {
      const el = (e.target as Element).closest?.(HAS_KEY);
      hide();
      if (el && tabbed) show(el, 0);
    };
    // Gone at once, so Escape still closes what is behind it on the first press.
    const onKey = (e: KeyboardEvent) => {
      tabbed = e.key === "Tab";
      clearTimeout(timer);
      flushSync(() => setTip(null));
    };
    const onDown = () => {
      tabbed = false;
      hide();
    };
    const listeners: [string, (e: any) => void][] = [
      ["pointerover", onOver],
      ["focusin", onFocus],
      ["keydown", onKey],
      ["pointerdown", onDown],
      ["scroll", hide],
    ];
    listeners.forEach(([n, f]) => addEventListener(n, f, true));
    return () => {
      clearTimeout(timer);
      listeners.forEach(([n, f]) => removeEventListener(n, f, true));
    };
  }, []);
  if (!tip) return null;
  const { key, ...place } = tip;
  return (
    <Tooltip open>
      <TooltipTrigger asChild>
        <span aria-hidden="true" className="pointer-events-none fixed" style={place} />
      </TooltipTrigger>
      <TooltipContent data-key-tip className="pointer-events-none">
        Shortcut <Kbd>{key}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}
