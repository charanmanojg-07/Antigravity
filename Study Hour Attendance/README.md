# Student Attendance Automation (Adilabad Study Hour)

Cloud-hosted **Telegram bot + Google Apps Script** automation for daily **Study Hour attendance** (`Center = Adilabad`), with optional **voice note transcription (Groq primary, Gemini fallback)**, fuzzy student-name matching, **Column F (`Yes`) priority**, and a mandatory **Approve & Update** button gate before any cell is modified.

## Features
- **24/7 cloud execution:** runs on Google Apps Script — laptop does not need to stay on.
- **Text, voice note or photo input:** send a typed/pasted list of **Present (`P`)** student names, or send a Telegram **voice note** transcribed via **Groq (`whisper-large-v3-turbo`, primary)** with automatic fallback to **Gemini (`gemini-transcribe-1`, all 197 names in `custom_vocabulary`)**, or a **photo of the handwritten sign-in sheet** read by **Gemini** (only names marked present are added; unmarked sheets count every name).
- **Tap to choose, never guess:** a name that could be two or more students (or is not found) gets one button per possible student plus None. Several Gemini keys (`GEMINI_API_KEYS`) and several Groq keys (`GROQ_API_KEYS`) are tried in turn when one is over its limit; `checkApiKeys` in the Apps Script editor tests them all.
- **Fuzzy matching + Column F priority:** handles spelling mismatches, shortened names, and missing words/surnames while prioritizing rows where **Column F (`Student Availability for Study hour`) = `Yes`**.
- **One running list per day:** send names in as many text messages or voice notes as you like — each one is **added** to today's waiting list, nothing earlier is dropped. The preview shows every waiting student with a ✅/⬜ tick button.
- **Mandatory approval gate:** never modifies any cell until you tap **`Mark N Present`**. Approving writes **only `P`** — never `A`.
- **Absent only on Finish:** **`Finish day`** (button, `/finish`, or typing "mark the blanks A") shows how many blank students will become **`A`** (listing the Column F = `Yes` ones) and waits for a second **Yes**. Only blank cells are filled.
- **Corrections:** "name absent" / "Mark name as absent" (text or voice) changes a `P` or blank to `A` after you confirm; "name present" changes `A` to `P` after approval; "centre" gives a P / A / blank brief; `remove: name` drops a name from the waiting list. Late arrivals after Finish flip `A → P` on approval.
- **Schedule (exact, IST, Monday to Saturday, never Sunday):** 6:30 PM email with the counts (`sendStatusEmail`), 6:45 PM names reminder (`sendDailyReminder`) and 7:30 PM Finish reminder (`sendFinishReminder`), installed once with `installAttendanceSchedule()`; + optional sanitized Google Chat reminder template (`send_attendance_reminder.template.ps1`).
- **Safe & locked down:** strictly filters `Center = Adilabad`, writes contiguous spans only (never touches other centers), deduplicates Telegram `update_id` retries, returns `200 OK` via `HtmlService`, and rejects all chats except `ALLOWED_CHAT_ID`.

## Files
| File | Purpose |
|---|---|
| `Telegram_Attendance_Bot.gs` | Main Google Apps Script bot code (paste into `Code.gs`) |
| `TELEGRAM_BOT_SETUP.md` | Step-by-step setup guide (including voice notes via `GROQ_API_KEY` and/or `GEMINI_API_KEY`) |
| `ADILABAD_STUDY_HOUR_ATTENDANCE_SOP.md` | Full operational SOP (WhatsApp Desktop rule, sheet layout, matching & approval rules) |
| `send_attendance_reminder.template.ps1` | Optional Google Chat webhook reminder script template (env-var based) |
| `.env.example` | Reference list of Script Properties / environment variables (placeholders only) |
| `tests/bot_harness.html` + `tests/build_harness.ps1` | Offline tests: fake sheet (made-up names) + fake Telegram. Run the script, then open `tests/.built/harness.html` |

## Quick Setup
See [TELEGRAM_BOT_SETUP.md](TELEGRAM_BOT_SETUP.md) for the complete 6-step guide.

## Security & Secret Safety
- **Zero secrets committed:** `TELEGRAM_BOT_TOKEN`, `ALLOWED_CHAT_ID`, `WEBHOOK_SECRET`, `WEB_APP_URL`, `GROQ_API_KEY`, `GROQ_API_KEYS`, `GEMINI_API_KEY` and `GEMINI_API_KEYS` live exclusively inside **Apps Script → Project Settings → Script Properties**.
- **Zero student PII:** no CSV exports, names lists, or screenshots are stored in this repository.
