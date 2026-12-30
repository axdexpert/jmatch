import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CheckboxField,
  FieldLabel,
  Form,
  Input,
  Segment,
  SegmentedControl,
  Switch,
} from "@twoux/ui";
import { Mail, MessageCircle, Sparkles } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Profile } from "../api";
import { Score } from "../jobs/marks";
import { adviceOf, type Job, overruleOf, plural } from "../jobs/model";
import { Place } from "../jobs/place";
import { CHANNEL, CHANNELS, type Channel, FREQUENCIES } from "./answers";
import type { SetDraft } from "./draft";

/** Each channel has one icon and colour, on its tab and in its preview. */
const LOOK: Record<Channel, { icon: ReactNode; text: string; band: string }> = {
  email: { icon: <Mail />, text: "text-c1", band: "bg-primary-soft/60" },
  whatsapp: { icon: <MessageCircle />, text: "text-c6", band: "bg-ok-bg" },
  claude: { icon: <Sparkles />, text: "text-c2", band: "bg-warn-bg" },
};
const ChannelIcon = ({ channel }: { channel: Channel }) => (
  <span aria-hidden="true" className={`[&_svg]:size-4 ${LOOK[channel].text}`}>
    {LOOK[channel].icon}
  </span>
);

export function AlertPreview({
  channel,
  jobs,
  email,
  onOpen,
}: {
  channel: Channel;
  jobs: Job[];
  email: string;
  /** Left out for an example, which has nothing to open. */ onOpen?: (id: string) => void;
}) {
  const best = jobs[0];
  if (!best)
    return <p className="border-t border-line p-region text-base text-ink-2">No new matches at this score, so no alert would be sent.</p>;
  const head = `${plural(jobs.length, "new job")}, best match ${best.score}`;
  const shown = jobs.slice(0, channel === "whatsapp" ? 1 : 5);
  return (
    <article aria-label={`${CHANNEL[channel]} preview`} className="grid border-t border-line">
      <header
        className={`flex flex-wrap items-center justify-between gap-x-inline border-b border-line px-region py-control ${LOOK[channel].band}`}
      >
        <p className="text-base font-medium text-ink">{head}</p>
        <p className="flex min-w-0 items-center gap-control text-sm text-ink-2">
          <ChannelIcon channel={channel} />
          <span className="min-w-0 truncate">
            {channel === "email"
              ? `To ${email || "your email address"}`
              : channel === "whatsapp"
                ? "WhatsApp message"
                : "Claude, after a scheduled check"}
          </span>
        </p>
      </header>
      {shown.map((j) => (
        <div key={j.id} className="grid gap-control border-b border-line px-region py-inline text-base last:border-b-0">
          <div className="flex items-start justify-between gap-inline">
            <p className="min-w-0 pt-hair font-medium text-ink">{j.title}</p>
            {onOpen && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                aria-label={`See match: ${j.title} at ${j.company}`}
                onClick={() => onOpen(j.id)}
              >
                See match
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-inline text-sm text-ink-2">
            <Score job={j} advice />
            <Place before={j.company} location={j.location} />
          </div>
          <p className="text-ink">{j.why[0]}</p>
          <p className="text-ink-2">Gap: {j.gaps[0]}</p>
        </div>
      ))}
      {jobs.length > shown.length && (
        <p className="px-region py-inline text-base text-ink-2">
          {plural(jobs.length - shown.length, "more match", "more matches")} in the app.
        </p>
      )}
    </article>
  );
}

const LOWEST = [
  { score: 55, hint: "Includes jobs worth a look" },
  { score: 75, hint: "Strong matches only" },
];
const CHANNEL_HINT: Record<Channel, string> = {
  email: "One message per check",
  whatsapp: "A code confirms the number. Reply STOP to end alerts.",
  claude: "Needs the connector and a scheduled task in your Claude account. Cloud tasks run once an hour at most.",
};

/** One setting per row: what it is on the left, the answer on the right. */
const Row = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-inline border-t border-line px-region py-inline">
    <div className="grid">
      <span className="text-base font-medium text-ink">{title}</span>
      <span className="text-sm text-ink-2">{hint}</span>
    </div>
    {children}
  </div>
);

