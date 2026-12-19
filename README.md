# Student Attendance Automation (Adilabad Study Hour)

Cloud-hosted **Telegram bot + Google Apps Script** automation for daily **Study Hour attendance** (`Center = Adilabad`), with optional **Gemini voice note transcription**, fuzzy student-name matching, **Column F (`Yes`) priority**, and a mandatory **Approve & Update** button gate before any cell is modified.

## Features
- **24/7 cloud execution:** runs on Google Apps Script — laptop does not need to stay on.
- **Text OR voice note input:** send a typed/pasted list of **Present (`P`)** student names, or send a Telegram **voice note** transcribed via **Gemini (`gemini-transcribe-1`, primary with all 197 names in `custom_vocabulary`)** with automatic fallback to **Groq (`whisper-large-v3-turbo`)**.
- **Fuzzy matching + Column F priority:** handles spelling mismatches, shortened names, and missing words/surnames while prioritizing rows where **Column F (`Student Availability for Study hour`) = `Yes`**.
- **Mandatory approval gate:** never modifies any cell until you tap **`Approve & Update`** on the preview card.
- **Two automatic modes:**
  - **`FULL_MARK`** (today's column blank): marks matched rows **`P`** and all remaining Adilabad rows **`A`**.
  - **`ADD_MISSED`** (today's column already has marks): flips only newly matched rows **`A → P`** without overwriting existing `P`s.
- **Daily 7:00 PM IST reminder:** time-driven Apps Script trigger (`sendDailyReminder`) + optional sanitized Google Chat reminder template (`send_attendance_reminder.template.ps1`).
- **Safe & locked down:** strictly filters `Center = Adilabad`, writes contiguous spans only (never touches other centers), deduplicates Telegram `update_id` retries, returns `200 OK` via `HtmlService`, and rejects all chats except `ALLOWED_CHAT_ID`.

## Files
| File | Purpose |
|---|---|
| `Telegram_Attendance_Bot.gs` | Main Google Apps Script bot code (paste into `Code.gs`) |
| `TELEGRAM_BOT_SETUP.md` | Step-by-step setup guide (including voice notes via `GEMINI_API_KEY`) |
| `ADILABAD_STUDY_HOUR_ATTENDANCE_SOP.md` | Full operational SOP (WhatsApp Desktop rule, sheet layout, matching & approval rules) |
| `send_attendance_reminder.template.ps1` | Optional Google Chat webhook reminder script template (env-var based) |
| `.env.example` | Reference list of Script Properties / environment variables (placeholders only) |

## Quick Setup
See [TELEGRAM_BOT_SETUP.md](TELEGRAM_BOT_SETUP.md) for the complete 6-step guide.

## Security & Secret Safety
- **Zero secrets committed:** `TELEGRAM_BOT_TOKEN`, `ALLOWED_CHAT_ID`, `WEBHOOK_SECRET`, `WEB_APP_URL`, and `GEMINI_API_KEY` live exclusively inside **Apps Script → Project Settings → Script Properties**.
- **Zero student PII:** no CSV exports, names lists, or screenshots are stored in this repository.
