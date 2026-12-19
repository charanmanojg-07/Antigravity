# Adilabad Study Hour Attendance — Standard Operating Procedure (SOP)

**Last Updated:** 2026-12-19

---

## 1. Direct Sheet Link Rule (Do NOT Open WhatsApp for the Link)
- **Saved Sheet URL (use directly every time — do NOT open WhatsApp just to copy or fetch it):**
  `https://docs.google.com/spreadsheets/d/1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU/edit?gid=1391994392#gid=1391994392`
- **WhatsApp Desktop Rule (only when explicitly asked to check WhatsApp messages):**
  - Always use the **installed Windows WhatsApp Desktop app** (`5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App`, process `WhatsApp.Root`).
  - **Do NOT use WhatsApp Web** in the built-in browser (WhatsApp Web blocks it with an unsupported-browser error, and the user explicitly wants desktop-app-only access).
  - **Reading messages:** WhatsApp Desktop renders its chat pane inside a container that does not expose inner chat text to Windows UI Automation. Bring the window to front, maximize it, capture a screenshot to the scratch folder, and read it visually (zoom-cropping any URLs to avoid `l`/`I`/`1` or `0`/`O` transcription errors).
  - **Key Group:** `APTS CAH's and Acad associates` — where `Uday Kumar Sir Vedantu` posts study hour attendance reminders and updates.

---

## 2. Master Attendance Google Sheet
- **Title:** `Daily Absentee Remarks_APTS Sheet`
- **Spreadsheet ID:** `1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU`
- **Target Tab:** **`Study Hour attendance`** (`gid=1391994392`)
  - Direct URL: `https://docs.google.com/spreadsheets/d/1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU/edit?gid=1391994392#gid=1391994392`
- **Related Tabs (reference only unless asked to edit):**
  - `Daily attendance` (`gid=2022497188`) — center/grade summary table
  - `Adilabad` (`gid=0`) — daily absentee remarks log
  - `15days absent ` (`gid=145582850`)
  - `Pivot Table Adilabad` (`gid=1736296626`)
- **Center Filter:** **Strictly `Column B (Center) = Adilabad` only.** Never modify rows belonging to other centers (Kadapa, Warangal, etc.).
- **Adilabad Scope (as of 19-Dec-2026):** 197 students across 6 batches:
  - `Dhristi-JEE-WD-Adilabad-(26-27)-A` (40)
  - `Dhristi-NEET-WD-Adilabad-(26-27)-A` (10)
  - `Manthan-NEET-WD-Adilabad-(26-27)-A` (21)
  - `Sankalp-JEE-WD-Adilabad-(26-27)-A` (45)
  - `Sankalp-JEE-WD-Adilabad-(26-27)-B` (41)
  - `Sankalp-NEET-WD-Adilabad-(26-27)-A` (40)

---

## 3. Daily Attendance Marking Rules (`Study Hour attendance`)
Always perform reads/writes via the **`gsheets` CLI** (`readonly` / `mutate`) in Antigravity, or the **Google Sheets connector** in Claude Code (the `gsheets` CLI is not installed there) — never scrape Google Sheets URLs.

1. **Date Column Selection:**
   - Locate today's column header matching the local `Asia/Kolkata` date (`dd-MMM`, e.g., `19-Dec`).
   - Verify the exact column letter before writing.
2. **Mandatory Approval Gate (NEVER Edit Before Permission):**
   - When the user provides student names, **ONLY analyze and match them first — do NOT write or edit ANY cell (`P` or `A`) in the sheet until the user explicitly grants permission/authorization** (e.g., "approved", "go ahead", "mark it").
   - Present a clear preview showing:
     - `Input Name → Sheet Student Name (Batch, Col F)` for every matched student
     - Any unmatched or ambiguous names needing clarification
     - Exact counts that will be marked `P` and `A`
   - Once approved, apply the updates strictly to **Adilabad** rows in today's date column.
3. **Present vs. Absent Rule:**
   - The user provides the list of **Present (`P`)** student names each day.
   - After approval, mark all matched named students as **`P`**.
   - Mark **all remaining Adilabad rows** (including students marked `No` in Column F) as **`A`**.
   - *(Confirmed from 18-Dec baseline: 49 `Yes` rows → 23 `P`, 26 `A`; 148 `No` rows → all 148 `A`.)*
