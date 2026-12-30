import type { Job, Profile, Reason, Status, Verdict, Views } from "./schema.ts";

/** Made-up data. Every person, company and job here is fictional. */

const DAY = 86_400_000;
const PART_NAMES = ["skills", "level", "prefs", "place"] as const;

export type Sample = {
  id: string;
  title: string;
  company: string;
  location: string;
  pay?: string;
  /** Points for skills, level, what the person wants, and place. */
  parts: [number, number, number, number];
  /** Days ago the job was found. */
  ago?: number;
  /** What happened to it, in days ago. */
  history?: [Status, number][];
  /** Where the person disagreed with the advice, in days ago. */
  overrules?: [Verdict, Reason, string, number][];
  blocker?: string;
  notes?: string;
  why: string[];
  gaps: string[];
  advice: string;
  description: string;
};

export function toJob(sample: Sample, now = Date.now()): Omit<Job, "version"> {
  const at = (daysAgo: number) => Math.round(now - daysAgo * DAY);
  const history = sample.history ?? [];
  const applied = history.find(([status]) => status === "applied");
  const score = sample.parts.reduce((sum, points) => sum + points, 0);
  return {
    id: sample.id,
    title: sample.title,
    company: sample.company,
    location: sample.location,
    pay: sample.pay ?? "",
    url: `https://example.com/jobs/${sample.id}`,
    description: sample.description,
    parts: Object.fromEntries(PART_NAMES.map((name, i) => [name, sample.parts[i]])) as Job["parts"],
    score,
    verdict: sample.blocker || score < 55 ? "skip" : score < 75 ? "maybe" : "apply",
    overrules: (sample.overrules ?? []).map(([verdict, reason, note, days]) => ({ verdict, reason, note, at: at(days) })),
    blocker: sample.blocker ?? "",
    why: sample.why,
    gaps: sample.gaps,
    advice: sample.advice,
    notes: sample.notes ?? "",
    status: history.at(-1)?.[0] ?? "new",
    addedAt: at(sample.ago ?? 0),
    appliedAt: applied ? at(applied[1]) : null,
    history: [{ status: "new" as const, at: at(sample.ago ?? 0) }, ...history.map(([status, days]) => ({ status, at: at(days) }))],
    tailoring: false,
  };
}

export const RESUME = `Marta Reis
marta.reis@example.com | Lisbon, Portugal | portfolio at example.com/marta

Product designer with 7 years in B2B software.

Experience
Senior Product Designer | Northwind Billing | 2022 - 2026
Redesigned the invoice flow used by 3,200 finance teams, cutting support tickets by 28%
Built and maintained a design system of 60 components in Figma
Ran 45 customer interviews and shared findings with product and engineering
Helped the mobile team ship its first iOS app

Product Designer | Tidal Freight | 2019 - 2022
Designed a shipment tracking dashboard for logistics managers
Prototyped new features in Figma and tested them with users every two weeks
Worked with 6 engineers on accessibility fixes to meet WCAG 2.1 AA

Education
BA Communication Design | University of Porto | 2019

Skills
Figma, prototyping, user research, design systems, HTML, CSS, accessibility
Languages: Portuguese, English`;

export const PROFILE: Profile = {
  file: null,
  resume: RESUME,
  roles: ["Product designer", "Senior product designer"],
  level: "Senior",
  places: ["Lisbon", "Remote in Europe"],
  setup: "Hybrid or remote",
  pay: "€55,000 a year",
  contract: "Permanent",
  must: ["B2B software", "English speaking"],
  avoid: ["Gambling", "Relocation"],
  note: "A small design team where I talk to customers every week.",
  email: "marta.reis@example.com",
  phone: "+351 555 0100",
  frequency: "1h",
  channels: ["email", "whatsapp"],
  minScore: 55,
  alertsOn: true,
};

export const BLANK_PROFILE: Profile = {
  file: null,
  resume: "",
  roles: [],
  level: "Any level",
  places: [],
  setup: "Any set-up",
  pay: "",
  contract: "Any contract",
  must: [],
  avoid: [],
  note: "",
  email: "",
  phone: "",
  frequency: "1d",
  channels: ["email"],
  minScore: 55,
  alertsOn: false,
};

const all = { id: "all", name: "All", filters: {}, sort: null };
export const VIEWS: { matches: Views; tracker: Views } = {
  matches: {
    defaultId: "all",
    views: [
      all,
      { id: "strong", name: "Strong fits", filters: { advice: ["apply"] }, sort: null },
      { id: "remote", name: "Remote", filters: { setup: ["remote"] }, sort: null },
    ],
  },
  tracker: {
    defaultId: "all",
    views: [
      all,
      { id: "active", name: "In progress", filters: { status: ["applied", "interview", "offer"] }, sort: null },
      { id: "closed", name: "Closed", filters: { status: ["rejected", "skipped"] }, sort: null },
    ],
  },
};

const post = (company: string, does: string, want: string[]) =>
  `${company} ${does}\n\nWhat we ask for\n${want.map((item) => `• ${item}`).join("\n")}`;

