# Vedantu Bulk Test Scheduling (Adilabad)

Automation scripts, runbook/memory, Apps Script v4.5 logic reference, hard Listing ID gate, and templates for **Adilabad Vedantu Bulk Test Scheduling**.

## Files in This Folder

- `ADILABAD_TEST_SCHEDULING_MEMORY.md` — Complete SOP: Master Google Sheet (`TEST Planner Adilabad (2026)`), V-Tools login & 2-min polling hold (`2 × 5 min` short urgent auth alerts), post-repaste `404` fix-and-continue ladder, **Listing Decision Table** (5 outcomes + reschedule safety), CSV Rules A–D, Apps Script v4.5 spec (`BA(52)`/`BB(53)`), **full 30-day rolling storage cleanup**, automatic completion webhook, and Morning/Evening cadence.
- `Verify_Listing_IDs.ps1` — Final Listing ID gate (`-Fix` repairs one-sided blank gaps & re-exports CSV; exit `0` / `RESULT: PASS` required before stopping or sending the completion card).
- `VLC_CSV_Generator_v4.5_reference.gs` — Reference summary of Google Apps Script v4.5 generator logic (`Test DUMP 2026` column map, `UT/QT/HY/PF` Grace `30`/Result `+5d`, standard Grace `180`/Result `+3d`, evening `>=17:00`/Sunday `Start+7h`, NEET `Botany,Zoology` comma-join, `Jumbling Allowed? = N`, exact colors/borders/frozen rows/notes).
- `Adilabad_Test_Scheduler.ps1` — PowerShell automation script (`Morning` check-only; `Evening` 2-day gate + `-BrowserScheduled` webhook guard).
- `notify_chat.ps1` — Sends compact **Google Chat Card v2** alerts with action buttons (runs `Verify_Listing_IDs.ps1 -Fix` as a hard gate before sending completion cards):
  - Default (`$env:ADILABAD_CHAT_WEBHOOK` → `spaces/AAQAAUsM138`): post-scheduling completion summary only (sent automatically after verified write-back, no approval needed).
  - `-AuthAlert` / `-TimeoutAlert` (`$env:ADILABAD_AUTH_WEBHOOK` → `spaces/AAQANaJox5E`): short urgent `Continue with Google` sign-in and 10-min timeout alerts.
- `sidecar.template.json` — Sanitized Antigravity cron automation template (`10:00 AM` & `6:00 PM Asia/Kolkata`, `--reuse-conversation`, full 30-day cleanup + Listing Decision Table + final Listing ID gate).
- `.env.example` — Environment template for `ADILABAD_CHAT_WEBHOOK` and `ADILABAD_AUTH_WEBHOOK`.
- `GEMINI.md` — Quick-load memory rules for sessions opened in this folder.

## Setup on a New Machine

1. Install `gsheets` plugin CLI via Antigravity (`gsheets` plugin) and sign in with `gadarla.charanmanoj@vedantu.com`.
2. Copy `.env.example` to `.env` (gitignored) and set both `ADILABAD_CHAT_WEBHOOK` and `ADILABAD_AUTH_WEBHOOK`.
3. Configure your local Antigravity scheduled automation using `sidecar.template.json` (keeping `--reuse-conversation` and the `Verify_Listing_IDs.ps1` access grant).
4. Review `.agents/skills/adilabad-test-scheduling/SKILL.md` — Antigravity discovers it automatically when you open this repository.
