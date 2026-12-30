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

/** By what the score leaves room for, so a posting never praises a poor match. */
const TEXTS = {
  apply: {
    why: [
      "You did this kind of work at Northwind Billing for four years.",
      "Your 60-component design system matches what they need.",
      "You ran 45 customer interviews. They want weekly contact with users.",
    ],
    advice: "Apply. The main ask is work you have done.",
  },
  maybe: {
    why: [
      "Your prototyping and testing skills cover part of the brief.",
      "You know B2B software, which they ask for.",
      "You worked closely with engineers at Tidal Freight.",
    ],
    advice: "Read the gaps, then decide.",
  },
  skip: {
    why: ["Your Figma skills fit."],
    advice: "Skip, unless you know something the posting doesn’t say.",
  },
};
const GAPS = [
  "They ask for motion design. Your resume doesn’t mention it.",
  "They want React experience. You list HTML and CSS only.",
  "The posting doesn’t say how large the design team is.",
  "They ask for people management. Your resume shows none.",
  "They mention SQL as a plus. Your resume doesn’t show it.",
];
const PRODUCTS = [
  "planning tools for small companies",
  "software for warehouses",
  "a booking platform for clinics",
  "reporting tools for finance teams",
  "learning software for schools",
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
    const parts: Sample["parts"] = [points(40), points(25), points(20), points(15)];
    const score = parts.reduce((sum, part) => sum + part, 0);
    const { why, advice } = TEXTS[score >= 75 ? "apply" : score >= 55 ? "maybe" : "skip"];
    const turn = (from: string[]) => from[i % from.length] ?? "";
    return {
      id: `${prefix}-${i}`,
      title: capital(`${pick(LEVELS)}${pick(ROLES)}${pick(TEAMS)}`),
      company,
      location: pick(LOCATIONS),
      ...(random() > 0.3 && { pay: `€${pay},000 to €${pay + 12},000` }),
      parts,
      why: [turn(why)],
      gaps: [turn(GAPS)],
      advice,
      description: `${company} makes ${turn(PRODUCTS)}. This is a made-up posting.\n\nWhat we ask for\n• Product design experience\n• Figma and prototyping\n• Regular contact with users`,
    };
  });
}
