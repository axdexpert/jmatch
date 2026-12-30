import { saveFile } from "../lib/save-file";
import { adviceOf, type Job, overruleOf, REASON, STATUS, VERDICT } from "./model";

/** Quoted, and with a quote mark before anything a spreadsheet would run as a formula. */
const cell = (value: string | number) => {
  const text = String(value);
  return `"${(/^[=+\-@\t]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
const date = (time: number | null) => (time ? new Date(time).toISOString() : "");

function reason(job: Job): string {
  const overrule = overruleOf(job);
  return overrule ? [overrule.reason && REASON[overrule.reason], overrule.note].filter(Boolean).join(": ") : "";
}

export function toCsv(jobs: Job[]): string {
  const rows = [
    [
      "Title",
      "Company",
      "Place",
      "Score",
      "Assistant's advice",
      "Your advice",
      "Your reason",
      "Status",
      "Found",
      "Applied",
      "Link",
      "Notes",
    ],
    ...jobs.map((job) => [
      job.title,
      job.company,
      job.location,
      job.score,
      VERDICT[job.verdict],
      VERDICT[adviceOf(job)],
      reason(job),
      STATUS[job.status],
      date(job.addedAt),
      date(job.appliedAt),
      job.url,
      job.notes,
    ]),
  ];
  // The mark at the start makes Excel read it as UTF-8.
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}`;
}

export const exportCsv = (jobs: Job[]) => saveFile("applications.csv", toCsv(jobs));