export const JOBS: Sample[] = [
  {
    id: "a1",
    title: "Senior product designer",
    company: "Ledgerly",
    location: "Lisbon, hybrid",
    pay: "€58,000 to €70,000",
    parts: [36, 24, 19, 14],
    why: [
      "You redesigned an invoice flow for 3,200 finance teams, and this role owns invoicing.",
      "Your 60-component design system matches their main project.",
      "You ran 45 customer interviews. They want weekly contact with users.",
    ],
    gaps: ["They ask for motion design. Your resume doesn’t mention it."],
    advice: "Apply today. Lead with the invoicing work.",
    description: post(
      "Ledgerly",
      "makes accounting software for small companies. You will own the invoicing product and grow our design system.",
      [
        "5+ years in product design, B2B preferred",
        "Experience building design systems in Figma",
        "Regular customer research",
        "Motion design is a plus",
      ],
    ),
  },
  {
    id: "a2",
    title: "Product designer, design systems",
    company: "Kestrel Cloud",
    location: "Remote, Europe",
    pay: "€60,000 to €75,000",
    parts: [33, 22, 14, 14],
    ago: 0.1,
    why: ["You built and maintained a 60-component system in Figma.", "You worked on WCAG 2.1 AA fixes with 6 engineers."],
    gaps: ["They want React experience. You list HTML and CSS only.", "The posting doesn’t say how large the design team is."],
    advice: "Apply, and say plainly that you work in HTML and CSS, not React.",
    description: post(
      "Kestrel Cloud",
      "runs hosting for developers. You will look after the component library used by nine product teams.",
      ["Design system experience", "Accessibility knowledge", "Comfort reading React code"],
    ),
  },
  {
    id: "a3",
    title: "Lead product designer, mobile payments and merchant onboarding",
    company: "Größe & Söhne Pay",
    location: "Berlin, hybrid",
    pay: "€80,000 to €95,000",
    parts: [25, 14, 13, 8],
    ago: 0.2,
    why: ["You know billing and finance users well.", "You helped ship an iOS app."],
    gaps: ["They ask for 3 years of managing designers. Your resume shows none.", "Two office days a week in Berlin."],
    advice: "Only worth it if you would travel to Berlin and can show leadership in another way.",
    description: post("Größe & Söhne Pay", "builds card terminals and payment apps. You will lead a team of four designers.", [
      "3+ years managing designers",
      "Native mobile product experience",
      "Two days a week in Berlin",
    ]),
  },
  {
    id: "a4",
    title: "UX designer",
    company: "Lucky Orbit",
    location: "Lisbon, on site",
    parts: [26, 17, 3, 5],
    ago: 0.3,
    blocker: "This is an online casino, and gambling is on your “never show me” list.",
    why: ["Your prototyping and testing skills fit."],
    gaps: ["Pay isn’t stated."],
    advice: "Skip.",
    description: post("Lucky Orbit", "runs online casino games.", ["3+ years in UX", "On site in Lisbon"]),
  },
  {
    id: "a5",
    title: "Product designer",
    company: "Fernway Logistics",
    location: "Remote, Portugal",
    pay: "€52,000 to €60,000",
    parts: [34, 20, 15, 12],
    ago: 2,
    history: [["opened", 1]],
    why: ["You designed a tracking dashboard for logistics managers at Tidal Freight.", "You test prototypes with users every two weeks."],
    gaps: ["The pay range starts below your minimum."],
    advice: "Apply, and ask about pay in the first call.",
    description: post("Fernway Logistics", "makes route planning tools for transport companies.", [
      "Dashboards for expert users",
      "Usability testing",
      "Logistics knowledge is a plus",
    ]),
  },
  {
    id: "a6",
    title: "Senior UX designer, billing",
    company: "Harbor Health",
    location: "Remote, Europe",
    pay: "€65,000",
    parts: [35, 23, 17, 14],
    ago: 9,
    history: [
      ["saved", 8],
      ["applied", 7],
      ["interview", 2],
    ],
    notes: "Portfolio review with Jo. Prepare the invoice case.",
    why: ["Billing is the core of the role and of your last four years."],
    gaps: ["Healthcare experience is preferred."],
    advice: "Apply.",
    description: post("Harbor Health", "makes software for clinics.", ["Billing or finance product experience", "Healthcare is a plus"]),
  },
  {
    id: "a7",
    title: "Product designer",
    company: "Mosaic Desk",
    location: "Porto, hybrid",
    parts: [31, 21, 14, 11],
    ago: 12,
    history: [["applied", 11]],
    why: ["Your B2B dashboard work fits their product."],
    gaps: ["Porto office once a week."],
    advice: "Apply.",
    description: post("Mosaic Desk", "makes help desk software.", ["4+ years in B2B products", "Figma and prototyping"]),
  },
  {
    id: "a8",
    title: "Staff product designer",
    company: "Quillstone",
    location: "Remote, Europe",
    parts: [27, 12, 15, 14],
    ago: 20,
    history: [
      ["applied", 18],
      ["rejected", 10],
    ],
    why: ["Strong match on design systems."],
    gaps: ["They ask for 10+ years. You have 7."],
    advice: "A stretch on level.",
    description: post("Quillstone", "makes contract software.", ["10+ years in product design", "Design systems at scale"]),
  },
];

