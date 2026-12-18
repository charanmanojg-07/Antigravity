# Workspace Rules (`AGENTS.md`)

This repository is shared across both **personal** and **work** systems via GitHub (`https://github.com/charanmanojg-07/Antigravity`) so Antigravity maintains consistent project context on every machine.

## Sync & Workflow Guidelines

- Keep project-specific scripts, templates, and documentation inside the repository (for example under `Test  Scheduling/`).
- Place reusable Antigravity project skills under `.agents/skills/<skill-name>/SKILL.md` so any laptop opening this repo picks them up automatically.
- Never commit passwords, API keys, OAuth tokens, `.env` files, or student/private PII exports to Git.
- When finishing a workflow change on either laptop, remind the user or commit and push changes to `origin/main` so the other laptop stays up to date.

## Vedantu Bulk Test Scheduling

- Target directory: `Test  Scheduling/`
- Project skill: `.agents/skills/adilabad-test-scheduling/SKILL.md`
- Status: Synced from work computer (`ADILABAD_TEST_SCHEDULING_MEMORY.md`, `Adilabad_Test_Scheduler.ps1`, `notify_chat.ps1`, `sidecar.template.json`, V-Tools 404 fix, and browser-only webhook rules). Keep live webhook keys/tokens in local `.env` only (never commit secrets).
