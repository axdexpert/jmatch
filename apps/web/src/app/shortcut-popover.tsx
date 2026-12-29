import {
  Button,
  Kbd,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useShortcutSettings,
} from "@twoux/ui";
import { Keyboard } from "lucide-react";
import { SHORTCUTS } from "./keyboard";

/** The shortcut list beside its button, one tab per task. It opens on the tab for what is on screen. */
export function ShortcutPopover({
  open,
  onOpenChange,
  start,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Title of the tab to open on. */ start: string;
}) {
  const { enabled, setEnabled } = useShortcutSettings();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Show keyboard shortcuts">
          <Keyboard />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" aria-label="Keyboard shortcuts" className="grid w-96 gap-inline p-region">
        <h2 className="text-md font-semibold text-ink">Keyboard shortcuts</h2>
        <Tabs defaultValue={start} className="gap-inline">
          <TabsList aria-label="Shortcuts by task">
            {SHORTCUTS.map((g) => (
              <TabsTrigger key={g.title} value={g.title}>
                {g.title}
              </TabsTrigger>
            ))}
          </TabsList>
          {SHORTCUTS.map((g) => (
            <TabsContent key={g.title} value={g.title} className="min-h-56">
              <dl className="grid divide-y divide-line">
                {g.items.map((it) => (
                  <div key={it.action} className="flex items-center justify-between gap-inline py-control">
                    <dt className="text-base text-ink">{it.action}</dt>
                    <dd className="flex shrink-0 gap-tight">
                      {it.keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </TabsContent>
          ))}
        </Tabs>
        <div className="flex items-start gap-inline border-t border-line pt-inline">
          <Switch id="single-keys" checked={enabled} onCheckedChange={setEnabled} aria-describedby="single-keys-hint" />
          <div className="grid gap-hair">
            <label htmlFor="single-keys" className="text-base font-medium text-ink">
              Single-key shortcuts
            </label>
            <span id="single-keys-hint" className="text-sm text-ink-2">
              Turn off if you use a screen reader or voice control. ⌘ shortcuts stay on, and ⌘/ opens this list.
            </span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