/** Found by the next search. */
export const LATER: Sample[] = [
  {
    id: "b1",
    title: "Senior product designer, reporting",
    company: "Tallyboard",
    location: "Remote, Europe",
    pay: "€62,000 to €72,000",
    parts: [34, 24, 17, 15],
    why: [
      "You designed dashboards for expert users at Tidal Freight.",
      "Your invoice redesign cut support tickets by 28%, the kind of result they ask for.",
    ],
    gaps: ["They mention SQL as a plus. Your resume doesn’t show it."],
    advice: "Apply. It opened today.",
    description: post("Tallyboard", "makes reporting tools for finance teams.", [
      "Dashboards and data-heavy screens",
      "Results you can measure",
      "SQL is a plus",
    ]),
  },
  {
    id: "b2",
    title: "Product designer, contract",
    company: "Brightpeg",
    location: "Remote",
    parts: [29, 20, 8, 6],
    why: ["Your research and prototyping skills cover the brief."],
    gaps: ["A six-month contract, and you asked for a permanent job."],
    advice: "Only if you would consider a contract.",
    description: post("Brightpeg", "makes hiring software.", ["Prototyping and research", "Six-month contract"]),
  },
];

/** Older applications, so Insights has a history to show. */
export const PAST: Sample[] = [
  {
    id: "h1",
    title: "Senior product designer",
    company: "Bramble HR",
    location: "Dublin, hybrid",
    parts: [35, 23, 17, 13],
    ago: 78,
    history: [
      ["applied", 76],
      ["interview", 66],
      ["rejected", 52],
    ],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Apply.",
    description: post("Bramble HR", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h2",
    title: "Lead UX designer",
    company: "Fieldnote Energy",
    location: "Remote, Europe",
    parts: [24, 14, 15, 11],
    ago: 72,
    overrules: [["apply", "level", "I led two projects at Northwind Billing.", 71]],
    history: [
      ["applied", 70],
      ["rejected", 61],
    ],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Worth a look if the role still interests you.",
    description: post("Fieldnote Energy", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h3",
    title: "Product designer, onboarding",
    company: "Copperline",
    location: "Lisbon, hybrid",
    parts: [31, 20, 16, 12],
    ago: 65,
    history: [["applied", 63]],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Apply.",
    description: post("Copperline", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h4",
    title: "Senior product designer, payments",
    company: "Plumline",
    location: "Remote, Europe",
    parts: [37, 23, 18, 13],
    ago: 57,
    history: [
      ["applied", 55],
      ["interview", 47],
      ["offer", 33],
    ],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Apply.",
    description: post("Plumline", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h5",
    title: "Brand and web designer",
    company: "Wickerwork",
    location: "Amsterdam, hybrid",
    parts: [20, 16, 12, 10],
    ago: 51,
    history: [["applied", 49]],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Worth a look if the role still interests you.",
    description: post("Wickerwork", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h6",
    title: "Product designer, internal tools",
    company: "Juniper Rail",
    location: "Berlin, hybrid",
    parts: [33, 21, 16, 12],
    ago: 43,
    history: [
      ["applied", 41],
      ["interview", 34],
      ["rejected", 24],
    ],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Apply.",
    description: post("Juniper Rail", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h7",
    title: "UX researcher and designer",
    company: "Saltbox Health",
    location: "Remote, Portugal",
    parts: [27, 19, 14, 12],
    ago: 42,
    overrules: [["apply", "skills", "Research is half of what I do.", 41]],
    history: [
      ["applied", 40],
      ["rejected", 30],
    ],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Worth a look if the role still interests you.",
    description: post("Saltbox Health", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h8",
    title: "Senior UX designer",
    company: "Umbra Legal",
    location: "Madrid, hybrid",
    parts: [34, 22, 17, 13],
    ago: 29,
    history: [
      ["applied", 27],
      ["interview", 19],
    ],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Apply.",
    description: post("Umbra Legal", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
  {
    id: "h9",
    title: "Product designer, reporting",
    company: "Northbeam Grid",
    location: "Remote, Europe",
    parts: [30, 19, 15, 12],
    ago: 22,
    history: [["applied", 20]],
    why: ["Your B2B product design experience covers the main ask."],
    gaps: ["Pay isn’t stated."],
    advice: "Apply.",
    description: post("Northbeam Grid", "is hiring a designer.", ["Product design experience", "Figma and prototyping"]),
  },
];

/** Stands in for the score of a posting someone pastes. */
export const PASTED: Omit<Sample, "id" | "title" | "description"> = {
  company: "Added by you",
  location: "",
  parts: [30, 20, 14, 10],
  why: ["Your B2B product design experience covers the main ask."],
  gaps: ["This is a sample gap. The real product would list what your resume doesn’t show."],
  advice: "Read the gaps, then decide.",
};
