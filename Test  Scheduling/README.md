# Vedantu Bulk Test Scheduling (Adilabad)

Automation scripts, runbook/memory, and templates for **Adilabad Vedantu Bulk Test Scheduling**.

## Files in This Folder

- `ADILABAD_TEST_SCHEDULING_MEMORY.md` — Complete SOP: Master Google Sheet (`TEST Planner Adilabad (2026)`), V-Tools login & `404` tab-switch fix, browser `Listing ID` lookup, CSV rules (Rules A/B/C), 30-day `Test Log` retention, and Morning/Evening cadence.
- `Adilabad_Test_Scheduler.ps1` — PowerShell automation script (`Morning` check-only; `Evening` 2-day gate + `-BrowserScheduled` webhook guard).
- `notify_chat.ps1` — Sends concise scheduling completion alerts to Google Chat (`Adilabad Test Reminders`).
- `sidecar.template.json` — Sanitized Antigravity cron automation template (`10:00 AM` & `6:00 PM Asia/Kolkata`).
- `.env.example` — Environment template for `ADILABAD_CHAT_WEBHOOK`.
- `GEMINI.md` — Quick-load memory rules for sessions opened in this folder.

## Setup on a New Machine

1. Install `gsheets` plugin CLI via Antigravity (`gsheets` plugin) and sign in with `gadarla.charanmanoj@vedantu.com`.
2. Copy `.env.example` to `.env` (gitignored) and set `ADILABAD_CHAT_WEBHOOK` to your Google Chat space webhook URL.
3. Configure your local Antigravity scheduled automation using `sidecar.template.json` (replacing `<CONFIG_DIR>` and `<WORK_DIR>` with local paths).
4. Review `.agents/skills/adilabad-test-scheduling/SKILL.md` — Antigravity discovers it automatically when you open this repository.

## Key Operational Rules

- **V-Tools 404 Glitch Fix (`VTools bug Fix.mp4`):** When `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` shows `This page isn't working — HTTP ERROR 404`, open a new tab (`+`, e.g., `https://www.google.com`) or switch to another tab and immediately switch back to the V-Tools tab.
- **Listing IDs:** Always verify `Listing ID`s live in the browser (**Download the test details**, `Test Linked = Yes/No`), never from memory.
- **Webhook Gating:** Send Google Chat notifications **only** after scheduling/uploading is actually completed via the browser on that day (`-BrowserScheduled`); skip webhook on check/analysis-only runs.
