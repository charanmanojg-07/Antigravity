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

1. **`Continue with Google` Hold, `✅ Done` Trigger, 2×5-Min Alert & 2-Min Polling Loop (Max 10 Min):**
   - If redirected to `www.vedantu.com` sign-in: click `Sign in`, check `I agree...`, pause at `Continue with Google`.
   - Do **not** abort immediately. Send `notify_chat.ps1 -AuthAlert` (which mirrors to Telegram topic `GoogleAuth` `thread_id=6` WITH a **`✅ Done`** inline button `callback_data="auth_done"`) at **`0 min`** and again at **`5 min`** if still signed out.
   - Whenever the user clicks **`✅ Done`** (Telegram or replies `done` in Antigravity), **immediately** re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` (applying the 404 Fix Ladder without stopping): if signed in, cancel timers and resume immediately; if **not** signed in yet, send `notify_telegram.ps1 -Kind AuthRetry` + Antigravity message asking them to check again and tap **`✅ Done`**, and keep waiting out the remaining 10-minute hold window.
   - Every **`2 min`** (up to `10 min` = 5 checks), re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`.
   - After `10 min` with no sign-in: leave browser at the scheduling URL, pause cleanly, and run `notify_chat.ps1 -TimeoutAlert`.
2. **Post-Repaste HTTP 404 Fix & Do-Not-Stop Rule (`VTools bug Fix.mp4`):**
   - Whenever `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` shows `HTTP ERROR 404`, blank body, or "unable to use" after re-pasting, do **not** stop — run the **Tab-Switch Glitch Fix** first (open new tab `+`, switch straight back to the `tools.vedantu.com` tab), then new-tab paste + wait → `/tools/welcome` → `Bulk Test Scheduling` → single reload → re-auth check, and continue straight into the next steps.
3. **Live `Listing ID` Lookup & Listing Decision Table (MEMORY Section 2):**
   - Never guess `Listing ID`s from memory. First build the **expected row** per test from `Test DUMP 2026` (v4.5 + Rules A–D: Test Id, start date/time, grace, result date/time). On **Test Scheduling Bulk → Download the test details**, search by `Classroom ID`, `Date range` (`±1 day`), and `Test Linked` (`Yes` and `No`), and inspect **all columns — `Test Cancelled?`, `Test Linked`, Test ID, start, grace, result**.
   - **Grace can be the owner's choice (23-Dec-2026):** in the Test Scheduling Planner the owner chooses 30 or 180 for all tests of a run. So a live, linked listing whose grace is **30 or 180** is right in that point: never reschedule it only because of the grace, and record the value V-Tools has. Any other number is still wrong. New listings made by another runner keep the rule by test name. **Start time can be the owner's choice too (23-Dec-2026):** a `Test Log` remark of the test with the words `Time chosen by the owner: HH:MM (sheet HH:MM)` wins over the start time of `Test DUMP 2026` and Rules A–D, as long as the sheet's own time is still the one in the brackets. Expect that time (and the result time that follows from it), never correct such a listing back to the sheet's time, and keep these words when you change the remark.
   - Pair listings to tests by Test ID, then Test Title; never touch a listing that matches none of our tests; with several listings for one test use the active one.
   - **No listing** → schedule fresh, Column A blank.
   - **`Test Cancelled? = Yes`** → ignore that `Listing ID`, Column A **blank**, schedule as a new listing (note the old ID in `Test Log`).
   - **`Cancelled = No` + `Linked = Yes` + date/start/result/grace/Test ID all match** → already scheduled: no upload, `Scheduled? = Yes`, record the Listing ID.
   - **`Cancelled = No` + `Linked = Yes` but anything mismatches** → **reschedule on the SAME Listing ID** (Column A filled, corrected values); the review screen must show an update to that listing, not a new test — otherwise don't confirm.
   - **`Cancelled = No` + `Linked = No`** (pre-created) → Column A = that Listing ID, upload with expected values.
   - Only mark `Scheduled? = Yes` when **`Test Linked = Yes` AND `Test Cancelled? = No` AND date/time/result/grace/Test ID match**.
