import type { Sample } from "./sample.ts";

/** Any number of made-up postings, for testing. The same numbers always give the same postings. */

const LEVELS = ["", "Senior ", "Lead ", "Staff ", "Junior "];
const ROLES = ["product designer", "UX designer", "UX researcher", "design systems designer", "service designer", "UX engineer"];
const TEAMS = ["", ", billing", ", onboarding", ", mobile", ", internal tools", ", growth", ", reporting and analytics"];
const FIRST = [
  "Amber",
  "Birch",
  "Cobalt",
  "Drift",
  "Elm",
  "Fjord",
  "Garnet",
  "Hollow",
  "Indigo",
  "Jasper",
  "Kelp",
  "Lumen",
  "Maple",
  "Größe",
];
const SECOND = ["Ledger", "Freight", "Health", "Grid", "Desk", "Learning", "Kitchen", "Rail", "Works", "Pay"];
const LOCATIONS = [
  "Lisbon, hybrid",
  "Remote, Europe",
  "Berlin, hybrid",
  "Porto, on site",
  "Remote, Portugal",
  "Madrid, hybrid",
  "Amsterdam, hybrid",
];

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function manyPostings(count: number, prefix: string): Sample[] {
  let seed = 7;
  const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  const pick = (from: string[]) => from[Math.floor(random() * from.length)] ?? "";
  const points = (most: number) => Math.round(most * (0.3 + 0.7 * random()));
  return Array.from({ length: count }, (_, i): Sample => {
    const company = `${pick(FIRST)} ${pick(SECOND)}`;
    const pay = 40 + Math.floor(random() * 50);
    return {
      id: `${prefix}-${i}`,
      title: capital(`${pick(LEVELS)}${pick(ROLES)}${pick(TEAMS)}`),
      company,
      location: pick(LOCATIONS),
      ...(random() > 0.3 && { pay: `€${pay},000 to €${pay + 12},000` }),
      parts: [points(40), points(25), points(20), points(15)],
      why: ["Your B2B product design experience covers the main ask."],
      gaps: ["This is a made-up posting for testing."],
      advice: "Read the gaps, then decide.",
      description: `${company} is hiring a designer.`,
    };
  });
}
