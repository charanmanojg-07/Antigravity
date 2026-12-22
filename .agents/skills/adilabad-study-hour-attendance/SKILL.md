---
name: adilabad-study-hour-attendance
description: Use when checking, previewing, marking, or automating daily Adilabad Study Hour attendance in `Daily Absentee Remarks_APTS Sheet` (`Study Hour attendance` tab, `gid=1391994392`), configuring the `@John07071999_bot` Telegram bot, or sending 7:00 PM IST reminders.
---

# Adilabad Study Hour Attendance SOP & Skill

Full runbook: [ADILABAD_STUDY_HOUR_ATTENDANCE_SOP.md](../../../Study%20Hour%20Attendance/ADILABAD_STUDY_HOUR_ATTENDANCE_SOP.md) (canonical copy, in this repo's `Study Hour Attendance/` folder)

## Saved Core Resources (Use Directly — Do NOT Open WhatsApp for the Link)

- **Master Google Sheet:** `Daily Absentee Remarks_APTS Sheet`
  - **Spreadsheet ID:** `1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU`
  - **Direct URL (`Study Hour attendance`, `gid=1391994392`):**
    `https://docs.google.com/spreadsheets/d/1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU/edit?gid=1391994392#gid=1391994392`
  - **Never open WhatsApp just to copy/fetch this sheet link** — it is permanently memorized here. Only open WhatsApp Desktop (`5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App`, never WhatsApp Web) if the user explicitly asks to read messages from WhatsApp.
- **Related Tabs (reference only unless asked to edit):**
  - `Daily attendance` (`gid=2022497188`)
  - `Adilabad` (`gid=0`, daily absentee remarks log)
  - `15days absent ` (`gid=145582850`)
  - `Pivot Table Adilabad` (`gid=1736296626`)
- **Adilabad Scope:** strictly filter **`Column B (Center) = Adilabad`** (197 students across 6 batches: `Dhristi-JEE-WD-Adilabad-(26-27)-A` [40], `Dhristi-NEET-WD-Adilabad-(26-27)-A` [10], `Manthan-NEET-WD-Adilabad-(26-27)-A` [21], `Sankalp-JEE-WD-Adilabad-(26-27)-A` [45], `Sankalp-JEE-WD-Adilabad-(26-27)-B` [41], `Sankalp-NEET-WD-Adilabad-(26-27)-A` [40]).
- **Auth Webhook Space (send-only reminders):** `spaces/AAQANaJox5E` (loaded at runtime from `adilabad-test-scheduler-check/notify_chat.ps1` / `$env:ADILABAD_AUTH_WEBHOOK` — never hardcode secrets).
- **Cloud Telegram Bot (24/7):** `John` (`@John07071999_bot`) backed by Apps Script `Adilabad Attendance Bot` (`1QZJGn8e-p4ELjNm086gZ7T-PSADky6sc6dtXoo-2p2oHElXTQgIl75-y`, `Asia/Kolkata`, Version 21 live since 22-Dec-2026 6:35 PM (Version 20 + `/uploader` and the "who uploads tests" buttons for Test Scheduling); Version 20: photo of the handwritten sheet read by Gemini (falls back to gemini-3.5-flash-lite when gemini-helium is busy), tap-to-choose buttons for unclear names, several Gemini keys and several Groq keys (GROQ_API_KEYS, same rotation), and the editor tool checkApiKeys (the only key tool; no reset); plus (from Version 15) group topic 8 (GROUP_CHAT_ID + GROUP_TOPIC_ID set), Monday to Saturday reminders only, and the Google sign-in Done button (auth_done)).
- **Code & docs:** `Study Hour Attendance/` in the Antigravity repo (`https://github.com/charanmanojg-07/Antigravity`, local `D:\Vedantu work flow\Antigravity\Study Hour Attendance`) — bot code, SOP, setup guide, offline tests. Merged in on 19-Dec-2026 with full history; the old `student-attendance-automation` repo is retired, do not commit there.

## Step-by-Step Attendance Workflow

1. **Access the Sheet via `gsheets` CLI** (Antigravity) **or the Google Sheets connector** (Claude Code) — never scrape Sheets URLs:
   - Export/read `Study Hour attendance` (`1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU`).
   - Locate today's **`dd-MMM`** column header in `Asia/Kolkata` timezone (e.g., `19-Dec`).
   - Filter **strictly `Column B = Adilabad`**.
2. **Parse & Fuzzy-Match Present (`P`) Names:**
   - The user always provides **Present (`P`)** student names — often across **several messages / voice notes**. Keep **one running list for the day**: every message adds to it, nothing earlier is dropped.
   - Match fuzzily against **Column D (`Student Name`)** — allow spelling mismatches, phonetic typos, shortened names, and missing words/surnames.
   - **Prioritize Column F (`Student Availability for Study hour`) = `Yes`** (49 Adilabad students; 148 `No`).
   - Never guess between students: when a name could be two or more students (e.g. one Column F `Yes`, one `No`) or is a weak match, ask the user to choose (the bot shows one tap button per possible student plus None; the 3 closest when not found). Add a name by itself only on a confident match.
3. **Mandatory Approval Gate (NEVER Edit Before Permission):**
   - Present a clear preview first: the **whole waiting list from all messages so far** as `Input Name → Sheet Student Name (Batch, Col F)` + ambiguous/unmatched warnings, and ask whether to mark all of them `P` or which ones to leave out.
   - **Do NOT edit ANY cell (`P` or `A`) until the user explicitly approves** (in chat, or by tapping **`Mark N Present`** in Telegram `@John07071999_bot`).
   - *(Note: Google Chat incoming webhooks `spaces/AAQANaJox5E` are send-only and cannot read replies or button clicks back.)*
4. **Apply Updates (After Approval Only):**
   - **Approving names writes only `P`** (blank or `A` → `P`); **never overwrite existing `P`s** and **never write `A`** as a side effect.
   - **`A` only at Finish day:** once the user says everyone present is in, preview the count of blank Adilabad rows (including `Col F = No`) that will become `A`, listing the `Col F = Yes` ones, and write `A` to **blank cells only** after a second explicit approval.
   - **`P`/blank → `A`** only when the user names the student ("name absent", "Mark name as absent", `absent: name`, text or voice) and approves that change.
   - Write **only contiguous Adilabad row spans** — never touch other centers.
5. **Confirm & Learn Continuously:**
   - Report date/column updated, rows changed, and final `P` / `A` / blank totals.
   - Whenever sheet navigation, column meaning, or a student match is uncertain, **ask a short clarifying question** so the SOP keeps improving.

## Automation & Bot Architecture

- **Local Antigravity Reminder:** `daily-study-hour-attendance-reminder` (`CRON_TZ=Asia/Kolkata 0 19 * * 1-6` (Monday to Saturday, never Sunday)) → posts a card with **Open Study Hour Attendance** button to `spaces/AAQANaJox5E` (disabled by default until user enables it).
- **24/7 Telegram Bot (`@John07071999_bot`, Apps Script Version 6):**
  - Accepts **text lists**, **voice notes** (**Groq `whisper-large-v3-turbo` primary** → **Gemini `gemini-transcribe-1` automatic fallback** with all 197 Adilabad names in `custom_vocabulary`), and a **photo of the handwritten sign-in sheet** (Gemini `gemini-helium`, `store: false`, class list as spelling help; marked sheets add only names marked present and list the rest as Skipped; unmarked sheets add every name). Unclear names get tap-to-choose buttons (one per possible student + ❌ None); Finish waits for them.
  - Answers via `HtmlService` + `update_id` deduplication via `CacheService` (an old `302 Found` in `getWebhookInfo` is harmless; see SOP).
  - **Running list per day:** each text/voice message adds to today's waiting list; the preview has a ✅/⬜ button per student plus **Mark N Present** / **Clear list**; older previews go stale. **Finish day** (button, `/finish`, or plain text like "mark the blanks A") is the only step that writes `A` (blank cells only, after **Yes**). "name absent" / "Mark name as absent" / `absent: name` → confirmed `P`/blank `→ A`; "name present" → `A`/blank `→ P` via the waiting list; "centre" / "summary" → P/A/blank brief with a **Mark N blanks Absent** button; `remove: name` → drops from the waiting list.
  - Required Script Property key names (values stay ONLY in Apps Script Script Properties, never in Git): `ALLOWED_CHAT_ID`, `TELEGRAM_BOT_TOKEN`, `WEBHOOK_SECRET`, `WEB_APP_URL`, `GROQ_API_KEY`, `GEMINI_API_KEY`; optional `GROQ_API_KEYS` (more Groq keys, tried in turn after `GROQ_API_KEY` on 429 or a rejected key), `GEMINI_API_KEYS` (more Gemini keys, comma separated, tried in turn after `GEMINI_API_KEY` on quota/busy/bad key), `GEMINI_IMAGE_MODEL` (default `gemini-helium`), `GROUP_CHAT_ID` + `GROUP_TOPIC_ID` (the bot then also works in the group's Study Hour Attendance topic, thread 8, owner's messages only; reminders go there).
  - Schedule (exact, IST, **Monday to Saturday only, never Sunday**): **6:45 PM** `sendDailyReminder`, **7:30 PM** `sendFinishReminder` (Finish button, only if rows are still blank). Installed once with `installAttendanceSchedule()`; a daily `planTodayReminders` trigger (1–2 AM) books both as one-time triggers. Times come from Script Properties `REMINDER_TIME` / `FINISH_TIME`. Live since 19-Dec-2026 (Version 8).
  - The bot also emails the day's counts (no names) at **6:30 PM** (`sendStatusEmail`), booked by the same planner. Nothing depends on Antigravity, the Claude cloud or the laptop: the old cloud task `trig_01GuZepybFC83FvsAg77bhay` has been off since 22-Dec-2026; keep it off.
  - Commands: `/list`, `/status`, `/finish`, `/help`, `/id`. Count questions ("how many are blank?") get `/status`. Voice goes to Groq as `.ogg` (not `.oga`); Gemini is retried once when busy, then the next Gemini key is used. `/uploader` (Version 21, only in the Google Authentication topic or private chat) shows the Test Scheduling "who uploads" buttons; it writes `'Automation Control'!B3` of the test planner, never the attendance sheet.
  - Offline tests: `tests/build_harness.ps1` → open `tests/.built/harness.html`.

## Secret & PII Safety
- Never commit `.env`, API keys (`GROQ_API_KEY`, `GROQ_API_KEYS`, `GEMINI_API_KEY`, `GEMINI_API_KEYS`), `TELEGRAM_BOT_TOKEN`, webhook `?key=...&token=...` URLs, or student CSV/PII exports to GitHub.
