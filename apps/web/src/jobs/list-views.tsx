import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FilterBar,
  FilterButton,
  type FilterFieldDef,
  FilterPill,
  type FilterValue,
  Input,
  SavedViews,
} from "@twoux/ui";
import { ChevronDown, Plus, RotateCcw, Save } from "lucide-react";
import { type FocusEvent, type FormEvent, type ReactNode, type Ref, useLayoutEffect, useRef, useState } from "react";
import { undoable } from "../app/undo";
import { useMedia } from "../lib/shared";
import { type ListState, sameFilters, sameSort } from "./list-state";
import { isFixedView, type Job, matchesFilters, type View, type Views as ViewList } from "./model";

type ViewsProps = {
  list: ListState;
  state: ViewList;
  onState: (state: ViewList) => void;
  /** Jobs that match the search, to count each view. */ jobs: Job[];
  /** Opens a view, with other filters and sorting than its own when they are given. */ onOpen: (
    view: View,
    changes?: Pick<ListState, "filters" | "sort">,
  ) => void;
};
/** The same list of views with one of them changed. */
const withView = (state: ViewList, id: string, p: Partial<View>): ViewList => ({
  ...state,
  views: state.views.map((v) => (v.id === id ? { ...v, ...p } : v)),
});

const MENU = 28;

const focusOpenTab = () => document.querySelector<HTMLElement>("[data-list-tools] [role=tab][data-state=active]")?.focus();

/** A closing toast gives focus back to the tab that had it, and a focused tab opens. After an undo that can be the wrong view, so focus from outside the tabs goes to the open one. A click opens its tab before the focus arrives, and arrow keys move inside the tabs. */
const keepOpenTab = (e: FocusEvent<HTMLElement>) => {
  if (e.target.role !== "tab" || e.target.dataset.state === "active" || e.relatedTarget?.closest("[role=tablist]")) return;
  e.stopPropagation();
  focusOpenTab();
};

/** Keeps the view menu against the open tab, which leaves room for it, while tabs change, resize or scroll. */
function useMenuBesideTab(open: string) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = box.current?.querySelector<HTMLElement>("[data-slot=saved-views]");
    const list = root?.querySelector<HTMLElement>("[role=tablist]");
    if (!root || !list) return;
    const place = () => {
      const tab = list.querySelector("[role=tab][data-state=active]");
      if (!tab) return;
      const edge = root.getBoundingClientRect();
      root.style.setProperty("--menu-x", `${Math.max(0, Math.min(tab.getBoundingClientRect().right - edge.left, edge.width - MENU))}px`);
    };
    place();
    const sizes = new ResizeObserver(place);
    [root, list, ...list.querySelectorAll("[role=tab]")].forEach((e) => sizes.observe(e));
    list.addEventListener("scroll", place, { passive: true });
    return () => {
      sizes.disconnect();
      list.removeEventListener("scroll", place);
    };
  }, [open]);
  return box;
}

/** A list's saved views, and a menu to rename, delete or default the open one. A fixed view can only be made the default, so it has no menu once it is. A view is a named set of filters and a sort order; the search text is never part of one. */
function Views({ list: { view: current, filters, sort }, state, onState, jobs, onOpen }: ViewsProps) {
  const { views, defaultId } = state;
  const find = (id: string) => views.find((v) => v.id === id) ?? current;
  const box = useMenuBesideTab(`${current.id} ${views.map((v) => v.id).join()}`);
  const fixed = isFixedView(current.id);
  return (
    <div ref={box} onFocusCapture={keepOpenTab}>
      <SavedViews
        className="min-w-0 border-b-0"
        views={views.map((v) => ({ id: v.id, name: v.name, count: jobs.filter((j) => matchesFilters(j, v.filters)).length }))}
        value={current.id}
        defaultId={defaultId}
        onValueChange={(id) => onOpen(find(id))}
        onRename={
          fixed
            ? undefined
            : (id, name) => {
                onState(withView(state, id, { name }));
                undoable(`Renamed “${find(id).name}” to “${name}”`, () => onState(state));
              }
        }
        onSetDefault={
          fixed && current.id === defaultId
            ? undefined
            : (id) => {
                onState({ ...state, defaultId: id });
                if (fixed) setTimeout(focusOpenTab, 50);
                undoable(`“${find(id).name}” opens by default`, () => onState(state));
              }
        }
        onDelete={
          fixed
            ? undefined
            : (id) => {
                const left = views.filter((v) => v.id !== id);
                const next = left.find((v) => v.id === defaultId) ?? left[0];
                if (!next) return;
                onState({ views: left, defaultId: next.id });
                onOpen(next);
                undoable(`Deleted “${find(id).name}”`, () => {
                  onState(state);
                  onOpen(current, { filters, sort });
                });
              }
        }
      />
    </div>
  );
}

