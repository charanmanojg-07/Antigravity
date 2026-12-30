# Adilabad Test Scheduling — Complete Memory & SOP

> **READ FIRST (owner, 23-Dec-2026): only the Chrome extension Test Scheduling Planner schedules tests (section 5f).** The old runners were removed at the owner's request: both Claude cloud tasks (switched off), the Antigravity sidecar, the two Windows tasks, the Claude desktop task, all `.ps1` scripts and the Antigravity test scheduling skill. No agent schedules, uploads or builds tabs on its own, and none of them is set up again unless the owner asks. The Apps Scripts of the Google Sheets stay. Where the sections below still name `notify_chat.ps1`, `notify_telegram.ps1`, `Verify_Listing_IDs.ps1`, `Wait_For_Auth_Done.ps1` or a sidecar, that is history; the V-Tools and CSV rules in them are still right.

## 1. Core Resources & Paths
- **Master Google Sheet:** `TEST Planner Adilabad (2026)`
  - Spreadsheet ID: `1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`
  - Main URL: `https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit`
  - Reference `VLC_Classroom` Template Tab (`gid=2032914824`): `https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit?pli=1&gid=2032914824#gid=2032914824`
  - Master Schedule Tab: `Test DUMP 2026` (`gid=1891700820`)
  - Rolling Log Tab: `Test Log` (`gid=1194786180`)
