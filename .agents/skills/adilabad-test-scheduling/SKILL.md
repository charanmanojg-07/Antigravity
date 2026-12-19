---
name: adilabad-test-scheduling
description: Use when checking, scheduling, verifying Listing IDs, generating VLC CSVs, or maintaining the Test Log for Vedantu Adilabad tests (`TEST Planner Adilabad (2026)` and `tools.vedantu.com/tools/classroom-bulk-test-scheduling`).
---

# Adilabad Test Scheduling SOP

Follow the full runbook in `Test  Scheduling/ADILABAD_TEST_SCHEDULING_MEMORY.md` and Apps Script spec in `Test  Scheduling/VLC_CSV_Generator_v4.5_reference.gs` whenever checking or scheduling Adilabad exams.

## Core Resources

- **Master Google Sheet:** `TEST Planner Adilabad (2026)` (`1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`)
  - `Test DUMP 2026` (`gid=1891700820`)
  - `Test Log` (`gid=1194786180`)
- **Vedantu Bulk Upload Portal:** `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`
- **Dedicated Google Chat Webhooks** (via `Test  Scheduling/notify_chat.ps1`, loaded from local gitignored `.env`):
  - **Completion Reports:** `Adilabad Test Reminders` (`spaces/AAQAAUsM138`, `$env:ADILABAD_CHAT_WEBHOOK`) — ONLY after browser scheduling completes on that day.
  - **`Continue with Google` Auth Alerts:** `spaces/AAQANaJox5E` (`$env:ADILABAD_AUTH_WEBHOOK`) — via `-AuthAlert` / `-TimeoutAlert` short Card v2 alerts.

## Critical Rules

1. **`Continue with Google` Hold, 2×5-Min Alert & 2-Min Polling Loop (Max 10 Min):**
   - If redirected to `www.vedantu.com` sign-in: click `Sign in`, check `I agree...`, pause at `Continue with Google`.
   - Do **not** abort immediately. Send `notify_chat.ps1 -AuthAlert` (`🚨 URGENT AUTHORIZATION REQUIRED`, 2 short steps) at **`0 min`** and again at **`5 min`** if still signed out.
   - Every **`2 min`** (up to `10 min` = 5 checks), re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`.
   - After `10 min` with no sign-in: leave browser at the scheduling URL, pause cleanly, and run `notify_chat.ps1 -TimeoutAlert`.
2. **Post-Repaste HTTP 404 Fix & Do-Not-Stop Rule (`VTools bug Fix.mp4`):**
   - Whenever `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` shows `HTTP ERROR 404`, blank body, or "unable to use" after re-pasting, do **not** stop — run the **Tab-Switch Glitch Fix** first (open new tab `+`, switch straight back to the `tools.vedantu.com` tab), then new-tab paste + wait → `/tools/welcome` → `Bulk Test Scheduling` → single reload → re-auth check, and continue straight into the next steps.
3. **Live `Listing ID` Lookup & `Test Cancelled?` Check:**
   - Never guess `Listing ID`s from memory. On **Test Scheduling Bulk → Download the test details**, search by `Classroom ID`, `Date range` (`±1 day`), and `Test Linked` (`Yes` and `No`), and inspect **all columns — especially `Test Cancelled?`**.
   - Only mark `Scheduled? = Yes` when **`Test Linked = Yes` AND `Test Cancelled? = No`**.
   - If **`Test Cancelled? = Yes`**, ignore that cancelled `Listing ID`, leave **Column A (`Listing ID`) BLANK**, and schedule as a **new active listing** (keeping the valid 24-hex `Test Id` in Column K; note the cancelled old `Listing ID` in `Test Log`).
4. **Mirror Generated CSV in Test Planner (Apps Script v4.5 Logic):**
   - If the Apps Script sidebar is blocked (`script.googleusercontent.com` cross-site iframe) or generating directly from `Test DUMP 2026`, follow `VLC_CSV_Generator_v4.5_reference.gs` (`UT/QT/HY/PF` Grace `30` / Result `+5d` at `20:00:00`; standard Grace `180` / Result `+3d` at `20:00:00`; evening `>=17:00` OR Sunday `Start+7h`; NEET `Botany,Zoology` comma-joined on 1 line; `Jumbling Allowed? = N`).
   - Clone `VLC_Classroom_19-12-2026_to_19-12-2026_17-12-2026` (`duplicateSheet` + `updateCells` with `fields: "userEnteredValue"`) into `VLC_Classroom_<start>_to_<end>_<generated>` so colors (`#00B050` / `#E2EFDA` / alternating `#F0FFF4` & `#FFFFFF`), borders (`#A8D5B5`), **2 frozen rows**, right-aligned numeric grace, string timestamps, wrapped Col J syllabus, and **`Classroom Name` cell notes on `B3:B*`** match 100%.
   - Always record tab name, `Listing ID`s, `Test ID`s, and status back in `Test Log` (and `Test DUMP 2026` once verified linked).
5. **Adilabad Timing & Validation Rules (before uploading):**
   - **Rule A (Collision):** Same `Classroom Ids*` at `09:00:00` → shift 2nd test to `14:00:00`.
   - **Rule B (Evening `18:00:00`):** Shift `Test Start Date Time` to `19:00:00` and `Result Date Time` `+1 hour` forward.
   - **Rule C (Missing `Test Id`):** Delete any row lacking a valid 24-hex `Test Id`, log `Scheduled? = No` in `Test Log`, inform the user, and proceed with the remaining rows.
   - **Rule D (`Eklavya NEET` Afternoon → Morning):** Any `Eklavya` test for `NEET` listed in the afternoon (`12:00`–`16:59`, e.g., `02:00 PM`) shifts to **`09:00:00`**.
6. **30-Day `Test Log`, Cadence & Single Thread:**
   - Prune any `Test Log` row older than 30 days on every run.
   - Morning (`10:00 AM IST`) or Evening with no exam in the next 2 days: Check-only (no CSV export, no upload, no completion webhook).
   - Scheduled automation runs with `--reuse-conversation` so all `10:00 AM` / `6:00 PM` runs stay in one persistent thread.