4. **Mirror Generated CSV in Test Planner (Apps Script v4.5 Logic):**
   - If the Apps Script sidebar is blocked (`script.googleusercontent.com` cross-site iframe) or generating directly from `Test DUMP 2026`, follow `VLC_CSV_Generator_v4.5_reference.gs` (`UT/QT/HY/PF` Grace `30` / Result `+5d` at `20:00:00`; standard Grace `180` / Result `+3d` at `20:00:00`; evening `>=17:00` OR Sunday `Start+7h`; NEET `Botany,Zoology` comma-joined on 1 line; `Jumbling Allowed? = N`).
   - Clone `VLC_Classroom_19-12-2026_to_19-12-2026_17-12-2026` (`duplicateSheet` + `updateCells` with `fields: "userEnteredValue"`) into `VLC_Classroom_<start>_to_<end>_<generated>` so colors (`#00B050` / `#E2EFDA` / alternating `#F0FFF4` & `#FFFFFF`), borders (`#A8D5B5`), **2 frozen rows**, right-aligned numeric grace, string timestamps, wrapped Col J syllabus, and **`Classroom Name` cell notes on `B3:B*`** match 100%.
   - Always record tab name, `Listing ID`s, `Test ID`s, and status back in `Test Log` (and `Test DUMP 2026` once verified linked).
5. **Adilabad Timing & Validation Rules (before uploading):**
   - **Rule A (Collision):** Same `Classroom Ids*` at `09:00:00` → shift 2nd test to `14:00:00`.
   - **Rule B (Evening `18:00:00`):** Shift `Test Start Date Time` to `19:00:00` and `Result Date Time` `+1 hour` forward.
   - **Rule C (Missing `Test Id`):** Delete any row lacking a valid 24-hex `Test Id`, log `Scheduled? = No` in `Test Log`, inform the user, and proceed with the remaining rows.
   - **Rule D (`Eklavya NEET` Afternoon → Morning):** Any `Eklavya` test for `NEET` listed in the afternoon (`12:00`–`16:59`, e.g., `02:00 PM`) shifts to **`09:00:00`**.
6. **Post-Upload Verify, Write-Back & Automatic Webhook (no approval):**
   - Re-check V-Tools (`Linked = Yes`, `Cancelled = No`, date/time/result/grace/Test ID = expected).
   - Write the final `Listing ID` into **Column A of the generated `VLC_Classroom_*` tab** and into `Test Log` (`Scheduled? = Yes`, remark new / rescheduled / already OK); append to `logs/scheduler.log`.
   - Re-export the local `<tab>.csv` from the tab so it carries the Listing IDs too.
   - **Final Listing ID gate (every run, before the card AND before stopping):** `powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Vedantu work flow\Test  Scheduling\Verify_Listing_IDs.ps1" -Fix` must end with `RESULT: PASS` — it checks the Test Log (`Scheduled? = Yes` rows have a 24-hex Listing ID) and every `VLC_Classroom_*` tab + local CSV (column A filled, equal to the Test Log). Resolve any `FAIL` via a V-Tools look-up and re-run. `notify_chat.ps1` runs the same gate and refuses to send on FAIL.
   - Then **send the completion card immediately — never ask the user for approval** (scheduled and manual runs alike). Card lines: `Scheduling is done` / `Rescheduled (time corrected)` / `Not scheduled (Remark: …)`. No card if nothing new was scheduled that day.
7. **Telegram (alongside Google Chat; MEMORY Section 5b):**
   - Config with the bot token is local only: `C:\Users\Charanmanoj_VMDRE341\.gemini\config\telegram\telegram.json` — never commit it.
   - `notify_chat.ps1` mirrors completion cards and auth/timeout alerts to the Telegram topics automatically.
   - Every 10:00 and 18:00 run: `Upcoming_Tests_Digest.ps1 -Send` (next 7 days from `Test DUMP 2026`, nothing sent for an empty week) and `Telegram_Cleanup.ps1` (30-day retention).
8. **30-Day `Test Log`, Cadence & Single Thread:**
   - Prune any `Test Log` row older than 30 days on every run.
   - Morning (`10:00 AM IST`) or Evening with no exam in the next 2 days: Check-only (no CSV export, no upload, no completion webhook).
   - Scheduled automation runs with `--reuse-conversation` so all `10:00 AM` / `6:00 PM` runs stay in one persistent thread.

## Who uploads (owner's switch)

- Read `'Automation Control'!B3` of the planner before starting and again right before `Upload`. Upload only if it names this runner; otherwise write your status row and stop. Never change B3.
- The owner can also choose in Telegram (buttons on the authorization message, or `/uploader`). See the SOP, "Owner's switch".
