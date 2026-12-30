import { z } from "@hono/zod-openapi";

/**
 * The single source of truth for data shapes. The OpenAPI document, the web client,
 * its Query options and its runtime validators are all generated from this file.
 */

export const StatusSchema = z.enum(["new", "saved", "opened", "applied", "interview", "offer", "rejected", "skipped"]).openapi("Status");
export const VerdictSchema = z.enum(["apply", "maybe", "skip"]).openapi("Verdict");
/** `.nullable()` would make the shared type itself nullable in the OpenAPI document. */
const orNull = <T extends z.ZodType>(schema: T) => z.union([schema, z.null()]);
/** Milliseconds since 1970. */
const time = z.number().int();

export const ResumeLineSchema = z
  .object({
    id: z.number().int(),
    kind: z.enum(["name", "contact", "summary", "skill", "job", "head", "bullet"]),
    text: z.string(),
    /** Why this line has no source in the resume. Empty when it has one. */
    flag: z.string(),
    /** Whether the line is in the download. Flagged lines start out of it. */
    on: z.boolean(),
  })
  .openapi("ResumeLine");

export const TailoredResumeSchema = z
  .object({ lines: z.array(ResumeLineSchema), changes: z.array(z.string()), at: time })
  .openapi("TailoredResume");

export const ReasonSchema = z.enum(["skills", "level", "pay", "place", "company", "other"]).openapi("Reason");
/** The person disagreed with the assistant's advice, and said why. A null verdict takes the assistant's advice back. */
export const OverruleSchema = z
  .object({ verdict: orNull(VerdictSchema), reason: orNull(ReasonSchema), note: z.string(), at: time })
  .openapi("Overrule");

export const JobSchema = z
  .object({
    id: z.string(),
    /** Rises with every change on the server. The client uses it to ignore stale data. */
    version: z.number().int(),
    title: z.string(),
    company: z.string(),
    location: z.string(),
    pay: z.string(),
    url: z.string(),
    description: z.string(),
    parts: z.object({ skills: z.number(), level: z.number(), prefs: z.number(), place: z.number() }),
    score: z.number().int().min(0).max(100),
    /** What the assistant advised. It stays as it was when the person disagrees. */
    verdict: VerdictSchema,
    /** Every time the person disagreed, oldest first. The last one counts. */
    overrules: z.array(OverruleSchema),
    blocker: z.string(),
    why: z.array(z.string()),
    gaps: z.array(z.string()),
    advice: z.string(),
    notes: z.string(),
    status: StatusSchema,
    addedAt: time,
    appliedAt: time.nullable(),
    history: z.array(z.object({ status: StatusSchema, at: time })),
    /** A resume for this job is being written right now. */
    tailoring: z.boolean(),
    /** Why the last resume couldn't be written. */
    problem: z.string().optional(),
    resume: TailoredResumeSchema.optional(),
  })
  .openapi("Job");

export const SearchSchema = z
  .object({
    running: z.boolean(),
    /** How many of the postings found so far have a score. */
    done: z.number().int(),
    total: z.number().int(),
    /** The jobs the last search added, once it is over. */
    found: z.array(z.string()),
    /** What went wrong in the last search, when something did. */
    problem: z.string().optional(),
  })
  .openapi("Search");
export const SearchUpdateSchema = z.object({ version: z.number().int(), search: SearchSchema }).openapi("SearchUpdate");
export const JobListSchema = z.object({ version: z.number().int(), jobs: z.array(JobSchema), search: SearchSchema }).openapi("JobList");

/** What a request did. `id` undoes it, when it can be undone. */
export const ChangeSchema = z
  .object({ id: z.string().nullable(), version: z.number().int(), jobs: z.array(JobSchema), removed: z.array(z.string()) })
  .openapi("Change");

/** Everything the server says without being asked. */
export const ServerEventSchema = z
  .discriminatedUnion("type", [
    ChangeSchema.omit({ id: true })
      .extend({ type: z.literal("jobs.changed") })
      .openapi("JobsChangedEvent"),
    SearchUpdateSchema.extend({ type: z.literal("search.changed") }).openapi("SearchChangedEvent"),
    /** What is on screen can't be brought up to date piece by piece: load everything again. */
    z.object({ type: z.literal("resync") }).openapi("ResyncEvent"),
  ])
  .openapi("ServerEvent");
/** `at` is when it happened, so the page can tell how far behind it is. */
export const StreamMessageSchema = z.object({ at: time, event: ServerEventSchema }).openapi("StreamMessage");

export const ResumeFileSchema = z
  .object({
    name: z.string(),
    size: z.number(),
    at: time,
    pages: z.number().int().optional(),
    /** Pictures of a PDF's first pages, for the preview. */
    images: z.array(z.string().startsWith("data:image/")).max(3).optional(),
  })
  .openapi("ResumeFile");

export const ProfileSchema = z
  .object({
    /** Null when the text was pasted. */
    file: orNull(ResumeFileSchema),
    resume: z.string().max(60_000),
    roles: z.array(z.string()),
    level: z.string(),
    places: z.array(z.string()),
    setup: z.string(),
    pay: z.string(),
    contract: z.string(),
    must: z.array(z.string()),
    avoid: z.array(z.string()),
    note: z.string(),
    email: z.string(),
    phone: z.string(),
    frequency: z.enum(["30m", "1h", "1d", "1w"]),
    channels: z.array(z.enum(["email", "whatsapp", "claude"])),
    minScore: z.number().int(),
    alertsOn: z.boolean(),
  })
  .openapi("Profile");
