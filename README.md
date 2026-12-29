# Job match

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
  W[Workspace on the server] -- "lists and changes" --> M["merge.ts"] --> Q[(TanStack Query cache)] --> U[Components]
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

**Quick decisions without rollback code.** While a decision is being saved, the list is drawn from the pending mutation and the cache isn't touched. If the server refuses, the job is back where it was and the page says why.

**The writer is never trusted.** `unsupported()` in `tailor.ts` checks each line against the resume on the server. It doesn't care who wrote the line, so a real model could replace the script without changing the check.

**Every decision can be undone.** The server records each change, so undo restores what was there before instead of guessing it in the browser.

## Checks

```bash
pnpm typecheck        # strict, with noUncheckedIndexedAccess
pnpm test             # merge rules, URL state, resume checks, undo
pnpm e2e              # real browser against the production build
pnpm check:ui         # TwoUX's lint rules
pnpm generate:check   # fails if the client no longer matches the server
```

The browser tests need Chromium once: `pnpm exec playwright install chromium`.

## Limits

- Everything lives in memory. A restart resets it, and everyone on the same server shares one workspace.
- There are no accounts, and the server only listens on this computer.
- While a search or a draft is running, the page asks the server for news every 400 ms. Server-sent events will replace this.
- The list isn't virtualised, and nothing has been load tested yet.
