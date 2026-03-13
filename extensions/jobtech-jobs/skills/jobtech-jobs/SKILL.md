---
name: jobtech-jobs
description: Search Swedish jobs from Arbetsformedlingen JobTech, save interesting roles, manage Telegram candidate watchlists, and tailor resume/CV drafts to saved jobs. Use when a user wants Swedish job search, application links, saved jobs, candidate-side job alerts, or resume tailoring against a specific role.
user-invocable: false
---

# JobTech Jobs

Use the built-in `jobtech_jobs` tool for structured operations and the `/jobs` command for Telegram self-serve flows.

## Preferred paths

- Use `jobtech_jobs` for conversational requests like "find backend jobs in Stockholm" or "tailor my CV to job 30465374".
- Use `/jobs ...` when the user is in Telegram and wants deterministic commands.
- Use `/jobs watch set ...` to enable recurring Telegram notifications. The plugin stores the sender's Telegram target and checks for new jobs every 6 hours.

## `/jobs` command quick reference

- `/jobs search backend developer --location stockholm --keywords typescript,go --remote`
- `/jobs save 30465374`
- `/jobs saved`
- `/jobs apply 30465374`
- `/jobs watch set backend developer --location stockholm --keywords typescript,go --remote`
- `/jobs watch status`
- `/jobs watch off`
- `/jobs resume set <paste resume text>`
- `/jobs cv 30465374`

## CV tailoring workflow

When the user uploads a resume or CV file:

1. Extract or read the resume text using normal OpenClaw file handling.
2. Call `jobtech_jobs` with `action: "tailor_cv"`, the chosen `jobId`, and the extracted `resumeText`.
3. Return the tailored summary as a draft, not as a claimed final application.

## Guardrails

- Treat `/jobs watch ...` as Telegram-first. If the current surface is not Telegram, explain that automatic watch delivery is only wired for Telegram in this version.
- Do not invent application links; use the `webpageUrl` returned from the JobTech search result.
- Keep candidate-facing responses concise and actionable.