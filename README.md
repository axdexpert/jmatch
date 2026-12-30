# jmatch

[![Demo, step by step: add a resume, choose the jobs you want, see every job scored, filter and search, read why one fits, tailor the resume without invented skills, download it, then track applications, read insights and set alerts.](brand/jmatch-demo.webp)](brand/jmatch-demo.mp4)

<sub>The real app with its sample data. Waiting times are shortened. Select it for the full-quality video.</sub>

A job list that scores every posting against your resume, says why, and tailors the resume for the ones worth applying to. You apply yourself, and each application is tracked.

The question behind it: **how do you let software write about you without it making things up?** Every tailored line has to name the resume line it came from. Lines with a new number, name or tool are left out of the download until you confirm they're true. So are skills your resume doesn't list.

The result is made for the applicant tracking systems (ATS) many employers filter with: it uses the posting's own words where they are true, in [a plain template that software can read](#the-resume-template-and-applicant-tracking-systems-ats).

> Out of the box no AI model runs, and nothing is searched or sent. Scores and drafts are written in advance, so the demo is free and behaves the same every time. Marta Reis, the companies and the jobs are made up. To use it for your own job search, [connect Claude and TheirStack](#use-it-for-real).

## Run it

Needs Node 22.18 or later and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5181
```

Choose **Explore with sample data** to skip the set-up. 5,000 made-up jobs then come in at 500 a second. Scroll, search or open a job meanwhile: the bar under the list shows how few rows are really on the page.

`pnpm build && pnpm start` runs the production build from one server on http://127.0.0.1:8788.

## Use it for real

You bring your own accounts, and both charge for use. [TheirStack](https://theirstack.com) finds the jobs. Claude reads each one, scores it against your resume, and writes the tailored version.

**1. Make a settings file**

```bash
cp .env.example .env
```

`LIVE=1` in it is the switch. Without that line nothing is spent, even if your keys are set.

**2. Connect Claude**

Sign in with a [Claude Console](https://platform.claude.com) account. The server finds the sign-in by itself, so there is no key to copy:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

The Console is separate from claude.ai and has its own billing. A claude.ai plan doesn't pay for this app directly, though [some plans include API credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) you can claim. If you prefer a key, create one in the Console and put it in `.env` as `ANTHROPIC_API_KEY`.

**3. Connect TheirStack**

Create an API key in your TheirStack account and put it in `.env` as `THEIRSTACK_API_KEY`. You can skip this step: you can then still paste postings you found yourself, and Claude scores those.

**4. Start it and add your resume**

Run `pnpm dev`, go through the set-up, and choose **Find jobs**. If you opened the sample before, choose **Start as a new user** first. The sample is always scripted and never spends anything.

| Setting                | What it does                                                                   |
| ---------------------- | ------------------------------------------------------------------------------ |
| `LIVE`                 | `1` uses the real services                                                     |
| `ANTHROPIC_API_KEY`    | Not needed after `ant auth login`                                              |
| `THEIRSTACK_API_KEY`   | Needed to search for jobs                                                      |
| `THEIRSTACK_LIMIT`     | The most jobs one search buys: 1 to 25, normally 10                            |
| `THEIRSTACK_COUNTRIES` | Two-letter country codes, such as `PT,ES`. Leave it empty to search everywhere |

**What it costs.** TheirStack takes one credit for each job it returns. Claude is asked once for each job scored and once for each resume written. Finishing the set-up runs the first search. After that a search runs only when you ask for one. Set `THEIRSTACK_COUNTRIES`, or you will also pay for remote jobs you can't take, such as ones only open in India. Jobs you already bought are left out of the next search, until the server restarts and forgets them.

**What leaves your computer.** Claude gets your resume, your answers and the postings. TheirStack gets your job titles, your work set-up and the countries. Nothing is sent to employers.

**If it doesn't work**, the page says which service turned you down, and the server's log has the full answer.

The code is in `apps/server/src/live.ts`. To use another job board or model, write the same three functions: `find`, `score` and `write`.

## The resume template and applicant tracking systems (ATS)

Many employers use an applicant tracking system (ATS). It takes the text out of your file, sorts it into fields such as name, employer and dates, and lets recruiters search and filter. A designed resume can look perfect and still arrive as nonsense: two columns get read across, text inside a picture is lost, and a heading like "My journey" isn't recognised as experience.

jmatch takes your content out of the design and sets it again in one plain template:

```mermaid
flowchart LR
  A["Your file<br/>PDF, Word or text"] --> B["Plain text"] --> C["Lines with a role:<br/>name, job, bullet, skill"]
  C --> D["Each line is checked<br/>against your resume"] --> E["One template"] --> F["PDF or Word"]
```

| The template has                                              | Because                                                  |
| ------------------------------------------------------------- | -------------------------------------------------------- |
| One column, no tables or text boxes                           | The text is stored in the order you read it              |
| Real text, never a picture of text                            | It can be selected, searched and copied out              |
| Plain headings: Summary, Skills, Experience                   | They are the names software looks for                    |
| Each job as `Role \| Company \| Dates` on its own line        | The three facts stay together                            |
| Contact details in the page itself, not in a header or footer | Some software skips headers and footers                  |
| Helvetica in the PDF, Arial in Word, simple bullets, no icons | Unusual fonts and symbols can turn into the wrong letter |
| Special spaces, hyphens and arrows replaced by ordinary ones  | They can break a word in two for a search                |

A browser test downloads the PDF, reads its text back, and fails if a section is missing or out of order.

**Does it pass the ATS?** No template can promise that. There is no shared ATS score: every product works differently, and each employer sets its own filters. What the template does is make sure your words arrive complete and in order. The score in jmatch is something else: how well the job fits you, out of 100 (skills 40, level 25, what you want 20, place 15).

**Where it can go wrong.** The text of a PDF with several columns is taken in the order the file stores it, which can be mixed up. Check it under **Profile**, **Text** and correct it there. A scan has no text, so paste it instead. The PDF only has Western European letters. For others, download the Word file.

The template is `layOut`, `makePdf` and `makeDocx` in `apps/web/src/lib/resume-files.ts`.

## How it works

```mermaid
flowchart LR
  S["Zod schemas<br/>apps/server/src/schema.ts"] --> O[openapi.json] --> G["Generated client,<br/>Query options, validators"]
  W[Workspace on the server] -- "server-sent events" --> R["stream.ts"] --> M["merge.ts"]
  W -- "lists and answers" --> M --> Q[(TanStack Query cache)] --> U[Components]
  L["URL: view, filters, sort, job, tab"] <--> U
  U -- "generated mutations" --> W
```

| Tool                                             | What it does here                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| TanStack Query                                   | Holds jobs, profile and views. Fetches and mutation answers go through the same merge rules |
| TanStack Router                                  | Keeps the open list, job and tab in a typed, validated URL                                  |
| TanStack Store                                   | Profile answers not saved yet, and the last failure to show                                 |
| Hey API                                          | Client, Query options and Zod validators, generated from the OpenAPI document               |
| [TwoUX](https://www.npmjs.com/package/@twoux/ui) | Layout, components, tokens, dark mode and the ⌘K menu                                       |

## Decisions

**The URL is the view.** `/matches/a1?view=strong&sort=score.desc&tab=resume` opens the same list, job and tab for anyone. Filters and sorting are written only when they differ from the saved view, and values that don't exist are ignored.

**Versions decide what wins.** A fetch and the answer to a change can arrive in either order. Each job carries a version that only rises, and two functions in `merge.ts` keep the newest. Removed jobs are remembered, so a slow answer can't bring one back.

**One place knows about the live connection.** `stream.ts` puts events into the Query cache, and every component that reads the cache is live. Scores that arrive within 100 ms are merged into one update. After a break the server replays what was missed, or asks the page to load again when that is too much.

**The list holds still while it grows.** Jobs come in sorted by score, so they land above the row you're reading. The page scrolls along and that row stays where it is. A browser test checks it while 1,000 jobs arrive.

**Quick decisions without rollback code.** While a decision is being saved, the list is drawn from the pending mutation and the cache isn't touched. If the server refuses, the job is back where it was and the page says why.

**The writer is never trusted.** `unsupported()` in `tailor.ts` checks each line against the resume on the server. It doesn't care who wrote the line, so the script and Claude go through the same check.

**The assistant advises, the person decides.** Anyone can disagree with the advice, and has to say why. The assistant's own advice and score stay on record beside it, each job lists who did what, and Insights shows whether disagreeing led to interviews and what the assistant keeps getting wrong. No reason is filled in by default, because a reason nobody chose would spoil that.

**Dragging is never the only way.** Every card also moves from the keyboard and from its menu.

**Every decision can be undone.** The server records each change, so undo restores what was there before instead of guessing it in the browser.

## Under load

`pnpm load` streams jobs into the production build while it types in the search box and scrolls. Chromium on an Apple M3 Pro, server on the same machine:

| Jobs × per second | Computer   | Score to screen, p95 | Typing, p95 | Frames over 50 ms |
| ----------------- | ---------- | -------------------- | ----------- | ----------------- |
| 2,000 × 500       | Full speed | 170 ms               | 40 ms       | 0%                |
| 5,000 × 1,000     | Full speed | 162 ms               | 43 ms       | 0%                |
| 2,000 × 500       | 4× slower  | 387 ms               | 182 ms      | 27%               |
| 5,000 × 1,000     | 4× slower  | 468 ms               | 278 ms      | 29%               |

Up to 100 ms of the first number is the wait that merges scores. On a slow computer the list keeps up, but scrolling isn't smooth while jobs pour in.

## QA tools

`pnpm dev` adds a QA page at `/qa`. It can bring in 2,000 jobs, cut the live connection, refuse the next change, or slow every answer, and it shows how far behind the server the page is. The browser tests use the same switches, so anything they check can be repeated by hand. A server started without `QA_TOOLS=1` doesn't have them.

## Checks

```bash
pnpm typecheck        # strict, with noUncheckedIndexedAccess
pnpm test             # merge rules, URL state, resume checks, undo, event replay
pnpm e2e              # Chrome, Safari's engine and iPhone size, with accessibility checks
pnpm load             # the table above, in about a minute
pnpm check:ui         # TwoUX's lint rules
pnpm generate:check   # fails if the client no longer matches the server
```

The browser tests need their browsers once: `pnpm exec playwright install chromium webkit`. To run one set, add `--project=chromium`, `webkit` or `phone`.

## Limits

- Everything lives in memory. A restart resets it, and everyone on the same server shares one workspace.
- Alerts are only a preview. No email or message is sent, and searches don't run by themselves, also not in live mode.
- There are no accounts, and the server only listens on this computer.
- Jobs are live in every open tab. The profile, alerts and saved views catch up when you return to a tab.
- The browser's own find (⌘F) only sees the rows that are drawn. The search box sees them all.
- Browsers allow six connections to one HTTP/1.1 server, so a seventh open tab would wait. HTTP/2 lifts that.
- One accessibility fault is let through on purpose: TwoUX's saved views are tabs that name a panel which isn't there. It needs fixing in TwoUX.

## Licence

The code in this repository is [MIT](LICENSE). The interface uses [TwoUX](https://www.npmjs.com/package/@twoux/ui), which is installed as a package and keeps its own licence. That one is free to use in your own products, but isn't open source: you may not republish TwoUX itself as a design system or component library.
