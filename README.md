# jmatch

A job list that scores every posting against your resume, says why, and tailors the resume for the ones worth applying to. You apply yourself, and each application is tracked.

The question behind it: **how do you let software write about you without it making things up?** Every tailored line has to name the resume line it came from. Lines with a new number, name or tool are left out of the download until you confirm they're true.

> No AI model runs, and nothing is searched or sent. Scores and drafts are written in advance in `apps/server/src/sample.ts` and `tailor.ts`, so the demo is free and behaves the same every time. Marta Reis, the companies and the jobs are made up.

## Run it

Needs Node 22.18 or later and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5181
```

Choose **Explore with sample data** to skip the set-up.

`pnpm build && pnpm start` runs the production build from one server on http://127.0.0.1:8788.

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

**The writer is never trusted.** `unsupported()` in `tailor.ts` checks each line against the resume on the server. It doesn't care who wrote the line, so a real model could replace the script without changing the check.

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
pnpm e2e              # real browser against the production build, with accessibility checks
pnpm load             # the table above, in about a minute
pnpm check:ui         # TwoUX's lint rules
pnpm generate:check   # fails if the client no longer matches the server
```

The browser tests need Chromium once: `pnpm exec playwright install chromium`.

## Limits

- Everything lives in memory. A restart resets it, and everyone on the same server shares one workspace.
- There are no accounts, and the server only listens on this computer.
- Jobs are live in every open tab. The profile, alerts and saved views catch up when you return to a tab.
- The browser's own find (⌘F) only sees the rows that are drawn. The search box sees them all.
- Browsers allow six connections to one HTTP/1.1 server, so a seventh open tab would wait. HTTP/2 lifts that.
- One accessibility fault is let through on purpose: TwoUX's saved views are tabs that name a panel which isn't there. It needs fixing in TwoUX.
