import { Outlet, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import {
  AppShell,
  Badge,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  PageHeader,
  Segment,
  SegmentedControl,
  SetupChecklist,
  SidebarItem,
  SidebarSection,
  ThemeSwitcher,
  toast,
} from "@twoux/ui";
import {
  Bell,
  ChartColumn,
  Download,
  FileSearch,
  FlaskConical,
  Keyboard,
  ListChecks,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Target,
  UserPlus,
  UserRound,
} from "lucide-react";
import { createContext, type MouseEvent, type ReactNode, type RefObject, use, useRef, useState } from "react";
import type { Change, ListName, NewOverrule } from "../api";
import { useJobActions, useSettingsActions, useWorkspaceSwap } from "../data/actions";
import { useJobs, useWorkspace } from "../data/queries";
import { JobBoard } from "../jobs/job-board";
import { exportCsv } from "../jobs/export-csv";
import { QaPage } from "../qa/qa-page";
import { InsightsPage } from "../jobs/insights-page";
import { JobPanel } from "../jobs/job-panel";
import { type JobActions, JobTable } from "../jobs/job-table";
import { type ListSearch, type PanelTab, readList, writeList } from "../jobs/list-state";
import { ListTools } from "../jobs/list-views";
import { adviceOf, groupMatches, isOpen, type Job, listOf, matchesFilters, plural, STATUS, type Status, VERDICT } from "../jobs/model";
import { ScoreJobDialog } from "../jobs/score-job-dialog";
import { useMedia } from "../lib/shared";
import { AlertsPage } from "../setup/alerts-page";
import { FREQUENCIES } from "../setup/answers";
import { type SettingsForm, useProfileDraft } from "../setup/draft";
import { ProfilePage } from "../setup/profile-page";
import { type Command, CommandMenu } from "./command-menu";
import { ConnectionNotice } from "./connection-notice";
import { FailureNotice } from "./failure-notice";
import { GO, Shortcuts, useKeys } from "./keyboard";
import { Logo } from "./logo";
import { isList, JOB_PATH, LIST_PATH, type Page, pageOf } from "./navigation";
import { ShortcutPopover } from "./shortcut-popover";
import { undoable, undoLast } from "./undo";
import { type List, useList } from "./use-list";
import { useNews } from "./use-news";

const ICON: Record<Page, ReactNode> = {
  matches: <Target />,
  tracker: <ListChecks />,
  insights: <ChartColumn />,
  profile: <UserRound />,
  alerts: <Bell />,
  qa: <FlaskConical />,
};
/** A failed change is already on the page, through the mutation cache. */
const ignore = () => {};

type ShellState = {
  list: List;
  actions: JobActions;
  searching: boolean;
  checkForJobs: () => void;
  addJob: (list: ListName) => void;
  go: (page: Page) => void;
  openJob: (job: Job, tab?: PanelTab) => void;
  searchBox: RefObject<HTMLInputElement | null>;
  /** Whether to move focus to the page title: yes, once someone has moved between pages. */ moved: boolean;
};
const ShellContext = createContext<ShellState | null>(null);
function useShell(): ShellState {
  const state = use(ShellContext);
  if (!state) throw new Error("This page needs the shell around it.");
  return state;
}

export function Shell() {
  const page = pageOf(useRouterState({ select: ({ location }) => location.pathname }));
  const router = useRouter();
  const navigate = useNavigate();
  const workspace = useWorkspace();
  const { jobs, search } = useJobs();
  const list = useList(page === "tracker" ? "tracker" : "matches");
  const jobActions = useJobActions();
  const settings = useSettingsActions();
  const swap = useWorkspaceSwap();
  useNews(list);

  const [scoring, setScoring] = useState<ListName | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);
  const moved = useRef(false);
  const sidebarShown = useMedia("(min-width: 861px)");
  // Each list is left as it was, and comes back that way.
  const left = useRef<Record<ListName, ListSearch>>({ matches: {}, tracker: {} });
  if (isList(page)) left.current[page] = list.search;

  const go = (to: Page) => {
    moved.current = true;
    list.check([]);
    void navigate(isList(to) ? { to: LIST_PATH[to], search: left.current[to] } : { to: `/${to}` });
  };
  /** Opens a job in the list it is in, without the search or filters that would hide it. */
  const openJob = (job: Job, tab?: PanelTab) => {
    const to = listOf(job);
    moved.current = true;
    list.check([]);
    const state = readList(left.current[to], workspace.views[to]);
    const filters = matchesFilters(job, state.filters) ? state.filters : {};
    void navigate({ to: JOB_PATH[to], params: { jobId: job.id }, search: { ...writeList({ ...state, filters, query: "" }), tab } });
  };

  /** Records what happened to one job or many, with one undo. If the open job leaves this list, the next one opens, so a list can be worked through. */
  const decide = async (ids: string[], status: Status) => {
    const before = jobs.filter((job) => ids.includes(job.id) && job.status !== status);
    const [first] = before;
    list.check([]);
    if (!first) return void toast(`Already ${STATUS[status].toLowerCase()}`);
    const after = before.map((job) => ({ ...job, status }));
    const current = after.find((job) => job.id === list.job?.id);
    const leaves =
      current && isList(page) && status !== "opened" && (listOf(current) !== list.name || !matchesFilters(current, list.state.filters));
    if (leaves) openNext(current.id);
    const change = await jobActions.decide(
      before.map((job) => job.id),
      status,
    );
    if (status === "opened") return;
    const changedList = before.some((job) => isOpen(job) !== isOpen({ ...job, status }));
    const where = !changedList ? "" : isOpen({ ...first, status }) ? ", back in Matches" : ", now in Tracker";
    undoable(
      `${before.length === 1 ? first.title : plural(before.length, "job")}: ${STATUS[status]}${where}`,
      () => void undo(change, leaves ? current.id : undefined),
    );
  };
  const openNext = (id: string) => {
    const next = list.neighbour(id);
    if (next) list.open(next, "fit");
    else list.close();
  };
  const undo = async (change: Change, reopen?: string) => {
    await jobActions.undo(change).then(() => reopen && list.open(reopen), ignore);
  };
  const overrule = async (job: Job, body: NewOverrule) => {
    const change = await jobActions.overrule(job.id, body);
    const [now] = change.jobs;
    if (now) undoable(`${job.title}: advice is now ${VERDICT[adviceOf(now)]}`, () => void undo(change));
  };
  const remove = async (ids: string[]) => {
    const gone = jobs.filter((job) => ids.includes(job.id));
    if (list.job && ids.includes(list.job.id)) openNext(list.job.id);
    list.check([]);
    const change = await jobActions.remove(ids);
    undoable(`${gone.length === 1 ? gone[0]?.title : plural(gone.length, "job")} removed`, () => void undo(change));
  };
  const actions: JobActions = {
    decide: (ids, status) => void decide(ids, status).catch(ignore),
    remove: (ids) => void remove(ids).catch(ignore),
    tailor: (ids) => {
      jobActions.tailor(ids);
      list.check([]);
      if (ids.length > 1) toast(`Tailoring ${ids.length} resumes`);
      const [only] = ids;
      if (ids.length === 1 && only) list.open(only, "resume");
    },
    exportCsv: (ids) => {
      void exportCsv(list.shown.filter((job) => ids.includes(job.id)));
      list.check([]);
    },
  };

  const checkForJobs = () => {
    if (search.running) return;
    if (page !== "matches") go("matches");
    jobActions.search();
  };
  const scored = ({ jobs: [job] }: Change, to: ListName) => {
    setScoring(null);
    if (!job) return;
    openJob(job);
    toast.success(to === "tracker" ? `Added as applied, scored ${job.score} of 100` : `Scored ${job.score} of 100, added to Matches`, {
      description: workspace.live ? undefined : "In this demo, the score is a sample.",
    });
  };

  const goToMatches = () => {
    left.current = { matches: {}, tracker: {} };
    return navigate({ to: "/matches" });
  };
  const startAsNewUser = () =>
    void swap
      .newUser()
      .then(() => navigate({ to: "/setup", search: { step: 1 } }))
      .catch(ignore);
  const restoreSample = () =>
    void swap
      .sample()
      .then(goToMatches)
      .then(() => undoable("Sample data restored", () => void swap.previous().then(goToMatches).catch(ignore)))
      .catch(ignore);

  const showKeys = () => (sidebarShown ? setKeysOpen(true) : void document.dispatchEvent(new KeyboardEvent("keydown", { key: "?" })));
  const openKeys = () => {
    if (!sidebarShown) return false;
    setKeysOpen(true);
  };
  useKeys({
    ...Object.fromEntries(GO.map(({ key, page }) => [`G ${key}`, () => go(page)])),
    "/": () => {
      if (!isList(page)) go("matches");
      setTimeout(() => searchBox.current?.focus(), 60);
    },
    "?": openKeys,
    "⌘/": openKeys,
    "⌘Z": undoLast,
  });

  const best = groupMatches(jobs)[0]?.jobs[0];
  const firstSteps = [
    { id: "resume", label: "Add your resume", done: true },
    { id: "job", label: "Choose job titles", done: true },
    { id: "alerts", label: "Turn on alerts", done: workspace.profile.alertsOn, onStart: () => go("alerts") },
    { id: "tailor", label: "Tailor a resume", done: jobs.some((job) => job.resume), onStart: best && (() => openJob(best, "resume")) },
    { id: "apply", label: "Apply to a job", done: jobs.some((job) => job.appliedAt), onStart: best && (() => openJob(best)) },
  ];
  const hideGuide = () => {
    settings.showGuide(false);
    undoable("Set-up list hidden", () => settings.showGuide(true));
  };

  const undecided = jobs.filter(isOpen);
  const decided = jobs.filter((job) => !isOpen(job));
  const link = (to: Page, count?: number) => {
    const { href } = router.buildLocation(isList(to) ? { to: LIST_PATH[to], search: left.current[to] } : { to: `/${to}` });
    // An ordinary click stays in the app. With ⌘ or Ctrl the browser opens a tab, as for any link.
    const onClick = (event?: MouseEvent) => {
      if (event?.metaKey || event?.ctrlKey || event?.shiftKey) return;
      event?.preventDefault();
      go(to);
    };
    return (
      <SidebarItem
        key={to}
        label={GO.find((g) => g.page === to)?.label ?? "QA tools"}
        icon={ICON[to]}
        count={count}
        current={page === to}
        href={href}
        onClick={onClick as () => void}
      />
    );
  };
  const onTracker = page === "tracker" || page === "insights";
  const commands: Command[] = [
    { label: "Check for new jobs", icon: <RefreshCw />, keys: ["N"], run: checkForJobs },
    { label: "Score a job you found", icon: <FileSearch />, keys: onTracker ? [] : ["C"], run: () => setScoring("matches") },
    { label: "Track a job you applied to", icon: <Plus />, keys: onTracker ? ["C"] : [], run: () => setScoring("tracker") },
    { label: "Show keyboard shortcuts", icon: <Keyboard />, keys: ["?"], run: () => setTimeout(showKeys, 250) },
  ];

  return (
    <ShellContext
      value={{ list, actions, searching: search.running, checkForJobs, addJob: setScoring, go, openJob, searchBox, moved: moved.current }}
    >
      <div className="h-dvh">
        <AppShell
          sidebar={
            <>
              <div className="px-inline pt-tight">
                <Logo />
              </div>
              {sidebarShown && (
                <Button variant="outline" size="sm" shortcut="⌘K" data-shows-key className="w-full" onClick={() => setMenuOpen(true)}>
                  <Search />
                  <span className="flex-1 text-left">Search</span>
                </Button>
              )}
              <SidebarSection title="Jobs">
                {[link("matches", undecided.length), link("tracker", decided.length), link("insights")]}
              </SidebarSection>
              <SidebarSection title="Set-up">{[link("profile"), link("alerts")]}</SidebarSection>
              <div className="mt-auto grid gap-inline">
                {workspace.guide && firstSteps.some((step) => !step.done) && (
                  // On a phone the menu closes when a sidebar item is used, and starting a task counts as that.
                  <div data-slot="sidebar-item">
                    <SetupChecklist items={firstSteps} onDismiss={hideGuide} />
                  </div>
                )}
                <SidebarSection title="This demo">
                  {[
                    workspace.qaTools && link("qa"),
                    <SidebarItem key="new" label="Start as a new user" icon={<UserPlus />} onClick={startAsNewUser} />,
                    <SidebarItem key="sample" label="Restore sample data" icon={<RotateCcw />} onClick={restoreSample} />,
                  ]}
                </SidebarSection>
                <p className="px-inline text-sm text-ink-2">
                  {workspace.live
                    ? "Live. Searches and scores spend your credits. Alerts aren’t sent."
                    : "Sample data only. Nothing is searched or sent."}
                </p>
                <div className="flex items-center gap-tight">
                  <ThemeSwitcher />
                  {sidebarShown && (
                    <ShortcutPopover
                      open={keysOpen}
                      onOpenChange={setKeysOpen}
                      start={list.job && isList(page) ? "Open job" : isList(page) ? "List" : "Go to"}
                    />
                  )}
                </div>
              </div>
            </>
          }
          // The bar is only for the menu button, so it goes when the sidebar is on screen.
          topBar={
            sidebarShown ? undefined : (
              <div className="flex min-w-0 flex-1 items-center gap-inline">
                <div className="min-w-0 flex-1">
                  <Logo className="h-6" />
                </div>
                <Button variant="ghost" size="icon-sm" shortcut="⌘K" aria-label="Search" onClick={() => setMenuOpen(true)}>
                  <Search />
                </Button>
              </div>
            )
          }
          panel={
            isList(page) &&
            list.job && (
              <JobPanel
                key="panel"
                job={list.job}
                list={list.shown}
                tab={list.tab}
                onTab={list.openTab}
                onTailor={() => list.job && actions.tailor([list.job.id])}
                onOpen={list.open}
                onClose={list.close}
                decide={(status) => list.job && actions.decide([list.job.id], status)}
                onOverrule={overrule}
                onRemove={() => list.job && actions.remove([list.job.id])}
              />
            )
          }
        >
          <ConnectionNotice />
          <FailureNotice />
          <Outlet />
        </AppShell>
        <CommandMenu
          open={menuOpen}
          onOpenChange={setMenuOpen}
          actions={commands}
          pages={GO.map(({ label, page, key }) => ({ label, icon: ICON[page], keys: ["G", key], run: () => go(page) }))}
          jobs={[...undecided, ...decided]}
          onJob={(job) => openJob(job)}
        />
        <ScoreJobDialog list={scoring} onClose={() => setScoring(null)} onScored={scored} />
        {!sidebarShown && <Shortcuts />}
      </div>
    </ShellContext>
  );
}

