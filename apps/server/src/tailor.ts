import { RESUME } from "./sample.ts";
import type { Job, ResumeLine, TailoredResume } from "./schema.ts";

/** A line a writer (here a script, later a model) proposes, and the resume line it says it came from. */
type Claim = { text: string; source: string };
export type Draft = {
  name: string;
  contact: string;
  summary: string;
  skills: string[];
  experience: { role: string; company: string; dates: string; bullets: Claim[] }[];
  other: { heading: string; items: Claim[] }[];
  changes: string[];
};

const plain = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? [];
/** Capitalised words that don't open a sentence. */
const names = (text: string) => text.match(/(?<=[\p{L}\p{N},;:)] )\p{Lu}[\p{L}\p{N}+#.]*/gu) ?? [];

/**
 * Why a line can't be backed up by the resume, or an empty string. The writer is never trusted:
 * the source it names has to be in the resume, and so does every number and name in the line.
 */
export function unsupported(text: string, source: string | null, resume: string): string {
  const all = plain(resume);
  const problems: string[] = [];
  if (source !== null && (plain(source).length < 10 || !all.includes(plain(source)))) problems.push("no matching line in your resume");
  const known = new Set(numbers(resume).map(plain));
  const newNumbers = new Set(numbers(text).filter((n) => !known.has(plain(n))));
  if (newNumbers.size > 0) problems.push(`new number: ${[...newNumbers].join(", ")}`);
  const newNames = new Set(names(text).filter((word) => plain(word).length > 1 && !all.includes(plain(word))));
  if (newNames.size > 0) problems.push(`new name or tool: ${[...newNames].join(", ")}`);
  return problems.join("; ");
}

/** Turns a draft into lines. Whatever the resume doesn't support is flagged, and added facts start switched off. */
export function checkDraft(draft: Draft, resume: string, now = Date.now()): TailoredResume {
  const inResume = (text: string) => plain(resume).includes(plain(text));
  const lines: Omit<ResumeLine, "id">[] = [];
  const add = (kind: ResumeLine["kind"], text: string, flag: string, on = !flag) => {
    if (text.trim()) lines.push({ kind, text: text.trim(), flag, on });
  };

  add("name", draft.name, inResume(draft.name) ? "" : "check this, it differs from your resume", true);
  add("contact", draft.contact, unsupported(draft.contact, null, resume));
  add("summary", draft.summary, unsupported(draft.summary, null, resume));
  for (const skill of draft.skills) add("skill", skill, inResume(skill) ? "" : "not written in your resume");
  for (const job of draft.experience) {
    const parts = [job.role, job.company, job.dates];
    const missing = parts.filter((part) => !inResume(part));
    add("job", parts.join(" | "), missing.length > 0 ? `check this, it differs from your resume: ${missing.join(", ")}` : "", true);
    for (const { text, source } of job.bullets) add("bullet", text, unsupported(text, source, resume));
  }
  for (const { heading, items } of draft.other) {
    add("head", heading, "");
    for (const { text, source } of items) add("bullet", text, unsupported(text, source, resume));
  }
  return { lines: lines.map((line, id) => ({ id, ...line })), changes: draft.changes, at: now };
}

const same = (text: string): Claim => ({ text, source: text });

/** A scripted writer for the sample person. It makes two claims the resume doesn't support, so the check has something to catch. */
function writeDraft(job: Pick<Job, "title">): Draft {
  const focus = /system/i.test(job.title) ? "systems" : /mobile/i.test(job.title) ? "mobile" : "general";
  const invoices = same("Redesigned the invoice flow used by 3,200 finance teams, cutting support tickets by 28%");
  const system: Claim = {
    text: "Built and maintained a Figma design system of 60 components",
    source: "Built and maintained a design system of 60 components in Figma",
  };
  const interviews: Claim = {
    text: "Ran 45 customer interviews and shared what we learned with product and engineering",
    source: "Ran 45 customer interviews and shared findings with product and engineering",
  };
  const ios = same("Helped the mobile team ship its first iOS app");
  const order = {
    systems: [system, invoices, interviews, ios],
    mobile: [ios, invoices, system, interviews],
    general: [invoices, system, interviews, ios],
  };
  const summary = {
    systems: "with a focus on design systems and accessibility",
    mobile: "with experience in billing and a first iOS release",
    general: "from billing to logistics dashboards",
  };
  const change = {
    systems: "Moved the design system work to the top, because it is the main task.",
    mobile: "Moved the iOS work to the top, because the role is mobile.",
    general: "Kept the invoice redesign first, because it is your strongest result.",
  };
  return {
    name: "Marta Reis",
    contact: "marta.reis@example.com | Lisbon, Portugal | portfolio at example.com/marta",
    summary: `Product designer with 7 years in B2B software, ${summary[focus]}. Used to talking with customers and working closely with engineers.`,
    skills:
      focus === "systems"
        ? ["Design systems", "Accessibility", "Figma", "Prototyping", "HTML", "CSS", "React"]
        : ["Figma", "User research", "Design systems", "Prototyping", "HTML", "CSS", "Motion design"],
    experience: [
      {
        role: "Senior Product Designer",
        company: "Northwind Billing",
        dates: "2022 - 2026",
        bullets: [...order[focus], { text: "Led a team of 4 designers across billing", source: "" }],
      },
      {
        role: "Product Designer",
        company: "Tidal Freight",
        dates: "2019 - 2022",
        bullets: [
          same("Designed a shipment tracking dashboard for logistics managers"),
          same("Worked with 6 engineers on accessibility fixes to meet WCAG 2.1 AA"),
          {
            text: "Prototyped features in Figma and tested them with users every two weeks",
            source: "Prototyped new features in Figma and tested them with users every two weeks",
          },
        ],
      },
    ],
    other: [
      { heading: "Education", items: [same("BA Communication Design | University of Porto | 2019")] },
      { heading: "Languages", items: [same("Portuguese, English")] },
    ],
    changes: [change[focus], "Reworded two lines to be shorter. The facts are the same."],
  };
}

export const tailorResume = (job: Pick<Job, "title">): TailoredResume => checkDraft(writeDraft(job), RESUME);
