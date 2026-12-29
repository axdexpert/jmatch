/** Suggestions only: any other title can be typed. */
export const TITLES = [
  "Product designer",
  "Senior product designer",
  "Lead product designer",
  "Staff product designer",
  "Principal product designer",
  "UX designer",
  "Senior UX designer",
  "UI designer",
  "UX researcher",
  "UX writer",
  "Content designer",
  "Service designer",
  "Interaction designer",
  "Design engineer",
  "Design systems designer",
  "Head of design",
  "Design manager",
  "Product manager",
  "Front-end engineer",
];

/** Titles a resume already names, in the order it names them, as a first guess at the job someone wants. */
export const titlesIn = (text: string) =>
  TITLES.map((t) => ({ t, at: text.search(new RegExp(`\\b${t}\\b`, "i")) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at || b.t.length - a.t.length)
    .slice(0, 3)
    .map((x) => x.t);