/** Matches and the tracker: the same table, with their own title, actions and empty states. */
export function ListRoute() {
  const { list, actions, searching, checkForJobs, addJob, go, searchBox, moved } = useShell();
  const router = useRouter();
  const { profile } = useWorkspace();
  const { done, total } = useJobs().search;
  const tracker = list.name === "tracker";
  const tools = (
    <ListTools
      key={list.name}
      searchRef={searchBox}
      searchLabel={tracker ? "Search the tracker" : "Search matches"}
      onQuery={list.setQuery}
      fields={list.fields}
      onFilters={list.setFilters}
      list={list.state}
      state={list.views}
      onState={list.saveViews}
      jobs={list.found}
      onOpen={list.openView}
      aside={
        tracker && (
          <SegmentedControl
            size="sm"
            aria-label="Layout"
            value={list.state.board ? "board" : "list"}
            onValueChange={(layout) => list.setBoard(layout === "board")}
          >
            <Segment value="list">List</Segment>
            <Segment value="board">Board</Segment>
          </SegmentedControl>
        )
      }
    />
  );
  return (
    <>
      {tracker ? (
        <PageHeader
          key="tracker"
          focusOnMount={moved}
          title="Tracker"
          tabs={tools}
          actions={
            <>
              <Button
                variant="outline"
                shortcut={list.checked.length ? undefined : "⇧E"}
                disabled={!list.shown.length}
                onClick={() => void exportCsv(list.shown)}
              >
                <Download />
                Export CSV
              </Button>
              <Button shortcut="C" onClick={() => addJob("tracker")}>
                <Plus />
                Track a job
              </Button>
            </>
          }
        />
      ) : (
        <PageHeader
          key="matches"
          focusOnMount={moved}
          title="Matches"
          tabs={tools}
          titleAddon={
            searching && total > 0 ? (
              <Badge variant="secondary">
                Scored {done.toLocaleString("en-GB")} of {total.toLocaleString("en-GB")}
              </Badge>
            ) : list.job && profile.alertsOn ? undefined : (
              <Badge variant={profile.alertsOn ? "success" : "warning"} dot>
                {profile.alertsOn ? `Checked ${FREQUENCIES[profile.frequency].label}` : "Alerts are off"}
              </Badge>
            )
          }
          actions={
            <>
              <Button variant="outline" shortcut="C" onClick={() => addJob("matches")}>
                <FileSearch />
                Score a job you found
              </Button>
              <Button shortcut="N" loading={searching} onClick={checkForJobs}>
                <RefreshCw />
                Check for new jobs
              </Button>
            </>
          }
        />
      )}
      <div className="pb-page">
        {list.shown.length && tracker && list.state.board ? (
          <JobBoard
            jobs={list.shown}
            selected={list.job?.id ?? null}
            onOpen={(id) => list.open(id)}
            hrefOf={(jobId) => router.buildLocation({ to: JOB_PATH.tracker, params: { jobId }, search: list.search }).href}
            onMove={(id, status) => actions.decide([id], status)}
          />
        ) : list.shown.length ? (
          <JobTable
            key={list.name}
            tracker={tracker}
            label={tracker ? "Tracked jobs" : "Matches"}
            groups={list.groups}
            order={JSON.stringify(list.search)}
            sort={list.state.sort}
            onSort={list.setSort}
            selected={list.job?.id ?? null}
            onOpen={(id) => list.open(id)}
            hrefOf={(jobId) => router.buildLocation({ to: JOB_PATH[list.name], params: { jobId }, search: list.search }).href}
            checked={list.checked}
            onCheck={list.check}
            actions={actions}
          />
        ) : list.all.length ? (
          <Nothing
            title="No jobs match"
            text={`Clear the search and filters to see ${plural(list.all.length, tracker ? "tracked job" : "job")}.`}
            action="Show all"
            onAction={list.showAll}
          />
        ) : tracker ? (
          <Nothing
            title="Nothing tracked yet"
            text="Mark a match as applied and it moves here."
            action="Open matches"
            onAction={() => go("matches")}
          />
        ) : searching ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Finding your first jobs</EmptyTitle>
              <EmptyDescription role="status">Each one is scored against your resume.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Nothing
            title="Nothing to decide on"
            text="New matches show up here. Jobs you decided on are in the tracker."
            action="Open tracker"
            onAction={() => go("tracker")}
          />
        )}
      </div>
    </>
  );
}
const Nothing = ({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>{title}</EmptyTitle>
      <EmptyDescription>{text}</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button variant="outline" size="sm" onClick={onAction}>
        {action}
      </Button>
    </EmptyContent>
  </Empty>
);

const Subtitle = ({ children }: { children: ReactNode }) => <span className="text-base text-ink-2">{children}</span>;

export function InsightsRoute() {
  const { addJob, openJob, moved } = useShell();
  const { jobs } = useJobs();
  return (
    <>
      <PageHeader
        focusOnMount={moved}
        title="Insights"
        titleAddon={<Subtitle>How your applications are going</Subtitle>}
        actions={
          <Button shortcut="C" onClick={() => addJob("tracker")}>
            <Plus />
            Track a job
          </Button>
        }
      />
      <InsightsPage jobs={jobs} onOpen={(job) => openJob(job)} onAdd={() => addJob("tracker")} />
    </>
  );
}

export function QaRoute() {
  const { moved } = useShell();
  return (
    <>
      <PageHeader
        focusOnMount={moved}
        title="QA tools"
        titleAddon={<Subtitle>Cause trouble on purpose, and see how the app copes</Subtitle>}
      />
      <QaPage />
    </>
  );
}

function useSettingsForm(form: SettingsForm, name: string) {
  const { profile } = useWorkspace();
  const { saveProfile, saving } = useSettingsActions();
  const { draft, setDraft, unsaved } = useProfileDraft(profile);
  const dirty = Object.keys(unsaved(form)).length > 0;
  return {
    draft,
    setDraft,
    saveProfile,
    save: () => void saveProfile(unsaved(form)).then(() => toast.success(`${name} saved`), ignore),
    actions: (
      <>
        {dirty && (
          <span role="status" className="text-sm text-ink-2">
            Unsaved changes
          </span>
        )}
        <Button type="submit" form="settings-form" shortcut="⌘↵" loading={saving}>
          Save {name.toLowerCase()}
        </Button>
      </>
    ),
  };
}

export function ProfileRoute() {
  const { moved } = useShell();
  const { draft, setDraft, save, actions } = useSettingsForm("profile", "Profile");
  return (
    <>
      <PageHeader
        focusOnMount={moved}
        title="Profile"
        titleAddon={<Subtitle>What jobs are searched for and scored against</Subtitle>}
        actions={actions}
      />
      <ProfilePage draft={draft} setDraft={setDraft} onSave={save} />
    </>
  );
}

export function AlertsRoute() {
  const { openJob, moved } = useShell();
  const { jobs } = useJobs();
  const { draft, setDraft, save, saveProfile, actions } = useSettingsForm("alerts", "Alerts");
  // The switch works at once; the rest of the form waits for Save.
  const toggle = (alertsOn: boolean) =>
    void saveProfile({ alertsOn }).then(() => toast.success(alertsOn ? "Alerts on" : "Alerts off"), ignore);
  const open = (id: string) => {
    const job = jobs.find((other) => other.id === id);
    if (job) openJob(job);
  };
  return (
    <>
      <PageHeader
        focusOnMount={moved}
        title="Alerts"
        titleAddon={<Subtitle>How often to check, and where to tell you</Subtitle>}
        actions={actions}
      />
      <AlertsPage draft={draft} setDraft={setDraft} jobs={jobs} onSave={save} onToggle={toggle} onOpen={open} />
    </>
  );
}