export function AlertsPage({
  draft: p,
  setDraft: setP,
  jobs,
  onSave,
  onToggle,
  onOpen,
}: {
  draft: Profile;
  setDraft: SetDraft;
  jobs: Job[];
  onSave: () => void;
  onToggle: (on: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [view, setView] = useState<Channel>(p.channels[0] ?? "email");
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const has = (c: Channel) => p.channels.includes(c);
  const matches = jobs
    .filter((j) => j.status === "new" && adviceOf(j) !== "skip" && (overruleOf(j) || j.score >= p.minScore))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const submit = () => {
    const e: Record<string, string> = {};
    if (p.alertsOn && !p.channels.length) e.chan = "Choose at least one place to receive alerts.";
    if (p.alertsOn && has("email") && !/^\S+@\S+\.\S+$/.test(p.email)) e.email = "Enter an email address, such as name@example.com.";
    if (p.alertsOn && has("whatsapp") && p.phone.replace(/\D/g, "").length < 8)
      e.phone = "Enter the number with its country code, such as +351 555 0100.";
    setErrors(e);
    const first = e.chan ? "chan-email" : e.email ? "email" : e.phone ? "phone" : null;
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    onSave();
  };
  const address = (id: "email" | "phone", label: string, type: string, error?: string) => (
    <div className="grid gap-tight">
      <Input
        id={id}
        type={type}
        autoComplete={type}
        aria-label={label}
        placeholder={label}
        value={p[id]}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => set(id, e.target.value)}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
  return (
    <div className="grid items-start gap-group px-page pb-page lg:grid-cols-5">
      <Form id="settings-form" onSubmit={submit} className="grid gap-group lg:col-span-3">
        <Card>
          <CardHeader>
            <CardTitle>When and where</CardTitle>
            <CardDescription>An alert is sent only when there are new jobs.</CardDescription>
            <CardAction>
              <div className="flex items-center gap-inline">
                <Switch id="on" checked={p.alertsOn} onCheckedChange={onToggle} />
                <FieldLabel htmlFor="on">Alerts on</FieldLabel>
              </div>
            </CardAction>
          </CardHeader>
          <CardContent data-bleed>
            <Row title="Check for new jobs every" hint={FREQUENCIES[p.frequency].hint}>
              <SegmentedControl
                value={p.frequency}
                onValueChange={(v) => set("frequency", v as Profile["frequency"])}
                aria-label="Check for new jobs every"
              >
                {Object.entries(FREQUENCIES).map(([v, { short }]) => (
                  <Segment key={v} value={v}>
                    {short}
                  </Segment>
                ))}
              </SegmentedControl>
            </Row>
            <Row title="Lowest score to alert on" hint={LOWEST.find((l) => l.score === p.minScore)?.hint ?? ""}>
              <SegmentedControl
                value={String(p.minScore)}
                onValueChange={(v) => set("minScore", Number(v))}
                aria-label="Lowest score to alert on"
              >
                {LOWEST.map(({ score }) => (
                  <Segment key={score} value={String(score)}>
                    {score} and up
                  </Segment>
                ))}
              </SegmentedControl>
            </Row>
            <fieldset className="border-t border-line">
              <legend className="sr-only">Send alerts to</legend>
              <div aria-hidden="true" className="bg-surface-2 px-region py-control text-sm font-medium text-ink-2">
                Send alerts to
              </div>
              {CHANNELS.map((v) => (
                <div key={v} className="grid items-start gap-inline border-t border-line px-region py-inline sm:grid-cols-2">
                  <CheckboxField
                    id={`chan-${v}`}
                    label={CHANNEL[v]}
                    hint={CHANNEL_HINT[v]}
                    checked={has(v)}
                    onCheckedChange={(on) => {
                      const next = CHANNELS.filter((c) => (c === v ? on === true : has(c)));
                      set("channels", next);
                      if (on === true) setView(v);
                      else if (view === v) setView(next[0] ?? "email");
                    }}
                  />
                  {v === "email" && has(v) && address("email", "Email address", "email", errors.email)}
                  {v === "whatsapp" && has(v) && address("phone", "WhatsApp number", "tel", errors.phone)}
                </div>
              ))}
              {errors.chan && (
                <p role="alert" className="border-t border-line px-region py-inline text-sm text-bad">
                  {errors.chan}
                </p>
              )}
            </fieldset>
          </CardContent>
        </Card>
      </Form>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Next alert</CardTitle>
          <CardDescription>From your current matches</CardDescription>
          {p.channels.length > 1 && (
            <CardAction>
              <SegmentedControl value={view} onValueChange={(v) => setView(v as Channel)} size="sm" aria-label="Preview for">
                {p.channels.map((c) => (
                  <Segment key={c} value={c}>
                    <ChannelIcon channel={c} />
                    {CHANNEL[c]}
                  </Segment>
                ))}
              </SegmentedControl>
            </CardAction>
          )}
        </CardHeader>
        <CardContent data-bleed>
          <AlertPreview channel={view} jobs={matches} email={p.email} onOpen={onOpen} />
        </CardContent>
      </Card>
    </div>
  );
}
