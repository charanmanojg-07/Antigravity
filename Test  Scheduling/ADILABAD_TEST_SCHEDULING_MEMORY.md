# Adilabad Test Scheduling — Complete Memory & SOP

## 1. Core Resources & Paths
- **Master Google Sheet:** `TEST Planner Adilabad (2026)`
  - Spreadsheet ID: `1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`
  - Main URL: `https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit`
  - Reference `VLC_Classroom` Template Tab (`gid=2032914824`): `https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit?pli=1&gid=2032914824#gid=2032914824`
  - Master Schedule Tab: `Test DUMP 2026` (`gid=1891700820`)
  - Rolling Log Tab: `Test Log` (`gid=1194786180`)
- **Test Scheduling Bulk (Vedantu Bulk Upload Portal):** `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`
  - **Login & 404 Recovery Flow (from videos `2026-12-18 02-35-16.mp4` and `VTools bug Fix.mp4`):**
    1. If not signed in or redirected to `https://www.vedantu.com/`, click **`Sign in`** (top-right).
    2. Check the **`I agree to Vedantu's Terms & Conditions and Privacy Policy...`** checkbox if visible (if not shown, skip checking it).
    3. Click **`Continue with Google`** (`gadarla.charanmanoj@vedantu.com`), which redirects to `https://tools.vedantu.com/tools/welcome`. *(Note: `accounts.google.com` is a protected authentication host in Antigravity's browser sandbox, so if the Vedantu session expires, the agent pauses with `I agree` checked and the user clicks **`Continue with Google`** directly in the browser pane.)*
    4. Wait a few seconds for `"Loading your access rights, here..."` to finish loading the tools menu.
    5. Navigate to **`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`** (labeled **"Test Scheduling Bulk"**) or click **`Bulk Test Scheduling`** in the menu.
    6. **Inbuilt Browser / Chrome 404 Glitch Fix (`VTools bug Fix.mp4`):** If pasting or opening `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` shows **`This page isn't working — HTTP ERROR 404`**, **do not get stuck reloading the same tab**:
       - Click **`+`** to open a **new tab** in the browser (e.g., `https://www.google.com` or any other existing Chrome/browser tab).
       - Immediately **switch back** to the `tools.vedantu.com/tools/classroom-bulk-test-scheduling` tab — the page (`Vedantu - Tools` / **`1. Bulk Upload`**) immediately renders and works normally.
- **Working Folder (CSV exports, logs, scripts):** `D:\Vedantu work flow\Test  Scheduling`
  - Workspace folder also in: `d:\Test Scheduling Adilabad`
- **Google Chat Notification Space:** **Adilabad Test Reminders** (`spaces/AAQAAUsM138`, triggered via `notify_chat.ps1` / `Adilabad_Test_Scheduler.ps1`)
  - **Webhook URL:** `https://chat.googleapis.com/v1/spaces/AAQAAUsM138/messages?key=<YOUR_GOOGLE_CHAT_KEY>&token=<YOUR_GOOGLE_CHAT_TOKEN> (stored in local .env as ADILABAD_CHAT_WEBHOOK)`
- **Account:** `gadarla.charanmanoj@vedantu.com` (host `vd-lse0528`, timezone `Asia/Kolkata` / `India Standard Time`)

---

## 2. How to Collect `Listing ID` & Cross-Check Already-Scheduled Tests (From Video `finding listing id.mp4`)

1. On **Test Scheduling Bulk** (`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`), scroll down below **Bulk Upload Test Details** to **`Download the test details`**.
2. Fill in the search filters:
   - **`Classroom ID`:** Paste the exact Classroom ID (e.g., `68ad51fbc4ea38216bf7ebe9`).
   - **`Date range` (`From` / `To`):** Set `From` = **1 day before** the exam date and `To` = **1 day after** the exam date (e.g., for `21-Dec-2026`, select `2026-12-20` to `2026-12-22`).
   - **`Test Linked`:**
     - **`Yes`:** Shows tests already linked/scheduled in Vedantu (use to verify what is already done).
     - **`No`:** Shows pre-created unlinked listings (e.g., `TL-RT-10-JEE-Mains`, `TL-RT-10-Advance-TS`) that already have a **`Listing ID`** in Vedantu's system.
3. Click **`Search`** (or **`Download`**).
4. Copy each matching **`Listing ID`** from the **`Test Details`** table (matching Mains vs Advance / test title) and paste it into **Column A (`Listing ID`)** of the generated `VLC_Classroom_*` sheet before uploading.

---

## 3. `Test Log` Tab Schema & 30-Day Retention Rule

- **Tab Name:** `Test Log` (`gid=1194786180`) in `TEST Planner Adilabad (2026)`.
- **Columns:**
  `Logged Date` | `Exam Date` | `Classroom ID` | `Classroom Name` | `Test Name` | `Test ID` | `Listing ID` | `Scheduled?` | `Remarks / Status`
- **Rules:**
  1. Always cross-verify **`Test DUMP 2026`** + **`Test Log`** together before deciding what needs scheduling vs what is already done.
  2. **Mandatory V-Tools Double Verification before marking `Scheduled? = Yes`:** Having a placeholder `Listing ID` in `Test DUMP 2026` alone does NOT prove scheduling is done (`RT-10`/`RT-10(A)` had placeholder IDs while `Not Scheduled`). Always check **Test Scheduling Bulk → Download the test details** (`Classroom ID` + `Date range ±1 day` + `Test Linked = Yes/No`) to confirm the **`Listing ID`** is actually linked (`Test Linked = Yes`), and ONLY THEN mark **`Scheduled? = Yes`** in **`Test Log`**.
  3. Update `Test Log` on every check/schedule run with `Yes`/`No` and the exact reason in `Remarks / Status` whenever scheduling is not done.
  4. **30-Day Retention:** Whenever analyzing `Test DUMP 2026` and `Test Log`, automatically **delete any `Test Log` entries older than 30 days** so the log stays clean and accurate.

---

## 4. Step-by-Step Scheduling & CSV Rules (From Video + Instructions)

1. **Generate CSV Tab from Google Sheet:**
   - Open `TEST Planner Adilabad (2026)` → top menu **VLC CSV Generator** → **Open Control Panel** (`VLC CSV Generator v4.5`).
   - Select the target exam date(s) under **Date Range** and verify **Test Categories**, **Curriculum**, and **Grade** filters.
   - Click **Preview Count**, verify breakdown/count, then click **Generate CSV** (creates `VLC_Classroom_<start>_to_<end>_<generated>`).
   - If only a single missed session needs recovery for an already-scheduled date (e.g., `Eklavya-NEET-2027-Revision Test-06`), select only the matching date + class/category/curriculum filters for that single session.

2. **Mandatory Edits on the Generated Sheet Before Uploading:**
   - **Column A (`Listing ID`):** Populate from **Download the test details** (`Test Linked = No`) if a pre-created listing exists in Vedantu.
   - **Rule A — Same-Classroom Same-Time Collision (`Test Start Date Time`):** If the same `Classroom Ids*` has two tests scheduled at the same morning slot (`09:00:00`, e.g., `Eklavya-JEE-Rev-*` and `EAPCET-Part Test-*`), shift the second test to **`14:00:00`** (2:00 PM).
   - **Rule B — Evening 6:00 PM Sessions (`Test Start Date Time` & `Result Date Time`):** If any session starts at **`18:00:00`** (6:00 PM, e.g., `RT-10(A)`), change `Test Start Date Time` to **`19:00:00`** (7:00 PM) and shift its `Result Date Time` **+1 hour forward** (e.g., `22/12/2026 01:00:00` → `22/12/2026 02:00:00`).
   - **Rule C — Missing Valid Test Id (`Test Id`):** Every valid test needs a 24-character hex `Test Id` extracted from a Vedantu `Test Link`. If a test lacks a valid `Test Id` (e.g., `Test Link` = `"Eklavya-NEET-2027-Revision Test-06"` → `Test Id` = `"ET-2027-Revision Test-06"`), **delete that row** from the generated CSV tab, log it in **`Test Log`** with the remark, **inform the user**, and proceed with the remaining tests.

3. **Export & Upload:**
   - Export via **File → Download → Comma Separated Values (.csv)** (or `gsheets readonly export` to `D:\Vedantu work flow\Test  Scheduling\<tab>.csv`).
   - Upload on **Test Scheduling Bulk** (`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`) → review **2. Validate Upload (`Confirmation - Review Changes`)** → click **Confirm changes** until `"Changes confirmed successfully!"` appears, then mark `Scheduled? = Yes` in **`Test Log`**.

---

## 5. Automation Cadence & Rules (Morning vs Evening)
- **Runs twice daily (`10:00 AM` and `6:00 PM` `Asia/Kolkata`):**
  1. **Morning (`10:00 AM`) — Check Only:**
     - Prune `Test Log` rows older than 30 days, cross-verify `Test DUMP 2026` + `Test Log` for upcoming exams (1–3 days ahead), and update `Test Log` / `morning_precheck_latest.md`.
     - Do **NOT** export `VLC_Classroom_*.csv`, do **NOT** schedule/upload, and do **NOT** send a Google Chat message.
  2. **Evening (`6:00 PM`) — 2-Day Gate & Browser-Scheduling Webhook Rule:**
     - **Only if at least 1 exam falls within the next 2 days (`1` or `2` days ahead):** Run scheduling/CSV export and update **`Test Log`**.
     - **Webhook Rule:** Send the concise Google Chat report (`notify_chat.ps1`) **ONLY after scheduling/uploading is actually completed via the browser (`classroom-bulk-test-scheduling`) on that day**. If the run only analyzed/checked existing status without performing new browser scheduling that day, do **NOT** send any webhook message.
     - **If NO exam falls within the next 2 days:** Behave strictly like Morning (**check-only** — no CSV export, no scheduling, no Google Chat message).

- **Required Short Google Chat Message Format:**
  - Keep it short (no start/result timestamps, no Test IDs, no long paragraphs).
  - Format per test:
    `1. <Classroom Name> (<Classroom ID>) | <Exam Date> | <Test Name> — Scheduling is done`
    or if skipped/pending:
    `4. <Classroom Name> (<Classroom ID>) | <Exam Date> | <Test Name> — Not scheduled (Remark: <reason>; will schedule tomorrow / once Test ID is received)`


---

## 6. Current Verified Status (18-Dec-2026)
- **`21-Dec-2026`:**
  - `RT-10` (`6a2021e8a1ac984e08399945`), `RT-10(A)` (`6a2021e8a1ac984e08399946`), and `CT-09` (`6b23dcac8630862bd2f6a430`) — **`Scheduled? = Yes`** (`Test Linked = Yes` verified live in Test Scheduling Bulk browser; Listing IDs restored in `VLC_Classroom_21-12-2026_to_21-12-2026_17-12-2026` and `Test Log`).
  - `Eklavya-NEET-2027-Revision Test-06` (`68ad51fbc4ea38216bf7ebeb`) — **`Scheduled? = No`** (Test ID missing in `Test DUMP 2026`; `0 rows` in V-Tools; pending single-session generation & upload once Test ID is added).
- **`19-Dec-2026`:** `Test Date` cleared in `Test DUMP 2026`; `Test Log` retains the 4 confirmed rows (`6b23d0818630862bd2f565eb`–`ee`, `Scheduled? = Yes`).
- **Upcoming `Test DUMP 2026` Dates:** `24-Dec-2026`, `28-Dec-2026`, `31-Dec-2026`.