/** Beside the filters, and only once they or the sort differ from the open view: one button to keep them or put them back. */
function ViewChanges({ list: { view: current, filters, sort }, state, onState, onOpen }: ViewsProps) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const saveRef = useRef<HTMLButtonElement>(null);
  const dirty = !sameFilters(current.filters, filters) || !sameSort(current.sort, sort);
  const update = () => {
    onState(withView(state, current.id, { filters, sort }));
    undoable(`Updated “${current.name}”`, () => onState(state));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Enter a name for the view.");
    if (state.views.some((v) => v.name.toLowerCase() === n.toLowerCase()))
      return setError(`A view called “${n}” already exists. Choose another name.`);
    const view = { id: `view-${Date.now()}`, name: n, filters, sort };
    setNaming(false);
    onState({ ...state, views: [...state.views, view] });
    onOpen(view);
    undoable(`Saved “${n}”`, () => {
      onState(state);
      onOpen(current, { filters, sort });
    });
  };
  return (
    <>
      {dirty && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={saveRef} variant="outline" size="sm">
              Save view
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          {/* Updating or discarding removes the button, so focus goes to the open tab. */}
          <DropdownMenuContent
            align="start"
            onCloseAutoFocus={(e) => {
              if (!saveRef.current) {
                e.preventDefault();
                focusOpenTab();
              }
            }}
          >
            <DropdownMenuItem
              onSelect={() => {
                setName("");
                setError("");
                setNaming(true);
              }}
            >
              <Plus />
              Save as new view
            </DropdownMenuItem>
            {!isFixedView(current.id) && (
              <DropdownMenuItem onSelect={update}>
                <Save />
                Update “{current.name}”
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => onOpen(current)}>
              <RotateCcw />
              Discard changes
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent
          className="sm:max-w-sm"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (saveRef.current) saveRef.current.focus();
            else focusOpenTab();
          }}
        >
          <DialogHeader>
            <DialogTitle>Save as new view</DialogTitle>
            <DialogDescription>Keeps these filters and this sort order as a tab.</DialogDescription>
          </DialogHeader>
          <form noValidate className="grid gap-group" onSubmit={submit}>
            <div className="grid gap-inline">
              <label htmlFor="view-name" className="text-base font-medium text-ink">
                Name
              </label>
              <Input
                id="view-name"
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                aria-invalid={!!error || undefined}
                aria-describedby={error ? "view-name-error" : undefined}
              />
              {error && (
                <p id="view-name-error" className="text-sm text-bad">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit">Save view</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Everything above a list's table: the views, then a row with search, the filter button and the filters in use. */
export function ListTools({
  searchRef,
  searchLabel,
  onQuery,
  fields,
  onFilters,
  aside,
  ...views
}: ViewsProps & {
  /** At the end of the row, such as a choice of layout. */
  aside?: ReactNode;
  searchRef: Ref<HTMLInputElement>;
  searchLabel: string;
  onQuery: (q: string) => void;
  fields: FilterFieldDef[];
  onFilters: (f: FilterValue) => void;
}) {
  const roomy = useMedia("(min-width: 640px)");
  const { filters, query } = views.list;
  const active = fields.filter((f) => filters[f.id]?.length);
  const set = (id: string, v: string[]) => onFilters({ ...filters, [id]: v });
  return (
    <div data-list-tools>
      <div className="border-b border-line px-page">
        <Views {...views} />
      </div>
      <div data-list-search className="flex flex-wrap items-center gap-control px-page py-control">
        <Input
          ref={searchRef}
          type="search"
          aria-label={searchLabel}
          placeholder="Search"
          className="sm:w-56"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        {/* The filter button opens its values beside the fields, which doesn't fit a phone: there each field is its own chip. */}
        {roomy ? (
          <>
            <FilterButton fields={fields} value={filters} onChange={onFilters} />
            {active.length > 0 && (
              <div data-slot="filter-row">
                <FilterBar>
                  {active.map((f) => (
                    <FilterPill
                      key={f.id}
                      field={f.label}
                      operator="is any of"
                      options={f.options ?? []}
                      selected={filters[f.id] ?? []}
                      valueNoun={f.valueNoun}
                      onChange={(v) => set(f.id, v)}
                      onRemove={() => set(f.id, [])}
                    />
                  ))}
                </FilterBar>
              </div>
            )}
          </>
        ) : (
          <FilterBar>
            {fields.map((f) => (
              <FilterPill
                key={f.id}
                field={f.label}
                options={f.options ?? []}
                selected={filters[f.id] ?? []}
                valueNoun={f.valueNoun}
                onChange={(v) => set(f.id, v)}
              />
            ))}
          </FilterBar>
        )}
        <ViewChanges {...views} />
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
    </div>
  );
}