export const ProfilePatchSchema = ProfileSchema.partial().openapi("ProfilePatch");

export const ListNameSchema = z.enum(["matches", "tracker"]).openapi("ListName");
export const SortSchema = z.object({ by: z.string(), dir: z.enum(["asc", "desc"]) }).openapi("Sort");
export const ViewSchema = z
  .object({
    id: z.string(),
    name: z.string().trim().min(1),
    filters: z.record(z.string(), z.array(z.string())),
    sort: orNull(SortSchema),
  })
  .openapi("View");
export const ViewsSchema = z.object({ views: z.array(ViewSchema).min(1), defaultId: z.string() }).openapi("Views");

export const WorkspaceSchema = z
  .object({
    profile: ProfileSchema,
    views: z.object({ matches: ViewsSchema, tracker: ViewsSchema }),
    /** Someone new: they answer three questions before they see any jobs. */
    onboarding: z.boolean(),
    /** Whether the list of first things to do is shown. */
    guide: z.boolean(),
    /** Whether there is an earlier workspace to go back to. */
    hasPrevious: z.boolean(),
    /** Whether real services find, score and write here. The sample is scripted on every server. */
    live: z.boolean(),
    /** Whether this server has the tools for testing bad days. */
    qaTools: z.boolean(),
  })
  .openapi("Workspace");

/** More jobs on top of the hand-written ones. They come in live. */
export const SampleSizeSchema = z.object({ jobs: z.coerce.number().int().min(0).max(5000).default(0) });

/** For trying the product before adding anything. */
export const ExampleSchema = z.object({ resume: z.string(), jobs: z.array(JobSchema) }).openapi("Example");

export const JobIdsSchema = z.object({ ids: z.array(z.string()).min(1) }).openapi("JobIds");
export const DecisionSchema = JobIdsSchema.extend({ status: StatusSchema }).openapi("Decision");
export const JobPatchSchema = z
  .object({ notes: z.string().max(10_000), lines: z.array(ResumeLineSchema.pick({ id: true, text: true, on: true })) })
  .partial()
  .openapi("JobPatch");
export const NewOverruleSchema = z
  .object({ verdict: orNull(VerdictSchema), reason: orNull(ReasonSchema), note: z.string().trim().max(300) })
  .refine(({ verdict, reason }) => verdict === null || reason !== null, "Say why, so the advice can be checked later.")
  .refine(({ reason, note }) => reason !== "other" || note !== "", "Say what the reason is.")
  .openapi("NewOverrule");
export const PostingSchema = z
  .object({
    posting: z.string().trim().min(80, "Paste the full posting, not only the link."),
    url: z.string(),
    /** True for a job the person already applied to. */
    applied: z.boolean(),
  })
  .openapi("Posting");
export const FinishOnboardingSchema = z.object({ alertsOn: z.boolean() }).openapi("FinishOnboarding");
export const GuideSchema = z.object({ shown: z.boolean() }).openapi("Guide");

/** Trouble to cause on purpose. */
export const TroubleSchema = z
  .object({
    /** Added to every answer. */
    slowMs: z.number().int().min(0).max(10_000),
    /** Turns down the next change, once. */
    refuseNext: z.boolean(),
  })
  .openapi("Trouble");
export const LoadSchema = z
  .object({ jobs: z.number().int().min(1).max(5000), perSecond: z.number().int().min(1).max(1000) })
  .openapi("Load");
export const DropSchema = z.object({ /** How long new connections are turned down. */ seconds: z.number().min(0).max(60) }).openapi("Drop");
export const ProblemSchema = z.object({ message: z.string() }).openapi("Problem");

export type Status = z.infer<typeof StatusSchema>;
export type Verdict = z.infer<typeof VerdictSchema>;
export type ResumeLine = z.infer<typeof ResumeLineSchema>;
export type TailoredResume = z.infer<typeof TailoredResumeSchema>;
export type Job = z.infer<typeof JobSchema>;
export type JobPatch = z.infer<typeof JobPatchSchema>;
export type JobList = z.infer<typeof JobListSchema>;
export type SearchUpdate = z.infer<typeof SearchUpdateSchema>;
export type ServerEvent = z.infer<typeof ServerEventSchema>;
export type StreamMessage = z.infer<typeof StreamMessageSchema>;
export type Trouble = z.infer<typeof TroubleSchema>;
export type Reason = z.infer<typeof ReasonSchema>;
export type NewOverrule = z.infer<typeof NewOverruleSchema>;
export type Change = z.infer<typeof ChangeSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ProfilePatch = z.infer<typeof ProfilePatchSchema>;
export type ListName = z.infer<typeof ListNameSchema>;
export type Views = z.infer<typeof ViewsSchema>;
export type Workspace = z.infer<typeof WorkspaceSchema>;
export type Example = z.infer<typeof ExampleSchema>;
export type Posting = z.infer<typeof PostingSchema>;
