# Antigravity Workspace Sync

Shared GitHub repository (`charanmanojg-07/Antigravity`) for keeping **Antigravity** workflows, rules, skills, and project automation in sync between personal and work laptops.

## Repository Layout

- `AUTOMATIONS.md` — **Start here:** what each automation does, when it runs and its current state.
- `AGENTS.md` — Shared instructions automatically loaded by Antigravity on any machine that opens this repo.
- `.agents/skills/<skill-name>/SKILL.md` — Project-scoped Antigravity skills shared across machines.
- `Test  Scheduling/` — Test Scheduling Planner (Chrome extension and Apps Scripts) and the scheduling rules.
- `Study Hour Attendance/` — Adilabad Study Hour attendance Telegram bot (Apps Script code, SOP, setup guide, offline tests). Merged in from the old `student-attendance-automation` repo with full history.
- `Ticket Assistant/` — Ticket Hub guide and phone widget code (cleaned copy, no ticket data).
- `Admission Process/` — Verification call SOP, checklist and Apps Script code (cleaned copy, no forms or student details).

## Syncing from Another Laptop

1. Install Git and GitHub CLI (`gh`), then sign in (`gh auth login`).
2. Clone this repository:
   ```powershell
   git clone https://github.com/charanmanojg-07/Antigravity.git
   ```
3. Before starting work on either laptop, pull the latest changes:
   ```powershell
   git pull origin main
   ```
4. After updating scripts, skills, or docs, commit and push (never commit `.env` or credentials):
   ```powershell
   git add .
   git commit -m "Describe your update"
   git push origin main
   ```

> The Antigravity test scheduler was removed on 23-Dec-2026.
>
> **Note on Scheduled Tasks:** Antigravity local cron automations (`sidecars`) are stored per machine and do not sync via Git. Keep the automation scripts and `SKILL.md` inside this repo, and configure any recurring schedule on the machine where it should run (or use Antigravity Remote Agents).