4. **Fuzzy Name Matching & Column F Priority:**
   - Handle **spelling mismatches, phonetic typos, shortened names, or missing words/surnames** when matching user-provided names against **Column D (`Student Name`)** in Adilabad rows.
   - **Always consult Column F (`Student Availability for Study hour`):** students marked **`Yes`** are the primary expected attendees (49 students). When a partial/fuzzy name could match multiple students, **prioritize `Column F = Yes`**.
   - If a name is genuinely ambiguous (two `Yes` candidates or very weak match), **flag and ask the user** instead of guessing silently.
5. **Adding Missed Names Later:**
   - If the user sends additional/missed names later for the same date, verify/preview them first and (after approval) **only flip those specific rows from `A` → `P`**.
   - **Never overwrite** students already marked `P` for that date.
6. **Post-Update Confirmation:**
   - After writing (post-approval), report the exact date & column updated, rows changed, and final counts (`Present (P)`, `Absent (A)`, `Total Adilabad rows`).
7. **Batching & Safety:**
   - Write only the **Adilabad rows** inside today's date column (never rewrite full sheets or other centers' rows).
   - Never print full student PII lists unprompted outside of the requested attendance preview/confirmation.

---

## 4. Continuous Learning / Question-First Rule
- Whenever unsure about sheet navigation, tab structure, column meaning, date format, or student name matching, **always ask the user a short clarifying question** so their answer can be incorporated into this SOP.

---

## 5. Daily 7:00 PM IST Reminder Automation
- **Display Name:** `Daily Study Hour Attendance Reminder`
- **Automation ID:** `daily-study-hour-attendance-reminder`
- **Schedule:** `CRON_TZ=Asia/Kolkata 0 19 * * *` (every day at **7:00 PM IST**)
- **Webhook Space:** Same **authorization webhook** (`spaces/AAQANaJox5E`), loaded dynamically at runtime from `C:\Users\Charanmanoj_VMDRE341\.gemini\config\sidecars\adilabad-test-scheduler-check\notify_chat.ps1` (`$authWebhook`).
  - **Secret Safety:** Never hardcode or commit `?key=...&token=...` webhook credentials into markdown/SOP/Git files.
- **Sender Script:** `C:\Users\Charanmanoj_VMDRE341\.gemini\config\sidecars\daily-study-hour-attendance-reminder\send_attendance_reminder.ps1`
- **Action:** Posts a Google Chat card with an **Open Study Hour Attendance** button linking directly to `gid=1391994392`.
- **Enablement:** Starts **DISABLED** until explicitly enabled by the user on the automation card or Automations dashboard.

---

## 6. Cloud Telegram Bot (`@John07071999_bot` — 24/7, No Laptop Needed)
- **Bot Name / Username:** `John` (`@John07071999_bot`)
- **Apps Script Project:** `Adilabad Attendance Bot` (`1QZJGn8e-p4ELjNm086gZ7T-PSADky6sc6dtXoo-2p2oHElXTQgIl75-y`, Time zone `Asia/Kolkata`, deployed as Web App `Execute as: Me`, `Who has access: Anyone`).
- **Script Properties Keys (values stored ONLY inside Apps Script, never in Git):**
  - `TELEGRAM_BOT_TOKEN`
  - `ALLOWED_CHAT_ID` (`<YOUR_TELEGRAM_CHAT_ID>` — blocks all other users)
  - `WEBHOOK_SECRET`
  - `WEB_APP_URL`
  - `GROQ_API_KEY` *(primary voice transcription — `whisper-large-v3-turbo`)*
  - `GEMINI_API_KEY` *(fallback voice transcription — `gemini-transcribe-1` with all 197 names in `custom_vocabulary`)*
- **Daily Trigger:** `sendDailyReminder` → Time-driven → Day timer → `7pm to 8pm` (GMT+05:30).
- **Capabilities:**
  - Accepts **text lists** OR **voice notes** (**Groq `whisper-large-v3-turbo` primary** + **Gemini `gemini-transcribe-1` automatic fallback**).
  - Returns **`200 OK`** via `HtmlService` (avoids Telegram's `302 Found` retry loop) and deduplicates `update_id` via `CacheService`.
  - Auto-selects **`FULL_MARK`** (when today's column is blank: matched `P`, remaining Adilabad `A`) or **`ADD_MISSED`** (when today already has marks: flips only `A → P`, never overwrites existing `P`s).
  - Enforces the mandatory **Approve & Update** / **Cancel** button gate before editing any cell.
  - Commands: `/status`, `/help`, `/id`.
- **Standalone GitHub Repo:** `https://github.com/charanmanojg-07/student-attendance-automation` (local folder: `D:\Vedantu work flow\student-attendance-automation`).