- **Test Scheduling Bulk (Vedantu Bulk Upload Portal):** `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`
  - **End-to-End Sign-In & Debugging Recovery Flow (from videos `2026-12-18 02-35-16.mp4` and `VTools bug Fix.mp4`):**
    1. **Open the Scheduling Link:** Navigate to **`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`** (after confirming the upcoming test and generating/preparing the CSV).
    2. **Sign-In Steps (if not signed in or redirected to `https://www.vedantu.com/`):**
       - Click **`Sign in`** (top-right on `https://www.vedantu.com/`).
       - Check the **`I agree to Vedantu's Terms & Conditions and Privacy Policy...`** checkbox if visible and unchecked (skip if not shown).
       - Click **`Continue with Google`** (`gadarla.charanmanoj@vedantu.com`), which redirects to `https://tools.vedantu.com/tools/welcome`. *(Note: `accounts.google.com` is a protected authentication host in Antigravity's browser sandbox, so if the Vedantu session expires, the agent completes up through checking **`I agree`** and stops at **`Continue with Google`**.)*
         - **CRITICAL — `Continue with Google` Notify, `✅ Done` Trigger, Hold & 2-Minute Polling Rule (Max 10 Min):**
           - Do **NOT** abort or exit immediately when reaching **`Continue with Google`**. Keep the browser tab and workflow **on hold** in active waiting mode.
           - **Notify the user immediately** via **both**:
             1. **Google Chat Auth-Alert Webhook (`spaces/AAQANaJox5E`, `notify_chat.ps1 -AuthAlert` — also mirrors to Telegram topic `GoogleAuth`, `thread_id=6`, WITH a `✅ Done` button `callback_data="auth_done"`):** Sends a **short Card v2 alert**:
                - Header: `🚨 URGENT AUTHORIZATION REQUIRED`
                - Body: `Login required for website` / `1️⃣ Click *Continue with Google*` / `2️⃣ Tap *Done* once signed in`
                - Buttons: `🔑 Open V-Tools` (and **`✅ Done`** inline button on Telegram!)
                *(Dedicated **`Continue with Google` webhook** — never `spaces/AAQAAUsM138`.)*
             2. **Antigravity message/notification:** Clearly ask the user to click **`Continue with Google`** in the browser pane and reply **`done`** when finished (or tap **`✅ Done`** in Telegram).
           - **`✅ Done` Instant Verification, Background Watcher & Retry Rule (Antigravity OR Telegram):**
             - **Instant Telegram-to-Conversation Bridge (`Wait_For_Auth_Done.ps1`):** Right after `notify_chat.ps1 -AuthAlert` fires at `0 min`, immediately launch **`powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Vedantu work flow\Test  Scheduling\Wait_For_Auth_Done.ps1" -MaxSeconds 600 -CheckEverySeconds 120 -PollSeconds 4 -ElapsedBefore 0 -SendSecondAlert`** as a background command (`WaitMsBeforeAsync: 500`, `NotificationTimeoutSeconds: 660`) AND embed the live inline countdown card (`auth_wait_card_template.html` copied to artifact dir as `<agent-embed>`, **non-blocking** so Telegram **`✅ Done`** can wake the conversation immediately!). Never use a blocking `ask_question` modal by default during the wait, because it pauses Telegram wake-ups.
             - **How `auth_done` Works (read-only `AUTH_POLL_KEY`):** `Adilabad Attendance Bot` (`Study Hour Attendance/Telegram_Attendance_Bot.gs`) handles `callback_data="auth_done"` in `handleCallback_()` (stores `AUTH_DONE_AT` ms timestamp and replies `✅ Done received — checking V-Tools sign-in now...` in topic `GoogleAuth`). Its `doGet(e)` serves `/exec?action=auth_done&key=<AUTH_POLL_KEY>` (accepting either `AUTH_POLL_KEY` or `WEBHOOK_SECRET`, keeping `doPost` strictly locked behind `WEBHOOK_SECRET`) returning `{ ok, auth_done_at, auth_done_iso }`. `auth_done_url` + `auth_poll_key` live **only** in local `C:\Users\Charanmanoj_VMDRE341\.gemini\config\telegram\telegram.json` (never in git or chat).
             - **Immediate Wake-Up & Check:** `Wait_For_Auth_Done.ps1` polls every **4 seconds**. The instant `auth_done_at > baseline`, it exits `0` with `EVENT=AUTH_DONE_TELEGRAM` — waking this exact Antigravity conversation within **~4 seconds**! As soon as **`done`** arrives from **either** Telegram (`EVENT=AUTH_DONE_TELEGRAM`) **or** Antigravity (user replies `done` — kill the background watcher first):
               1. **Post in conversation** (`"✅ Received Done — checking V-Tools sign-in now..."`) and **immediately re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`** (running the **404 Fix Ladder** without stopping if any `HTTP ERROR 404` / blank appears!).
               2. **If sign-in WORKED** (`1. Bulk Upload` / `Download the test details` renders): confirm `"Sign-in verified!"` and immediately continue the scheduling workflow.
               3. **If sign-in DID NOT WORK** (still redirects to `www.vedantu.com` sign-in): immediately notify via **both** Antigravity AND **`notify_telegram.ps1 -Kind AuthRetry`** (`"⚠️ Sign-in not verified yet — please check again, click Continue with Google, then tap Done."` with `🔑 Open V-Tools` + `✅ Done` buttons), and restart `Wait_For_Auth_Done.ps1` with the **new baseline** and **remaining time** (`-ElapsedBefore <elapsed>`).
         - **2× Auth Alert Cadence (5-Min Interval within 10-Min Hold):**
           - Send `notify_chat.ps1 -AuthAlert` **immediately (at `0 min`)**, and **a 2nd time at `5 min`** (`-SendSecondAlert` handles this automatically inside `Wait_For_Auth_Done.ps1`!) if still not signed in. At `10 min`, `EVENT=AUTH_TIMEOUT` fires and sends `notify_chat.ps1 -TimeoutAlert`.
         - **Active 2-Minute Re-Check Loop (up to 10 Minutes Total = 5 checks at 2, 4, 6, 8, 10 min):**
           - Every **2 minutes**, `Wait_For_Auth_Done.ps1` exits with `EVENT=POLL_2MIN` (`elapsed`, `remaining`, `baseline`, `second_alert_sent`) — never shell `sleep`.
           - Re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` in the inbuilt browser — **if ANY `HTTP ERROR 404`, blank body, or "unable to use" error appears, do NOT stop!** Immediately run the **V-Tools Debugging & Error-Recovery Ladder** below (primary: open a new browser tab `+`, switch back to `tools.vedantu.com`) and keep going straight into the next steps.
           - **If sign-in worked:** immediately continue with the rest of the scheduling workflow.
           - **If still not signed in:** restart `Wait_For_Auth_Done.ps1` with `-ElapsedBefore <elapsed> -Baseline <baseline>` (and `-SecondAlertAlreadySent` if `second_alert_sent=True`) — up to **10 minutes total**.
         - **After 10-Minute Timeout (no sign-in after 5 × 2-min checks):** Leave the browser at `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`, stop cleanly, and notify via Antigravity + **`notify_chat.ps1 -TimeoutAlert`** (`spaces/AAQANaJox5E`): `⏰ AUTHORIZATION TIMED OUT` → `Sign in at *V-Tools*, then reply *continue*.`
       - Once redirected to `https://tools.vedantu.com/tools/welcome`, wait a few seconds for `"Loading your access rights, here..."` to finish loading the tools menu.
    3. **Re-Paste the Scheduling Link:** After sign-in completes, paste/navigate to **`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`** again (or click **`Bulk Test Scheduling`** in the menu). **If ANY `HTTP ERROR 404` / blank body appears after re-pasting, do NOT stop** — immediately execute step 4's **404 Fix Ladder** (Tab-Switch Glitch Fix first) and proceed straight into **`Listing ID` lookup** and the remaining scheduling steps without stopping.
    4. **V-Tools Debugging & Error-Recovery Ladder (if `This page isn't working — HTTP ERROR 404`, blank body, or "unable to use" error appears):**
       - **Step A — Tab-Switch Glitch Fix (`VTools bug Fix.mp4`, primary):** Do **not** get stuck reloading the same tab. Click **`+`** to open a **new tab** (e.g., `https://www.google.com` or switch to any other tab), then immediately **switch back** to the `tools.vedantu.com/tools/classroom-bulk-test-scheduling` tab — it renders **`Vedantu - Tools` / `1. Bulk Upload`** cleanly.
       - **Step B — New-Tab Paste & Wait:** Open a fresh tab, paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`, and wait 3–5 seconds for access rights/SPA state to load.
       - **Step C — Menu Route Fallback:** Open `https://tools.vedantu.com/tools/welcome` (or `/tools`), wait for `"Loading your access rights, here..."` to complete, then click **`Bulk Test Scheduling`** (near `VLC Tools`).
       - **Step D — Single Reload:** Reload the tab once if still blank.
       - **Step E — Re-Auth Check:** If it redirects back to `https://www.vedantu.com/` with **`Sign in`**, repeat the **Sign-In Steps** above.
       - **Step F — Escalate Safely:** If the page still fails to render **`1. Bulk Upload`** / **`Download the test details`**, do **not** claim scheduling is done — keep the exported CSV in `D:\Vedantu work flow\Test  Scheduling`, record the exact error in **`Test Log`**, and notify the user.
- **Working Folder (CSV exports, logs, scripts):** `D:\Vedantu work flow\Test  Scheduling`
  - Workspace folder also in: `d:\Test Scheduling Adilabad`
- **Google Chat Notification Webhooks (2 Dedicated Spaces):**
  - **Post-Scheduling Completion Webhook (`Adilabad Test Reminders`, `spaces/AAQAAUsM138`, default `notify_chat.ps1`):** Used **ONLY** once scheduling/uploading is completed via the browser on that day.
    `https://chat.googleapis.com/v1/spaces/AAQAAUsM138/messages?key=<REDACTED>&token=<REDACTED>`
  - **`Continue with Google` Auth-Alert Webhook (`spaces/AAQANaJox5E`, `notify_chat.ps1 -AuthAlert`):** Used **specifically** when sign-in pauses at **`Continue with Google`** (and on 10-minute timeout paused alerts).
    `https://chat.googleapis.com/v1/spaces/AAQANaJox5E/messages?key=<REDACTED>&token=<REDACTED>`
- **Account:** `gadarla.charanmanoj@vedantu.com` (host `vd-lse0528`, timezone `Asia/Kolkata` / `India Standard Time`)

---

## 2. How to Collect `Listing ID` & Cross-Check Already-Scheduled Tests (From Video `finding listing id.mp4`)

1. On **Test Scheduling Bulk** (`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`), scroll down below **Bulk Upload Test Details** to **`Download the test details`**.
2. Fill in the search filters:
   - **`Classroom ID`:** Paste the exact Classroom ID (e.g., `68ad51fbc4ea38216bf7ebe9`).
   - **`Date range` (`From` / `To`):** Set `From` = **7 days before** the exam date and `To` = **7 days after** it (e.g., for `21-Dec-2026`, select `2026-12-14` to `2026-12-28`), so a listing saved on another date is not missed.
   - **`Test Linked`:**
     - **`Yes`:** Shows tests already linked/scheduled in Vedantu (use to verify what is already done).
     - **`No`:** Shows pre-created unlinked listings (e.g., `TL-RT-10-JEE-Mains`, `TL-RT-10-Advance-TS`) that already have a **`Listing ID`** in Vedantu's system.
3. Click **`Search`** (or **`Download`**).
4. **Build the EXPECTED row first** for every test in the window, from `Test DUMP 2026` using the v4.5 logic (Section 7) plus Adilabad Rules A–D (Section 4): `Test Id` (24-hex), `Test Start Date Time` (exam date + start time after Rules A/B/D), `Joining Grace Time(mins)*` (180 standard / 30 for UT·QT·HY·PF), `Result Date Time`. **Grace can be the owner's choice (23-Dec-2026):** in the Test Scheduling Planner the owner chooses 30 or 180 for all tests of a run. So a live, linked listing whose grace is **30 or 180** is right in that point: never reschedule it only because of the grace, and record the value V-Tools has. Any other number is still wrong. New listings made by another runner keep the rule by test name. **Start time can be the owner's choice too (23-Dec-2026):** a `Test Log` remark of the test with the words `Time chosen by the owner: HH:MM (sheet HH:MM)` wins over the start time of `Test DUMP 2026` and Rules A–D, as long as the sheet's own time is still the one in the brackets. Expect that time (and the result time that follows from it), never correct such a listing back to the sheet's time, and keep these words when you change the remark.
5. **Pair each V-Tools listing with our test:** match by `Test ID` first; if no Test ID match, by `Test Title`. A listing that matches none of our tests is **never touched**. If one test has several listings, use the active one (`Test Cancelled? = No`); if several are active, follow step 7.
6. **Inspect ALL columns in `Test Details` — `Test Cancelled?`, `Test Linked`, `Test ID`, start date/time, grace, result date/time — and decide with this table (MANDATORY):**

   | What V-Tools shows for the test | Action |
   |---|---|
   | No listing found | **Schedule fresh** — Column A (`Listing ID`) **blank** |
   | Listing found, **`Test Cancelled? = Yes`** | **Ignore that Listing ID**, do NOT mark scheduled, **schedule fresh with Column A blank**; Remark: `Old Listing ID <id> had Test Cancelled? = Yes; scheduled as new listing` |
   | `Test Cancelled? = No`, `Test Linked = Yes`, and **date, start time, result time, grace and Test ID ALL match the expected row** | **Already scheduled** — do NOT upload; `Scheduled? = Yes`; record the Listing ID in `Test Log` and Column A of the `VLC_Classroom_*` tab (if one exists); Remark: `Already scheduled correctly (verified <date time>)` |
   | `Test Cancelled? = No`, `Test Linked = Yes`, but **ANY of date / start time / result time / grace / Test ID is wrong** | **Reschedule on the SAME listing** — put that **Listing ID in Column A** with the corrected expected values, upload & confirm; Remark: `Rescheduled on Listing <id>: <field> <old> → <new>` |
   | `Test Cancelled? = No`, `Test Linked = No` (pre-created listing) | Put that **Listing ID in Column A** with the expected values, upload & confirm |
   | **More than one live listing** (`Test Cancelled? = No`) for one planner test | **Duplicate** - keep one, cancel the extra (steps 7 and 8) |

   - **Reschedule safety:** on `Confirmation - Review Changes`, the change log must show the existing listing being **updated** (not a new test added) and only the expected fields changing. If it shows anything else, do **not** confirm — log it and notify the user.
7. **Duplicate check - one planner test = ONE live listing (owner, 22-Dec-2026). Run it BEFORE every upload and AGAIN after it:**
   - Search each class with `Test Linked = Show All` and a **7 days before to 7 days after** range. Pre-created listings can sit on another date: Manthan `RT-11` is 28-Dec in the planner but 26-Dec in V-Tools; a 1-day search misses it and a second listing gets created.
   - Match by class + `Test ID`, then class + test code in the title. `RT-11` and `RT-11(A)` are different tests, and so are two different tests on one day (e.g. `Eklavya-JEE-Rev-*` + `EAPCET-Part Test-*`). The same test planned on several dates (e.g. `PF-01`) is one listing per planner date.
   - **Before upload:** if a live listing exists for the test, linked or not and on any date in the range, put its Listing ID in Column A. Never leave Column A blank for it.
   - **If two or more are live:** keep the one whose Test ID, date and time match the expected row (if equal, the one in `Test Log`). Cancel each extra with step 8.
   - **Do not cancel, ask the owner,** if the test has already started, both listings hold different Test IDs, or it is unclear which one is right.
8. **How to cancel a session (taught by the owner, 22-Dec-2026):**
   - Make a row with exactly the same `Listing ID`, `Classroom Ids*`, `Test Id` and all other values as the listing shows in V-Tools. Change only **`Test Cancelled?` to `Y`**. V-Tools accepts only the letter `Y`; `Yes` is silently ignored.
   - Upload that CSV and confirm. Only that Listing ID, for that classroom and test, is cancelled.
   - **Safety:** the review page must show only the listing(s) being cancelled. Search again: cancelled one = `Test Cancelled? = Yes`; a kept one = `No` + `Linked = Yes`. Record the cancelled Listing ID in `Test Log` remarks and in the report.
   - Automations use this only for a confirmed duplicate (step 7). Any other cancellation needs the owner to ask for it.

---

## 3. `Test Log` Tab Schema & 30-Day Retention Rule

- **Tab Name:** `Test Log` (`gid=1194786180`) in `TEST Planner Adilabad (2026)`.
- **Columns:**
  `Logged Date` | `Exam Date` | `Classroom ID` | `Classroom Name` | `Test Name` | `Test ID` | `Listing ID` | `Scheduled?` | `Remarks / Status`
- **Rules:**
  1. Always cross-verify **`Test DUMP 2026`** + **`Test Log`** together before deciding what needs scheduling vs what is already done.
  2. **Mandatory V-Tools Double Verification before marking `Scheduled? = Yes`:** Having a placeholder `Listing ID` in `Test DUMP 2026` alone does NOT prove scheduling is done (`RT-10`/`RT-10(A)` had placeholder IDs while `Not Scheduled`). Always check **Test Scheduling Bulk → Download the test details** (`Classroom ID` + `Date range ±7 days` + `Test Linked = Yes/No`) and inspect **all columns including `Test Cancelled?`** — ONLY mark **`Scheduled? = Yes`** in **`Test Log`** when **`Test Linked = Yes` AND `Test Cancelled? = No` AND date, start time, result time, grace and Test ID all match the expected row** (Section 2 decision table). If `Test Cancelled? = Yes`, do NOT reuse that `Listing ID` — leave Column A (`Listing ID`) **blank** and schedule it as a new listing! If it is live but any timing/date/Test ID is wrong, reschedule on the same Listing ID (Column A filled).
  3. Update `Test Log` on every check/schedule run with `Yes`/`No` and the exact reason in `Remarks / Status` whenever scheduling is not done.
  4. **30-Day Rolling Retention (Full Storage Cleanup — Day 31 drops Day 1):** On every run (when analyzing `Test DUMP 2026` and `Test Log`), keep **only the past 30 days** and automatically delete anything older than 30 days so storage stays clean and space is reused:
     - **`Test Log` rows:** Delete any row whose `Exam Date` (or `Logged Date`) is `> 30` days old.
     - **`VLC_Classroom_*` sheet tabs:** Delete only generated tabs strictly matching `VLC_Classroom_dd-MM-yyyy_to_dd-MM-yyyy_dd-MM-yyyy` whose end date is `> 30` days old (via `gsheets mutate delete-sheet`). **Never delete** `Test DUMP 2026`, `TEST DUMP 2025`, `Test Log`, `Sheet5`, or `Copy of Sheet7`.
     - **Local CSV files:** Delete any `VLC_Classroom_*.csv` files older than 30 days in `D:\Vedantu work flow\Test  Scheduling` and `d:\Test Scheduling Adilabad` (plus stale temp cache files).
     - **Reports & logs:** Overwrite `morning_precheck_latest.md` and `evening_report_latest.md` in place, and trim `logs\scheduler.log` to keep only the last 30 days of entries.

---

## 4. Step-by-Step Scheduling & CSV Rules (From Video + Instructions)

1. **Generate CSV Tab from Google Sheet (or Direct from `Test DUMP 2026` as Sub-Sheet):**
   - Open `TEST Planner Adilabad (2026)` → top menu **VLC CSV Generator** → **Open Control Panel** (`VLC CSV Generator v4.5`).
   - Select the target exam date(s) under **Date Range** and verify **Test Categories**, **Curriculum**, and **Grade** filters.
   - Click **Preview Count**, verify breakdown/count, then click **Generate CSV** (creates `VLC_Classroom_<start>_to_<end>_<generated>`).
   - If only a single missed session needs recovery for an already-scheduled date (e.g., `Eklavya-NEET-2027-Revision Test-06`), select only the matching date + class/category/curriculum filters for that single session.
   - **Mandatory Sub-Sheet & Planner Reference Rule (when generated directly from `Test DUMP 2026`):** If the Apps Script sidebar is blocked (e.g., cross-site `script.googleusercontent.com` frame) or you generate a VLC CSV directly from `Test DUMP 2026`, you **MUST create a matching `VLC_Classroom_<start>_to_<end>_<generated>` sub-sheet tab directly inside `TEST Planner Adilabad (2026)` matching the EXACT visual template of `19-12-2026` / `21-12-2026`** — preferred method: `gsheets mutate raw-batch` **`duplicateSheet`** from an existing `VLC_Classroom_*` tab (`2032914824` = `19-12-2026`) followed by **`updateCells` (`fields: "userEnteredValue"`)** and **`note`** updates on Column B (`Classroom Ids*`)! Exact template spec:
     - **2 frozen rows** (`Rows 1–2`), `0` frozen columns, uncolored sheet tab, placed right beside existing `VLC_Classroom_*` tabs.
     - **Row 1 (`A1:O1` headers):** `#00B050` bright green fill, Arial 10 Bold White, `CENTER` / `MIDDLE`, `SOLID_MEDIUM` `#00B050` bottom border, `SOLID` `#A8D5B5` side/top borders.
     - **Row 2 (`A2:O2` instructions):** `#E2EFDA` pale sage-mint fill, Arial 9 Italic `#1F4E22`, `LEFT` / `MIDDLE`, `SOLID` `#A8D5B5` borders (preserve exact template instruction row including `E2`/`G2`).
     - **Data rows (`Rows 3+`):** Alternating row banding (**odd rows `3, 5, ...` = `#F0FFF4` pale mint**, **even rows `4, 6, ...` = `#FFFFFF` white**), Arial 10 `#212121`, `TOP` aligned, `SOLID` `#A8D5B5` 1px borders, numeric right-aligned `180` in Col F (`Joining Grace Time(mins)*`), string timestamps (`DD/MM/YYYY HH:MM:SS`) in Col E & Col G, wrapped multiline `Syllabus` in Col J (`Chemistry; \nMath; \nPhysics`), and **cell notes (black triangle) on `B3:B*`** holding each row's exact **`Classroom Name`**.
     - Also record the tab name and full status in **`Test Log`** (and once verified linked in V-Tools, keep `Listing ID`, `Test ID`, and `Schedule Status` updated in **`TEST Planner Adilabad (2026)`** / **`Test DUMP 2026`**). Do **NOT** export draft CSVs before verifying formatting & Test IDs when the user asks to inspect the sheet first.

2. **Mandatory Edits on the Generated Sheet Before Uploading:**
   - **Column A (`Listing ID`):** Fill strictly per the Section 2 decision table — the existing Listing ID for a live listing that needs rescheduling or a pre-created unlinked listing (`Test Cancelled? = No`); **blank** for no listing or a cancelled listing. Tests that are already scheduled correctly are not uploaded at all.
   - **Rule A — Same-Classroom Same-Time Collision (`Test Start Date Time`):** If the same `Classroom Ids*` has two tests scheduled at the same morning slot (`09:00:00`, e.g., `Eklavya-JEE-Rev-*` and `EAPCET-Part Test-*`), shift the second test to **`14:00:00`** (2:00 PM).
   - **Rule B — Evening 6:00 PM Sessions (`Test Start Date Time` & `Result Date Time`):** If any session starts at **`18:00:00`** (6:00 PM, e.g., `RT-10(A)`), change `Test Start Date Time` to **`19:00:00`** (7:00 PM) and shift its `Result Date Time` **+1 hour forward** (e.g., `22/12/2026 01:00:00` → `22/12/2026 02:00:00`).
   - **Changed by the owner on 30-Dec-2026 (planner 1.10.0):** Rule B no longer applies, the owner chooses the evening time before each run. Quarterly, half-yearly and pre-final exams (`QT`, `HY`, `PF`) are ignored entirely. Tests with `JMMT` in the name, and only these, get `tags` = `AITS` and `Exam Integrity Rules?` = `OFF`, and are scheduled on Sundays too.
   - **Rule C — Missing Valid Test Id (`Test Id`):** Every valid test needs a 24-character hex `Test Id` extracted from a Vedantu `Test Link`. If a test lacks a valid `Test Id` (e.g., `Test Link` = `"Eklavya-NEET-2027-Revision Test-06"` → `Test Id` = `"ET-2027-Revision Test-06"`), **delete that row** from the generated CSV tab, log it in **`Test Log`** with the remark, **inform the user**, and proceed with the remaining tests.
   - **Rule D — Eklavya NEET Afternoon → Morning `09:00:00`:** If any **`Eklavya`** test for **`NEET`** (e.g., `Eklavya-NEET-2027-Revision Test-06`, `-07`, etc., where `Curriculum = NEET` and `Test Title*` contains `Eklavya`) is scheduled in the **afternoon** (e.g., `02:00 PM - 05:00 PM` / `14:00:00`, start hour `12`–`16`), shift its **`Test Start Date Time`** to **`09:00:00`** (9:00 AM). Standard `Result Date Time` remains `+3 days at 20:00:00` (unless Sunday, in which case `Start + 7 hours` = `16:00:00`).

3. **Export & Upload:**
   - Export via **File → Download → Comma Separated Values (.csv)** (or `gsheets readonly export` to `D:\Vedantu work flow\Test  Scheduling\<tab>.csv`).
   - Upload on **Test Scheduling Bulk** (`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`) → review **2. Validate Upload (`Confirmation - Review Changes`)** → click **Confirm changes** until `"Changes confirmed successfully!"` appears.

4. **Post-Upload Verification & Write-Back (MANDATORY, automatic — no approval needed):**
   1. Re-run **Download the test details** (`Classroom ID`, `±7 days`, `Test Linked = Show All`), repeat the Section 2 step 7 duplicate check, and confirm for every uploaded test: `Test Linked = Yes`, `Test Cancelled? = No`, and start date/time, grace, result date/time and Test ID equal the expected row.
   2. **Write the final `Listing ID` into Column A (`Listing ID`) of the generated `VLC_Classroom_*` tab** (the row for that test) via `gsheets mutate batch` (`value_input: "RAW"`), and read it back.
   3. **Update `Test Log`**: `Listing ID`, `Scheduled? = Yes`, and `Remarks / Status` = `Scheduled (new listing)` / `Rescheduled on Listing <id>: <what changed>` / `Already scheduled correctly`. If verification fails, `Scheduled? = No` with the exact reason.
   4. **Re-export the local CSV** from the tab (`gsheets readonly export ... --sheet "<tab>"` → `D:\Vedantu work flow\Test  Scheduling\<tab>.csv`) so the local copy also carries the Listing IDs.
   5. Append a line to `logs\scheduler.log`.
   6. **FINAL LISTING ID GATE (MANDATORY — before sending ANY completion card AND before ending/stopping ANY run, scheduled or manual, even if you stop early):** run
      `powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Vedantu work flow\Test  Scheduling\Verify_Listing_IDs.ps1" -Fix`
      It checks two things for every exam from today onwards: **(a) `Test Log`** — every `Scheduled? = Yes` row has a valid 24-hex `Listing ID`; **(b) the generated `VLC_Classroom_*` tab(s) + their local `.csv`** — every row has a Test Log entry and its column A `Listing ID` is filled and equals the Test Log. `-Fix` copies a missing ID from one side to the other and re-exports the local CSV; a mismatch between two different IDs, or an ID missing on both sides, is **not** auto-fixed — look it up in V-Tools (`Download the test details`) and write it in. Re-run until it prints **`RESULT: PASS`** (exit 0). Never end a run or send the card on `FAIL`.
   7. **Immediately send the completion card** (Section 5 webhook rule) — do **not** ask the user for approval. `notify_chat.ps1` runs the same gate itself and **refuses to send** (`CARD NOT SENT`, exit 1) if anything is still missing.

---

## 5. When Tests Are Scheduled
- By the owner with the extension: **Test schedule** (chosen days) or **Automation** (chosen time and weekdays, V-Tools page open in Chrome). See 5f and `testing/README.md`.
- The daily 10:00 and 18:00 Antigravity runs and their Google Chat completion card ended on 23-Dec-2026. The extension reports in Telegram through the owner's own bot.

---

## 5b. Telegram Notifications (added 20-Dec-2026; runs alongside Google Chat)
- **Group:** one Telegram supergroup with **Topics** on; the bot is admin (Manage topics, Delete messages). Topics:
  - `📋 Test Notification & Scheduling` — completion cards + the 7-day upcoming-tests digest.
  - `🔐 Google Authentication` — `Continue with Google` auth / timeout alerts (and future Google approvals).
  - `🕒 Study Hour Attendance` — attendance chat with the bot (owned by the study-hour-attendance workflow).
- **Config (local only, NEVER in git):** `C:\Users\Charanmanoj_VMDRE341\.gemini\config\telegram\telegram.json` (`bot_token`, `chat_id`, topic `thread_id`s, `retention_days` = 30). Sent-message list for cleanup: `sent_messages.csv` in the same folder.
- The laptop scripts for this were removed on 23-Dec-2026, and the 7-day list stopped on 24-Dec-2026 (5c).
- **30-day retention:** the group's own **Auto-delete messages = 1 month** (Telegram setting).
- **`Continue with Google` cannot be approved from Telegram:** Google blocks automated sign-in and V-Tools needs a real browser login; the alert only speeds up the human click. Real fix = ask Vedantu for an API key / service account for bulk scheduling.

---

## 5c. Cloud Automation (added 20-Dec-2026 - runs with the laptop OFF)
- **STOPPED on 24-Dec-2026 (owner): `Adilabad Test Automation` is in the trash of the work account and its two triggers are deleted.** The 7-day list no longer goes to Google Chat or Telegram, and its Listing ID check no longer runs. Do not set it up again. The lines below on this script are history.
- **Apps Script project `Adilabad Test Automation`** (standalone, owner gadarla.charanmanoj@vedantu.com, script id `1W4-rMstd5NSOxfIaf4jyqI3FrXqg3-qYNbT4zB5iyA1VRGRNtiNDOSuJ`; code in the Antigravity repo `Test  Scheduling/apps-script/`). Time triggers `runMorning` 10:00 and `runEvening` 18:00 IST; on Sunday both exit without doing anything (code check), so they effectively run Monday-Saturday.
  - Every run: Listing ID check (Test Log vs `VLC_Classroom_*` tabs ending today or later; fills one-sided gaps, reports the rest) -> 7-day upcoming-tests digest from `Test DUMP 2026` (Rules A/B/D, statuses from `Test Log`, "due within 2 days" bell) -> posts it to Telegram topic 4 **and** the `Adilabad Test Reminders` Google Chat space (user decision 20-Dec-2026: the digest goes to both) -> Telegram 30-day cleanup.
  - Failures: a Google access/permission problem goes to the **authentication** Chat space + Telegram topic 6 (fix: open the project, run `previewDigest`, approve access again); any other failure goes to Test Reminders + topic 4.
  - Script Properties (entered by the user in their own Chrome - never in code or git): `TELEGRAM_BOT_TOKEN`, `GCHAT_WEBHOOK_TESTS` (Test Reminders space), `GCHAT_WEBHOOK_AUTH` (authentication space). Names must match exactly. Manual helpers: `previewDigest` (sends nothing), `sendDigestNow`, `testChatWebhook`, `installTriggers`.
- **Claude cloud tasks (10:00 plan and 17:30 sheet builder):** switched off on 23-Dec-2026; the owner deletes them at claude.ai/code/routines.
- **Still laptop/browser only:** the V-Tools upload, Listing ID look-up and `Test Cancelled?` check (needs a browser signed in with `Continue with Google`).
- **30-day retention:** Telegram bots can only delete messages younger than 48h, so use the group's Auto-delete = 1 month; Google Chat retention is set on the space / by the Workspace admin.
## 5d. Standing Rules (owner, 20-Dec-2026)
- **No Sunday runs.** Nothing scheduled runs on Sunday: the Apps Script triggers (skip on Sunday in code) and the Automation of the extension (Monday to Saturday only). Manual runs the owner asks for are fine.
- **Work account first, personal second.** Opening, looking up, reading, editing, searching or analysing anything in Google Sheets / Drive / Docs / Slides / Gmail - through connectors, cloud tasks or any browser tab (new tabs too) - uses **gadarla.charanmanoj@vedantu.com** first. Use the personal account (charanmanoj.1999@gmail.com) only if the work account cannot open it, and say so. When several Google connectors are connected, check the account address in the tool description first and pick the work one (work: Sheets 09a39a5e, Drive c4a9d6b8, Docs 8a3b9648, Slides d20e6949, Gmail 4114bf03; personal: Sheets 454f6ea7, Drive 755043f4, Docs 69dc5d56, Slides c225ae5e, Gmail b0e5abbe). The laptop `gsheets` CLI is signed in as the work account (`gsheets auth status`). Fall back to the personal account only when the work account fails, and report the fallback.
## 5e. The Old Runners (removed 23-Dec-2026) and What Still Counts
- Cloud, Antigravity, Windows and Claude desktop shared the job until 23-Dec-2026. All of them are gone; do not bring them back without the owner.
- **`'Automation Control'!B3` must stay `Cloud only (no upload)`:** the extension uploads only while that text is there. Nobody but the owner changes it. The `/uploader` command and the uploader buttons of the attendance bot still write into this cell, so they must not be used any more: another choice stops the extension.
- **Reuse, never duplicate, the tab:** if a `VLC_Classroom_*` tab already holds the test (same Classroom ID + Test ID), use it.
- **Final duplicate check** before any upload: Section 2 step 7. If a confirm click shows no success message, search V-Tools before clicking again.
- **`Exam Integrity Rules?`** (new V-Tools setting, first seen 22-Dec-2026): V-Tools stores every ranked test (start time + joining grace time set) as `STANDARD` (anti-cheat on), whether the column is blank or `OFF`. Tried for the 24-Dec listings on the owner's request: the review page said `is OFF, but this is a ranked test ... will be stored as STANDARD`, so it was not confirmed. Leave the column out; the warning is expected and does not block an upload. Never remove the start or grace time to get around it. Only Vedantu's V-Tools team can change this rule.
- **CSV format:** Do not quote every CSV cell (PowerShell `Export-Csv` / `ConvertTo-Csv` does): V-Tools silently failed to send such a file. Use the `gsheets readonly export` file as it is.

## 5f. Test Scheduling Planner: Apps Script plus Chrome extension (owner, 22-Dec-2026; called TESTING until 1.0.0)
- Code and set-up: `testing/README.md` in the `Antigravity` repo, folder `Test  Scheduling`. Apps Script project **Test Scheduling Planner**, tab `Upload Plan`.
- **Order (owner, 22-Dec-2026):** 1. check V-Tools first (Listing ID, Classroom ID, linked, `Test Cancelled?`), 2. make the CSV with the live Listing ID in column A, 3. cross-check the CSV against V-Tools again, 4. only then upload the changes. The extension (1.9.0, with 1-10 days or From/To dates and a Joining Grace Time of 30 or 180 before Start, a question for the start times of morning and afternoon on the page and in Telegram (there also the grace time), Start and Back on every option, a chosen time and 1-5 days ahead for Automation, a message when there is no exam, and the 30-day rule of section 3 in its script and a set-up page for test sheet, centre and work sheet, see `testing/README.md`; Vedantu logo, then `Test schedule`) does all four for the exams of the chosen days or dates (at most 10 days ahead), with a report of every check first, stops at `Confirm changes`, asks the owner to approve, and after the yes confirms once and shows the Listing IDs. `Check test scheduling` (1.7.0) does the check only and never uploads. `Automation` (off until the owner turns it on) does it at 18:00 on the chosen weekdays, Monday to Saturday, for exams up to 3 days ahead, when the V-Tools page is open; it also waits for the approval. A test without a Test ID is left out; the other tests of that day still go up. `Test sample` works the V-Tools search live with real tests from the tab `Sample Tests` (four checks of Section 2, each with its own search), sends one already scheduled upcoming test to the review page, asks for approval and always goes back without confirming. V-Tools refuses uploads of tests whose start time has passed.
- **CSV first (1.7.0, owner, 23-Dec-2026):** every check, also `Check test scheduling`, first puts the exams of the chosen days into a `VLC_Classroom_*` tab: Listing ID in column A when a live one exists, blank for new and cancelled ones. A test already in a tab is corrected there. Not yet scheduled ones get a `Test Log` row with `Scheduled? = No`; a cancelled one goes back from `Yes` to `No`. **Such a tab is a preparation, not an upload:** other runners use it (Reuse, never duplicate, the tab) and still do every V-Tools check. After an automatic run a report goes to the owner's own bot: already scheduled, scheduled now, not scheduled, next attempt.
- **Kept apart (owner, 22-Dec-2026):** the planner has its own tabs (`Upload Plan`, `Sample Tests`). Do not add it to `Automation Control`, its dropdown or the Telegram buttons.
- **Upload:** only after the owner's `Yes, approve and confirm` at Confirm changes (asked every time until the owner says it works properly), and only while `'Automation Control'!B3` is `Cloud only (no upload)`, so that no test goes up twice. The extension only reads that cell. The first real upload is done with the owner watching; none has been made yet (22-Dec-2026).
- **Listing IDs (owner, 22-Dec-2026):** after its upload it searches V-Tools again by Classroom ID and writes the Listing ID of every verified test into column A of the `VLC_Classroom_*` tab and into `Test Log`, through the Test Scheduling Planner Apps Script. Switched on 22-Dec-2026, 21:03 (web app, access only for the owner). When the panel says it did not write, fill both by hand. The Google Chat completion card is not sent any more; the report comes in Telegram.
- **Telegram approval (0.11.0):** with the owner's own new bot, never the attendance bot. The owner enters the token in the extension. Other runners ignore its tab.
- Do not merge it into `Adilabad Test Automation` or change the sheet's `VLC CSV Generator`. Running it without the owner's clicks, or renaming it, needs the owner's yes.

## 6. Current Verified Status (22-Dec-2026)
- **State on `22-Dec-2026` (evening):**
  - **Do not upload 24-Dec again:** the owner deleted the 24-Dec upload tab and the 24-Dec `Test Log` rows on 22-Dec evening for a test of the extension. The 4 tests are still live in V-Tools, checked 22-Dec about 19:35.
  - The `Automation Control` tab was deleted for a short time that evening and rebuilt at the owner's request as a **hidden** tab (View > Hidden sheets), same gid 500600700, B3 = `Cloud only (no upload)`. Runners read it as before.
  - `24-Dec-2026`: all 4 tests are live in V-Tools (`6b2a7085a6c85076eeeb63b9`, `ba`, `bb`, `bc`), Linked, not cancelled. No live duplicates found 18-Dec to 31-Jan in the six main classes.
  - `28-Dec-2026`: needs a valid test link in `Test DUMP 2026` before Saturday 26-Dec 17:30: Dhristi NEET RT-11, Manthan RT-11, EAPCET-Part Test-10 (Sankalp JEE A and B), Eklavya-NEET Revision Test-07.
  - Since 23-Dec-2026 all old schedules are removed; only the extension schedules. B3 stays `Cloud only (no upload)`.
- **`21-Dec-2026`:**
  - `RT-10` (`6a2021e8a1ac984e08399945`), `RT-10(A)` (`6a2021e8a1ac984e08399946`), and `CT-09` (`6b23dcac8630862bd2f6a430`) — **`Scheduled? = Yes`** (`Test Linked = Yes` verified live in Test Scheduling Bulk browser; Listing IDs restored in `VLC_Classroom_21-12-2026_to_21-12-2026_17-12-2026` and `Test Log`).
  - `Eklavya-NEET-2027-Revision Test-06` (`68ad51fbc4ea38216bf7ebeb`, Test ID `6b2619cf908e3972b69ea0f3`) — **`Scheduled? = Yes`** (uploaded 19-Dec 20:52 as a new listing **`6b26a12343235a3bc3b9c242`**, 21/12 09:00 Rule D, Result 24/12 20:00; verified Linked = Yes / Cancelled = No; Listing ID in `VLC_Classroom_21-12-2026_to_21-12-2026_19-12-2026` A3 and `Test Log` row 13; completion card sent).
- **`19-Dec-2026`:** `Test Date` cleared in `Test DUMP 2026`; `Test Log` retains the 4 confirmed rows (`6b23d0818630862bd2f565eb`–`ee`, `Scheduled? = Yes`).
- **Upcoming `Test DUMP 2026` Dates:** `24-Dec-2026`, `28-Dec-2026`, `31-Dec-2026`.

---

## 7. Exact Apps Script Logic Spec (`VLC CSV Generator v4.5`)
*(Summary mirrored in [VLC_CSV_Generator_v4.5_reference.gs](file:///D:/Vedantu%20work%20flow/Test%20%20Scheduling/VLC_CSV_Generator_v4.5_reference.gs) — use this exact logic whenever replicating CSV/sheet generation without the Apps Script sidebar.)*

- **`Test DUMP 2026` 0-Based Columns:** `C(2)=Classroom Name`, `D(3)=Classroom ID`, `E(4)=Curriculum`, `F(5)=Grade Curriculum`, `G(6)=Batch Type`, `H(7)=Test Name`, `I(8)=Test Pattern`, `J(9)=Test Type`, `K(10)=Test Date`, `M(12)=Time`, `N(13)=Day`, `Q(16)=Physics`, `R(17)=Chemistry`, `S(18)=Math`, `T(19)=Botany/Biology`, `U(20)=Zoology`, `AB(27)=Test Link`, `BA(52)=Listing ID`, `BB(53)=Schedule Status in System` (verified against the live sheet 19-Dec-2026; column letter was previously mislabelled `AZ`).
- **Filtering:** Skip rows with blank `Test Name` or non-Date `Test Date`. **No** Listing ID gate, **no** Subjective-type skip.
- **Cleanup & `Test Id`:** `clean()` treats `""`, `"none"`, `"n/a"` as `""`; `cleanSyllabus()` also strips `"na"`, `"n.a"`. `extractTestIdFromLink()` trims → strips `?query`/`#fragment` → strips trailing `/` → takes **last 24 chars**. *(Adilabad post-check **Rule C** still drops any row whose extracted `Test Id` fails `/^[0-9a-f]{24}$/i` before uploading.)*
- **Start Time Parsing:** Take text before `" - "`, match `/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i`, fallback `"09:00:00"`.
- **Category Timing Rules (v4.0+):**
  - **Special (`UT`, `QT`, `HY`, `PF` — exact, `prefix-`, or `prefix `):** Grace **`30` mins**, Result **`+5 days` at `20:00:00`**.
  - **Standard (`RT`, `CT`, `BLT`, `Practice Test`, `EAPCET`, `Other`):** Grace **`180` mins**, Result **`+3 days` at `20:00:00`**.
  - **Evening (`startHour >= 17`) OR Sunday (`Day === "sun"`), ANY category:** Result = **`Start + 7 hours`**.
  - *(Then apply Adilabad post-check Rules A & B: same Classroom ID `09:00:00` → shift 2nd to `14:00:00`; `18:00:00` start → shift to `19:00:00` and Result `+1 hr`.)*
- **Subjects & Syllabus (v4.3):**
  - **NEET:** `Subjects*` = `Chemistry,Physics,Biology`; `Syllabus` joins Botany & Zoology into **one line separated by `,`** (no dangling comma), then joins `[Chemistry, Physics, BiologyLine]` with `"; \n"` (strip `\r`).
  - **JEE / EAPCET / default:** `Subjects*` = `Chemistry,Mathematics,Physics` (`Math` → `Mathematics`); joined with `"; \n"`.
  - Fallback: if no subjects & Chemistry present → `Chemistry`.
- **Fixed 15-Col Output (v4.4):** `Test Type*` = `"REGULAR"`, `Syllabus Type*` = `"OPEN"`, `Test Cancelled?` / `Number of Days Test is Valid` / `tags` = `""`, **`Jumbling Allowed?` (Col 15)** = `"N"`.
- **Exact Sheet Formatting (`saveCSVToSheet`):**
  - Row 1 (`#00b050` bg, `#ffffff` bold 10pt `CENTER`/`MIDDLE`, `h=28px`, bottom border `#00b050` `SOLID_MEDIUM`), Row 2 (`#e2efda` bg, `#1f4e22` italic 9pt `MIDDLE`, `h=40px`, verbatim `INSTRUCTION_ROW` incl. `\x01` in `E2`/`G2`), Rows `3+` (odd `#f0fff4` / even `#ffffff`, `#212121` 10pt `TOP`, `h=60px`), Col 10 wrapped width `320px`, other cols auto-resized `<= 220px`, full grid border `#a8d5b5` `SOLID`, **2 frozen rows**, **Column B cell note = `Classroom Name` (`col C`)**.
  - Sheet & Drive file name: `VLC_Classroom_<dd-MM-yyyy>_to_<dd-MM-yyyy>_<today dd-MM-yyyy>` (Asia/Kolkata; Drive folder `"VLC CSV Outputs"`, replacing any prior file of same name).
- **WhatsApp Messages (v4.5 read-only):** `WA_CENTRE_NAME = "Vedantu Learning Centre, Adilabad"`, grouped by `classroom` (col C), `batch` (strip trailing `-A`/`-B`, deduping duplicate exams), or `grade` (col F + `" • "` + col G).
