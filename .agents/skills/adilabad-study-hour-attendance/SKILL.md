---
name: adilabad-study-hour-attendance
description: Use when checking, previewing, marking, or automating daily Adilabad Study Hour attendance in `Daily Absentee Remarks_APTS Sheet` (`Study Hour attendance` tab, `gid=1391994392`), configuring the `@John07071999_bot` Telegram bot, or sending 7:00 PM IST reminders.
---

# Adilabad Study Hour Attendance SOP & Skill

Full runbook: [ADILABAD_STUDY_HOUR_ATTENDANCE_SOP.md](file:///D:/Vedantu%20work%20flow/student-attendance-automation/ADILABAD_STUDY_HOUR_ATTENDANCE_SOP.md) (canonical copy in the standalone repo)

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
- **Cloud Telegram Bot (24/7):** `John` (`@John07071999_bot`) backed by Apps Script `Adilabad Attendance Bot` (`1QZJGn8e-p4ELjNm086gZ7T-PSADky6sc6dtXoo-2p2oHElXTQgIl75-y`, `Asia/Kolkata`, Version 6 live).
- **Standalone GitHub Repo:** `https://github.com/charanmanojg-07/student-attendance-automation` (local: `D:\Vedantu work flow\student-attendance-automation`).

## Step-by-Step Attendance Workflow

1. **Access the Sheet via `gsheets` CLI** (Antigravity) **or the Google Sheets connector** (Claude Code) — never scrape Sheets URLs:
   - Export/read `Study Hour attendance` (`1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU`).
   - Locate today's **`dd-MMM`** column header in `Asia/Kolkata` timezone (e.g., `19-Dec`).
   - Filter **strictly `Column B = Adilabad`**.
2. **Parse & Fuzzy-Match Present (`P`) Names:**
   - The user always provides **Present (`P`)** student names.
   - Match fuzzily against **Column D (`Student Name`)** — allow spelling mismatches, phonetic typos, shortened names, and missing words/surnames.
   - **Prioritize Column F (`Student Availability for Study hour`) = `Yes`** (49 Adilabad students; 148 `No`).
   - Flag any ambiguous or unmatched names rather than guessing silently.
3. **Mandatory Approval Gate (NEVER Edit Before Permission):**
   - Present a clear preview first: `Input Name → Sheet Student Name (Batch, Col F)` + ambiguous/unmatched warnings + exact `P` and `A` counts.
   - **Do NOT edit ANY cell (`P` or `A`) until the user explicitly approves** (in Antigravity chat, or by tapping **`Approve & Update`** in Telegram `@John07071999_bot`).
   - *(Note: Google Chat incoming webhooks `spaces/AAQANaJox5E` are send-only and cannot read replies or button clicks back.)*
4. **Apply Updates (After Approval Only):**
   - **`FULL_MARK` (today's column blank):** mark matched rows **`P`** and **all remaining Adilabad rows** (including `Col F = No`) **`A`**.
   - **`ADD_MISSED` (today's column already marked):** flip **only newly matched rows `A` → `P`**; **never overwrite existing `P`s**.
   - Write **only contiguous Adilabad row spans** — never touch other centers.
5. **Confirm & Learn Continuously:**
   - Report date/column updated, rows changed, and final `P` / `A` / blank totals.
   - Whenever sheet navigation, column meaning, or a student match is uncertain, **ask a short clarifying question** so the SOP keeps improving.

## Automation & Bot Architecture

- **Local Antigravity Reminder:** `daily-study-hour-attendance-reminder` (`CRON_TZ=Asia/Kolkata 0 19 * * *`) → posts a card with **Open Study Hour Attendance** button to `spaces/AAQANaJox5E` (disabled by default until user enables it).
- **24/7 Telegram Bot (`@John07071999_bot`, Apps Script Version 6):**
  - Accepts **text lists** and **voice notes** (**Groq `whisper-large-v3-turbo` primary** → **Gemini `gemini-transcribe-1` automatic fallback** with all 197 Adilabad names in `custom_vocabulary`).
  - Returns **`200 OK`** via `HtmlService` (fixes Telegram's `302 Found` retry loop) + `update_id` deduplication via `CacheService`.
  - Required Script Property key names (values stay ONLY in Apps Script Script Properties, never in Git): `ALLOWED_CHAT_ID`, `TELEGRAM_BOT_TOKEN`, `WEBHOOK_SECRET`, `WEB_APP_URL`, `GROQ_API_KEY`, `GEMINI_API_KEY`.
  - Daily trigger: `sendDailyReminder` (`Time-driven` → `Day timer` → `7pm to 8pm` GMT+05:30).
  - Commands: `/status`, `/help`, `/id`.

## Secret & PII Safety
- Never commit `.env`, API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`), `TELEGRAM_BOT_TOKEN`, webhook `?key=...&token=...` URLs, or student CSV/PII exports to GitHub.
