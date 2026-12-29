import type { ComboboxOption } from "@twoux/ui";

/** Suggestions only: anything else can be typed. */
const MUST: Record<string, string> = {
  Skills:
    "Figma, Prototyping, User research, Design systems, Accessibility, HTML, CSS, JavaScript, React, Data visualisation, Usability testing, UX writing, Workshops",
  Company:
    "B2B software, Consumer product, Start-up, Established company, Non-profit, Climate or health, Small team, In-house team, Design lead on the team",
  Language: "English speaking, Portuguese speaking, Spanish speaking, German speaking, French speaking, Dutch speaking",
  Conditions:
    "Salary in the posting, Flexible hours, Four-day week, Visa sponsorship, Paid parental leave, Learning budget, Company shares, Home office budget",
};
const AVOID: Record<string, string> = {
  Industries:
    "Gambling, Crypto, Weapons and defence, Tobacco and vaping, Alcohol, Adult content, Fossil fuels, Payday loans, Political campaigns",
  "Ways of working":
    "Relocation, Frequent travel, On-call shifts, Weekend work, Night shifts, Office five days a week, Activity tracking software",
  Hiring:
    "Unpaid trial work, Unpaid internship, Commission-only pay, Recruitment agency, Security clearance, Degree required, No salary in the posting",
};
const list = (groups: Record<string, string>): ComboboxOption[] =>
  Object.entries(groups).flatMap(([group, items]) => items.split(", ").map((label) => ({ value: label, label, group })));

/** Chosen answers that aren't suggestions come first. What the other field already holds is left out, so the two never disagree. */
function options(all: ComboboxOption[], chosen: string[], other: string[]): ComboboxOption[] {
  const taken = new Set(other.map((o) => o.toLowerCase()));
  return [
    ...chosen.filter((c) => !all.some((o) => o.value === c)).map((c) => ({ value: c, label: c, group: "Your own" })),
    ...all.filter((o) => chosen.includes(o.value) || !taken.has(o.value.toLowerCase())),
  ];
}
/** Skills named in the resume come before the rest. */
export function mustOptions(chosen: string[], avoid: string[], resume: string): ComboboxOption[] {
  const text = resume.toLowerCase();
  const known = (o: ComboboxOption) =>
    o.group === "Skills" && new RegExp(`(?<![\\p{L}\\p{N}])${o.label.toLowerCase()}(?![\\p{L}\\p{N}])`, "u").test(text);
  const all = list(MUST);
  return options(
    [
      ...all.filter(known).map((o) => ({ ...o, group: "Skills in your resume" })),
      ...all.filter((o) => !known(o)).map((o) => (o.group === "Skills" ? { ...o, group: "Other skills" } : o)),
    ],
    chosen,
    avoid,
  );
}
export const avoidOptions = (chosen: string[], must: string[]) => options(list(AVOID), chosen, must);
