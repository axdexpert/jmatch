import { toast } from "@twoux/ui";

type Downloads = { save(file: { filename: string; data: Blob | string }): Promise<void> };
declare global {
  interface Window {
    /** Only there when the demo is shown as a page on claude.ai, which blocks ordinary downloads. */
    claude?: { use?(name: "downloads"): Promise<Downloads> };
  }
}

export async function saveFile(filename: string, data: Blob | string): Promise<void> {
  const downloads = await window.claude?.use?.("downloads").catch(() => null);
  if (downloads) {
    try {
      await downloads.save({ filename, data });
    } catch (error) {
      if ((error as { code?: string }).code !== "declined") toast.error("File not saved. Try again, or open the page in a browser.");
      return;
    }
  } else {
    const url = URL.createObjectURL(typeof data === "string" ? new Blob([data], { type: "text/csv" }) : data);
    Object.assign(document.createElement("a"), { href: url, download: filename }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  toast.success(`${filename} saved`);
}
