import { Logo } from "../app/logo";
import {
  Button,
  Combobox,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FileDrop,
  Input,
  OnboardingStep,
  Segment,
  SegmentedControl,
  Textarea,
} from "@twoux/ui";
import { FileText, Send, Target, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { flushSync } from "react-dom";
import type { Profile } from "../api";
import type { Job } from "../jobs/model";
import { AttachedResume } from "../jobs/resume-preview";
import { Picker, same } from "../lib/shared";
import { AlertPreview } from "./alerts-page";
import { FREQUENCIES, SETUPS } from "./answers";
import type { SetDraft } from "./draft";
import { matchPlace, placeOptions } from "./places";
import { isResume, useResumeUpload } from "./resume-upload";
import { TITLES, titlesIn } from "./titles";

const HOW: [ReactNode, string, string][] = [
  [<Target />, "Find", "New jobs are scored against your resume, with the reasons for and against."],
  [
    <FileText />,
    "Tailor",
    "Your resume is reworded for the job and formatted for applicant tracking systems (ATS), which many employers filter with. No invented skills: anything your resume doesn’t back up is left out.",
  ],
  [<Send />, "Apply", "You apply on the company’s page, and each application is tracked here."],
];
const How = () => (
  <div className="grid gap-group">
    <h2 className="text-base font-semibold text-ink">How it works</h2>
    <ol className="grid gap-group">
      {HOW.map(([icon, title, text]) => (
        <li key={title} className="flex gap-inline text-base [&_svg]:mt-hair [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-c1">
          {icon}
          <div className="grid">
            <span className="font-medium text-ink">{title}</span>
            <span className="text-ink-2">{text}</span>
          </div>
        </li>
      ))}
    </ol>
  </div>
);

/** First run: the three things the product can't guess. Everything else has a default and lives in Profile and Alerts. */
export function Onboarding({
  step,
  draft: p,
  setDraft: setP,
  examples,
  sample,
  live,
  onStep,
  onDone,
  onLeave,
  leaveLabel,
}: {
  step: number;
  draft: Profile;
  setDraft: SetDraft;
  examples: Job[];
  /** A resume to try the demo with. */ sample: string;
  /** Whether real services are used, which cost money and see the resume. */ live: boolean;
  onStep: (step: number) => void;
  onDone: (alerts: boolean) => void;
  onLeave: () => void;
  leaveLabel: string;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [typing, setTyping] = useState(false);
  const [guessed, setGuessed] = useState(false);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setErrors({});
    setP((x) => ({ ...x, [k]: v }));
  };
  const {
    take,
    reading,
    error: fileError,
  } = useResumeUpload((resume, file) => {
    setErrors({});
    setTyping(false);
    setP((x) => ({ ...x, resume, file }));
  });
  const fail = (id: string, text: string) => {
    flushSync(() => setErrors({ [id]: text }));
    document.getElementById(id)?.focus();
  };
  const useSample = () => {
    setErrors({});
    setTyping(false);
    setP((x) => ({ ...x, resume: sample, file: null }));
  };
  const editText = () => {
    flushSync(() => setTyping(true));
    document.getElementById("setup-resume")?.focus();
  };
  const removeResume = () => {
    flushSync(() => setP((x) => ({ ...x, resume: "", file: null })));
    // The button that was pressed is gone.
    document.querySelector<HTMLElement>("[data-paste]")?.focus();
  };
  const has = isResume(p.resume);

  const next = () => {
    if (step === 1) {
      if (!has) {
        flushSync(() => setTyping(true));
        fail("setup-resume", "Add your resume: upload a file or paste the text.");
        return;
      }
      // Coming back to this step shows the resume, not its text.
      setTyping(false);
      const titles = p.roles.length ? [] : titlesIn(p.resume);
      if (titles.length) setGuessed(true);
      setP((x) => ({
        ...x,
        roles: x.roles.length ? x.roles : titles,
        email: x.email || (p.resume.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] ?? ""),
      }));
      onStep(2);
    } else if (step === 2) {
      if (!p.roles.length) {
        fail("setup-roles", "Add at least one job title.");
        return;
      }
      onStep(3);
    } else if (!/^\S+@\S+\.\S+$/.test(p.email)) fail("setup-email", "Enter an email address, such as name@example.com.");
    else onDone(true);
  };
  const back = () => {
    setErrors({});
    onStep(step - 1);
  };

  return (
    <main data-setup className="grid min-h-dvh content-start justify-items-center gap-group p-page">
      <div data-grey-page className="w-full max-w-4xl">
        <Logo />
      </div>
      {step === 1 && (
        <OnboardingStep
          step={1}
          total={3}
          title="Add your resume"
          description="Jobs are scored against it, and tailored resumes use only what it says."
          onContinue={next}
          busy={!!reading}
          aside={<How />}
        >
          <div className="grid gap-group">
            <FileDrop
              id="setup-file"
              label="Resume file"
              accept=".pdf,.docx,.txt,.md"
              hint="PDF, Word or text file, up to 15 MB"
              maxBytes={15e6}
              onFile={take}
              error={fileError}
              preview={p.file?.images?.[0]}
            />
            {reading ? (
              <p role="status" className="truncate text-base text-ink-2">
                Reading {reading}
              </p>
            ) : (
              has &&
              !typing && (
                <div role="status">
                  <AttachedResume profile={p}>
                    {!p.file && p.resume !== sample && (
                      <Button type="button" variant="outline" size="sm" onClick={editText}>
                        Edit text
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove resume" onClick={removeResume}>
                      <X />
                    </Button>
                  </AttachedResume>
                </div>
              )
            )}
            {typing || fileError ? (
              <Field className="gap-inline" data-invalid={!!errors["setup-resume"] || undefined}>
                <FieldLabel htmlFor="setup-resume">Resume text</FieldLabel>
                <Textarea
                  id="setup-resume"
                  rows={6}
                  className="max-h-60"
                  value={p.resume}
                  aria-invalid={!!errors["setup-resume"] || undefined}
                  aria-describedby={errors["setup-resume"] ? "setup-resume-error" : undefined}
                  onChange={(e) => {
                    setTyping(true);
                    set("resume", e.target.value);
                  }}
                />
                {errors["setup-resume"] && <FieldError id="setup-resume-error">{errors["setup-resume"]}</FieldError>}
              </Field>
            ) : (
              !has &&
              !reading && (
                <div className="flex flex-wrap gap-inline">
                  <Button type="button" variant="outline" size="sm" data-paste onClick={editText}>
                    Paste text instead
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={useSample}>
                    Use a sample resume
                  </Button>
                </div>
              )
            )}
          </div>
        </OnboardingStep>
      )}
      {step === 2 && (
        <OnboardingStep
          step={2}
          total={3}
          title="What job do you want?"
          description="Searches use these answers. Pay, level and must-haves can wait: they are in Profile."
          onBack={back}
          onContinue={next}
          aside={<How />}
        >
          <div className="grid gap-group">
            <Combobox
              multiple
              id="setup-roles"
              label="Job titles"
              noun={{ one: "title", many: "titles" }}
              hint={guessed ? "Taken from your resume. Change them if you want something else." : "Choose from the list, or type your own"}
              options={[...new Set([...TITLES, ...p.roles])].map((t) => ({ value: t, label: t }))}
              onCreate={(t) => ({ value: t, label: t })}
              value={p.roles}
              onValueChange={(v) => set("roles", v)}
              error={errors["setup-roles"]}
              required
            />
            <div data-tags="places">
              <Combobox
                multiple
                id="setup-places"
                label="Places"
                noun={{ one: "place", many: "places" }}
                hint="Choose from the list, or type your own"
                options={placeOptions(p.places)}
                filter={matchPlace}
                onCreate={(t) => ({ value: t, label: t })}
                value={p.places}
                onValueChange={(v) => set("places", v)}
                optional
              />
            </div>
            <Picker label="Work set-up" value={p.setup} onChange={(v) => set("setup", v)} options={same(SETUPS)} />
          </div>
        </OnboardingStep>
      )}
      {step === 3 && (
        <OnboardingStep
          step={3}
          total={3}
          optional
          title="Get told about new jobs"
          description="An alert is sent only when there are new jobs. WhatsApp and Claude can be added later in Alerts."
          onBack={back}
          onSkip={() => onDone(false)}
          onContinue={next}
          continueLabel="Find jobs"
          aside={
            <div className="grid gap-inline">
              <h2 className="text-base font-semibold text-ink">Example alert</h2>
              <div className="overflow-hidden rounded-sm border border-line bg-surface">
                <AlertPreview channel="email" jobs={examples} email={p.email} />
              </div>
            </div>
          }
        >
          <div className="grid gap-group">
            <Field className="gap-inline" data-invalid={!!errors["setup-email"] || undefined}>
              <FieldLabel htmlFor="setup-email">Email</FieldLabel>
              <Input
                id="setup-email"
                type="email"
                autoComplete="email"
                value={p.email}
                aria-invalid={!!errors["setup-email"] || undefined}
                aria-describedby={errors["setup-email"] ? "setup-email-error" : undefined}
                onChange={(e) => set("email", e.target.value)}
              />
              {errors["setup-email"] && <FieldError id="setup-email-error">{errors["setup-email"]}</FieldError>}
            </Field>
            <Field className="gap-inline">
              <span className="text-base font-medium text-ink">Check for new jobs every</span>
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
              <FieldDescription>{FREQUENCIES[p.frequency].hint}</FieldDescription>
            </Field>
          </div>
        </OnboardingStep>
      )}
      <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-inline">
        <p className="text-sm text-ink-2">
          {live
            ? "Your resume goes to Claude, to score jobs and write resumes. TheirStack gets only your job titles and work set-up."
            : "This is a demo with made-up jobs. Nothing is searched or sent."}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onLeave}>
          {leaveLabel}
        </Button>
      </div>
    </main>
  );
}
