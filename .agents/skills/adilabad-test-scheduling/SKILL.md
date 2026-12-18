---
name: adilabad-test-scheduling
description: Use when checking, scheduling, verifying Listing IDs, generating CSVs, or maintaining the Test Log for Vedantu Adilabad tests (`TEST Planner Adilabad (2026)` and `tools.vedantu.com/tools/classroom-bulk-test-scheduling`).
---

# Adilabad Test Scheduling SOP

Follow the full runbook in `Test  Scheduling/ADILABAD_TEST_SCHEDULING_MEMORY.md` whenever checking or scheduling Adilabad exams.

## Core Resources

- **Master Google Sheet:** `TEST Planner Adilabad (2026)` (`1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`)
  - `Test DUMP 2026` (`gid=1891700820`)
  - `Test Log` (`gid=1194786180`)
- **Vedantu Bulk Upload Portal:** `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`
- **Google Chat Space:** `Adilabad Test Reminders` (`spaces/AAQAAUsM138`), sent via `Test  Scheduling/notify_chat.ps1` using `$env:ADILABAD_CHAT_WEBHOOK` (or local `.env`).

## Critical Rules

1. **V-Tools Browser 404 Glitch Fix (`VTools bug Fix.mp4`):**
   - If navigating to `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` in the inbuilt browser or Chrome shows **`This page isn't working — HTTP ERROR 404`**, open a **new tab** (`+`, e.g., `https://www.google.com`) or switch to another tab, then immediately **switch back** to the `tools.vedantu.com` tab. The page renders normally.
   - If signed out, click `Sign in` -> check `I agree...` -> pause on `Continue with Google` if Google auth requires user action.
2. **Always Search Listing IDs Live in Browser:**
   - Never guess `Listing ID`s from memory. On **Test Scheduling Bulk → Download the test details**, search by `Classroom ID`, `Date range` (`±1 day` around the exam date), and `Test Linked` (`Yes` and `No`), then copy matching `Listing ID`s into Column A of the `VLC_Classroom_*` tab and `Test Log`.
3. **Mandatory CSV Timing & Validation Rules (before uploading):**
   - **Rule A (Collision):** Same `Classroom Ids*` with two tests at `09:00:00` -> shift the second test to `14:00:00`.
   - **Rule B (Evening 18:00):** Any `18:00:00` start -> shift `Test Start Date Time` to `19:00:00` and `Result Date Time` `+1 hour` forward.
   - **Rule C (Missing Test Id):** If a row lacks a valid 24-hex `Test Id` in `Test Link`, delete that row from the `VLC_Classroom_*` tab, log `Scheduled? = No` in `Test Log`, inform the user, and proceed with the remaining rows.
4. **30-Day Rolling `Test Log`:**
   - Prune any `Test Log` row older than 30 days on every run.
   - Only mark `Scheduled? = Yes` after verifying `Test Linked = Yes` in **Test Scheduling Bulk**.
5. **Morning vs Evening & Webhook Rule:**
   - **Morning (10:00 AM IST)** or **Evening when no exam falls within the next 2 days**: Check-only (no CSV export, no upload, no webhook).
   - **Webhook Notification:** Send the Google Chat webhook **ONLY** after scheduling/uploading is actually completed via the browser (`classroom-bulk-test-scheduling`) on that day. Never send a webhook on analysis-only runs.
