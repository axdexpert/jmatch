import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Combobox,
  Field,
  FieldDescription,
  FieldLabel,
  FileDrop,
  Form,
  Segment,
  SegmentedControl,
  TextField,
  Textarea,
  toast,
} from "@twoux/ui";
import { useState } from "react";
import { flushSync } from "react-dom";
import type { Profile } from "../api";
import { AttachedResume, ResumePreview } from "../jobs/resume-preview";
import { Picker, same } from "../lib/shared";
import { SETUPS } from "./answers";
import { useWorkspace } from "../data/queries";
import type { SetDraft } from "./draft";
import { matchPlace, placeOptions } from "./places";
import { isResume, useResumeUpload } from "./resume-upload";
import { TITLES } from "./titles";
import { avoidOptions, mustOptions } from "./wishes";

export function ProfilePage({ draft: p, setDraft: setP, onSave }: { draft: Profile; setDraft: SetDraft; onSave: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { live } = useWorkspace();
  const hasResume = isResume(p.resume);
  const [view, setView] = useState(hasResume ? "preview" : "text");
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const {
    take,
    reading,
    error: fileError,
  } = useResumeUpload((resume, file) => {
    setP((x) => ({ ...x, resume, file }));
    setErrors(({ resume: _, ...rest }) => rest);
    setView("preview");
    toast.success("Resume added. Check it, then save your profile.", {
      description: live
        ? "New scores and resumes use it. Jobs already scored keep their score."
        : "In this demo, scores and tailoring still use the sample resume.",
    });
  });
  const submit = () => {
    const e: Record<string, string> = {};
    if (!hasResume) e.resume = "Add your resume: upload a file or paste the text.";
    if (!p.roles.length) e.roles = "Add at least one job title.";
    flushSync(() => {
      setErrors(e);
      if (e.resume) setView("text");
    });
    if (Object.keys(e).length) {
      document.getElementById(e.roles ? "roles" : "resume")?.focus();
      return;
    }
    onSave();
  };
  return (
    <Form id="settings-form" onSubmit={submit} className="grid items-start gap-group px-page pb-page lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>The job you want</CardTitle>
          <CardDescription>Searches use only these answers, not your resume.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-group">
          <Combobox
            multiple
            id="roles"
            label="Job titles"
            noun={{ one: "title", many: "titles" }}
            hint="Choose from the list, or type your own"
            options={[...new Set([...TITLES, ...p.roles])].map((t) => ({ value: t, label: t }))}
            onCreate={(t) => ({ value: t, label: t })}
            value={p.roles}
            onValueChange={(v) => set("roles", v)}
            error={errors.roles}
            required
          />
          <div data-tags="places">
            <Combobox
              multiple
              id="places"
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
          <div className="grid gap-group sm:grid-cols-2">
            <Picker
              label="Level"
              value={p.level}
              onChange={(v) => set("level", v)}
              options={same(["Any level", "Junior", "Mid", "Senior", "Lead or staff", "Manager or head"])}
            />
            <Picker label="Work set-up" value={p.setup} onChange={(v) => set("setup", v)} options={same(SETUPS)} />
            <Picker
              label="Contract"
              value={p.contract}
              onChange={(v) => set("contract", v)}
              options={same(["Any contract", "Permanent", "Freelance or contract", "Part time", "Internship"])}
            />
            <TextField id="pay" label="Minimum pay" optional value={p.pay} onChange={(e) => set("pay", e.target.value)} />
          </div>
          <div data-tags="must">
            <Combobox
              multiple
              id="must"
              label="Must have"
              noun={{ one: "requirement", many: "requirements" }}
              hint="Choose from the list, or type your own"
              onCreate={(t) => ({ value: t, label: t })}
              options={mustOptions(p.must, p.avoid, p.resume)}
              value={p.must}
              onValueChange={(v) => set("must", v)}
              optional
            />
          </div>
          <div data-tags="avoid">
            <Combobox
              multiple
              id="avoid"
              label="Never show me"
              noun={{ one: "term", many: "terms" }}
              hint="Choose from the list, or type your own"
              onCreate={(t) => ({ value: t, label: t })}
              options={avoidOptions(p.avoid, p.must)}
              value={p.avoid}
              onValueChange={(v) => set("avoid", v)}
              optional
            />
          </div>
          <Field className="gap-inline">
            <FieldLabel htmlFor="note">
              What would make you say yes to a job? <span className="font-normal text-ink-3">(optional)</span>
            </FieldLabel>
            <Textarea id="note" rows={3} value={p.note} onChange={(e) => set("note", e.target.value)} />
          </Field>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Your resume</CardTitle>
          <CardDescription>Every tailored line is checked against this text.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-group">
          <FileDrop
            id="resume-file"
            label="Resume file"
            accept=".pdf,.docx,.txt,.md"
            hint="PDF, Word or text file, up to 15 MB"
            maxBytes={15e6}
            onFile={take}
            error={fileError}
            preview={p.file?.images?.[0]}
          />
          {hasResume && !reading && <AttachedResume profile={p} />}
          <div className="flex flex-wrap items-center justify-between gap-inline">
            {reading ? (
              <p role="status" className="min-w-0 flex-1 truncate text-base text-ink-2">
                Reading {reading}
              </p>
            ) : (
              <p className="text-base text-ink-2">{hasResume ? "What it says" : "No resume yet"}</p>
            )}
            {hasResume && (
              <SegmentedControl value={view} onValueChange={setView} size="sm" aria-label="Show resume as">
                <Segment value="preview">Preview</Segment>
                <Segment value="text">Text</Segment>
              </SegmentedControl>
            )}
          </div>
          {view === "preview" && hasResume ? (
            <ResumePreview profile={p} />
          ) : (
            <Field className="gap-inline" data-invalid={!!errors.resume || undefined}>
              <FieldLabel htmlFor="resume">Resume text</FieldLabel>
              <Textarea
                id="resume"
                rows={14}
                className="max-h-96"
                value={p.resume}
                aria-invalid={!!errors.resume || undefined}
                onChange={(e) => set("resume", e.target.value)}
              />
              {errors.resume ? (
                <p role="alert" className="text-sm text-bad">
                  {errors.resume}
                </p>
              ) : (
                <FieldDescription>Scores and tailoring use this text. Correct anything the file reader got wrong.</FieldDescription>
              )}
            </Field>
          )}
        </CardContent>
      </Card>
    </Form>
  );
}
