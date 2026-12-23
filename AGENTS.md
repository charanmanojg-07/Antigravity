# Workspace Rules (`AGENTS.md`)

This repository is shared across both **personal** and **work** systems via GitHub (`https://github.com/charanmanojg-07/Antigravity`) so Antigravity maintains consistent project context on every machine.

## Sync & Workflow Guidelines

- Keep project-specific scripts, templates, and documentation inside the repository (for example under `Test  Scheduling/`).
- Place reusable Antigravity project skills under `.agents/skills/<skill-name>/SKILL.md` so any laptop opening this repo picks them up automatically.
- Never commit passwords, API keys, OAuth tokens, `.env` files, or student/private PII exports to Git.
- This repository is **public**. `Ticket Assistant/` and `Admission Process/` are cleaned copies: never add ticket contents, admission forms, call scripts, or student, parent or staff names. See `AUTOMATIONS.md` for the overview.
- When finishing a workflow change on either laptop, remind the user or commit and push changes to `origin/main` so the other laptop stays up to date.
- **Repository Boundary:** Keep only Antigravity workspace workflows, skills, and the four Adilabad automations (test scheduling, study hour attendance, tickets, admission process) inside `charanmanojg-07/Antigravity`. For any new or unrelated project, create a separate dedicated GitHub repository under `charanmanojg-07` instead of adding it under `Test  Scheduling/`.

## Vedantu Bulk Test Scheduling

- Target directory: `Test  Scheduling/`
- **Only the Chrome extension Test Scheduling Planner schedules tests** (owner, 23-Dec-2026): `Test  Scheduling/testing/README.md`.
- The old Antigravity, Claude and Windows schedulers, their scripts and the skill were removed at the owner's request. Do not set them up again unless the owner asks. The Apps Scripts stay. Never commit webhook keys or tokens.
