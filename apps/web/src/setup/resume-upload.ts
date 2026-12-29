import { useRef, useState } from "react";
import type { ResumeFile } from "../api";
import { drawPages, FileProblem, readText } from "../lib/resume-files";

/** Long enough to be a resume, and not a stray line. */
export const isResume = (text: string) => text.trim().length >= 80;

/** Reads an uploaded resume in the browser. Used by the first set-up and by the profile. */
export function useResumeUpload(onRead: (text: string, file: ResumeFile) => void) {
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState("");
  const latest = useRef(0);
  const take = async (f: File) => {
    const turn = ++latest.current;
    setError(undefined);
    setReading(f.name);
    try {
      const t = (await readText(f))
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (turn !== latest.current) return;
      if (!isResume(t)) {
        setError("No readable text in that file. It may be a scan. Paste the text below.");
        return;
      }
      // The preview is extra: if the pages can't be drawn or take over 10 seconds, the text still counts.
      const drawn = /\.pdf$/i.test(f.name)
        ? await Promise.race([drawPages(f), new Promise<never>((_, stop) => setTimeout(stop, 10_000))]).catch(() => ({}))
        : {};
      if (turn !== latest.current) return;
      onRead(t.slice(0, 60000), { name: f.name, size: f.size, at: Date.now(), ...drawn });
    } catch (e) {
      if (turn === latest.current) setError(e instanceof FileProblem ? e.message : "That file couldn't be read. Paste the text below.");
    } finally {
      if (turn === latest.current) setReading("");
    }
  };
  return { take, reading, error };
}
