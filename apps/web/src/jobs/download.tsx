import { DropdownMenuItem, toast } from "@twoux/ui";
import { Download, FileText } from "lucide-react";
import { fitsPdfFont, layOut, makeDocx, makePdf, resumeFileName } from "../lib/resume-files";
import { saveFile } from "../lib/save-file";
import type { Job } from "./model";

export async function downloadResume(job: Job, type: "pdf" | "docx") {
  if (!job.resume) return;
  const blocks = layOut(job.resume);
  if (type === "pdf" && !fitsPdfFont(blocks)) {
    toast.error("Resume not made as a PDF: it uses letters it can't draw. Download it as Word and save as PDF from there.");
    return;
  }
  let file: Blob;
  try {
    file = await (type === "pdf" ? makePdf(blocks) : makeDocx(blocks));
  } catch {
    toast.error("File not made. Check your connection and try again.");
    return;
  }
  await saveFile(resumeFileName(job, type), file);
}

/** The formats a tailored resume comes in, for the split button and the row menu. */
export const DownloadItems = ({ job }: { job: Job }) => (
  <>
    <DropdownMenuItem onSelect={() => void downloadResume(job, "pdf")}>
      <Download />
      Download resume (PDF)
    </DropdownMenuItem>
    <DropdownMenuItem onSelect={() => void downloadResume(job, "docx")}>
      <FileText />
      Download resume (Word)
    </DropdownMenuItem>
  </>
);
