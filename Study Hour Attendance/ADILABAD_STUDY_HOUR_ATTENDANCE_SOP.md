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
3. **Present vs. Absent Rule (one running list per day):**
   - The user provides **Present (`P`)** names in **one or many messages / voice notes**. Every new message is **added** to today's list — never replaces earlier names.
   - Each preview shows the **whole** waiting list (all messages so far) and asks the user to confirm all of them or say which to leave out.
   - Approval writes **only `P`**. It **never** writes `A`.
   - **`A` only at "Finish day":** when the user says everyone present is in, preview how many blank Adilabad rows (including Column F = `No`) will become `A` — listing the Column F = `Yes` students among them — and write `A` only after a second explicit approval. Only **blank** cells become `A`.
   - Changing an existing **`P` → `A`** needs an explicit request naming the student plus its own approval.
   - *(Confirmed from 18-Dec baseline: 49 `Yes` rows → 23 `P`, 26 `A`; 148 `No` rows → all 148 `A`.)*
   - *(19-Dec-2026 incident: the old bot marked everyone not in the latest message `A` on every approval, so a second voice note turned the first 10 students absent. Fixed by the running-list design above.)*
4. **Fuzzy Name Matching & Column F Priority:**
   - Handle **spelling mismatches, phonetic typos, shortened names, or missing words/surnames** when matching user-provided names against **Column D (`Student Name`)** in Adilabad rows.
   - **Always consult Column F (`Student Availability for Study hour`):** students marked **`Yes`** are the primary expected attendees (49 students). When a partial/fuzzy name could match multiple students, **prioritize `Column F = Yes`**.
   - **Never guess between students (Version 16, 21-Dec-2026):** a name is added by itself only on a confident match. When it could be two or more students (for example one Column F `Yes` and one `No`), the preview shows **one tap button per possible student plus ❌ None**; when it is a weak match or not found, it shows the **3 closest students plus ❌ None**. The quiet "Yes wins over No" pick is gone. Tapping a student only adds them to the waiting list; nothing is written until **Mark N Present**. Unanswered choices stay until picked, dropped or **Clear list**, and **Finish day** waits for them.
5. **Adding Missed Names Later:**
   - If the user sends additional/missed names later for the same date (before or after Finish), verify/preview them first and (after approval) **only set those specific rows to `P`** (blank → `P`, or `A` → `P` for late arrivals).
   - **Never overwrite** students already marked `P` for that date, and never mark anyone else `A` as a side effect.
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
- **Schedule:** `CRON_TZ=Asia/Kolkata 0 19 * * 1-6` (Monday to Saturday at **7:00 PM IST**, never Sunday)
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
  - `GROUP_CHAT_ID` + `GROUP_TOPIC_ID` *(optional)* — the Telegram group **Automation notification** (Topics on) and its **Study Hour Attendance** topic (thread `8`). The bot then also works inside that topic: it reads only `ALLOWED_CHAT_ID`'s own messages there, replies in the same topic, and ignores every other topic (`4` Test Notification & Scheduling, `6` Google Authentication) and every other member without replying. The private chat keeps working and shares the same list for the day; the 6:45 / 7:30 PM reminders go to the topic. **Live since 20-Dec-2026 (Version 11), both properties set.** The webhook is the bot's only update receiver: never delete or replace it (the test-scheduling scripts only send to topics 4/6).
  - `AUTH_POLL_KEY` + `AUTH_TOPIC_ID` *(optional, default topic `6`)* — the **✅ Done** button for the Test Scheduling Google sign-in wait. When the owner taps Done in topic 6 (or the private chat), the bot saves the time in `AUTH_DONE_AT` and replies "Done received" in that topic; anyone else, or a tap in another topic, gets "Not authorized" and nothing is saved. The laptop script `Test  Scheduling/Wait_For_Auth_Done.ps1` reads that time every 4 s from `/exec?action=auth_done&key=<AUTH_POLL_KEY>` (the key also lives in the local `telegram.json` as `auth_poll_key`, never in git). Live since 20-Dec-2026 (Version 14; now part of Version 16).
  - `WEBHOOK_SECRET`
  - `WEB_APP_URL`
  - `GROQ_API_KEY` *(primary voice transcription — `whisper-large-v3-turbo`)*
  - `GEMINI_API_KEY` *(fallback voice transcription — `gemini-transcribe-1` with all 197 names in `custom_vocabulary` — and photo reading)*
  - `GEMINI_API_KEYS` *(optional, since 21-Dec-2026)* — more Gemini keys, comma separated. `GEMINI_API_KEY` is tried first, then each of these in turn when a key is over its limit, busy or rejected (voice and photos). The user adds these keys in Apps Script; never paste them in chat or git.
  - `GROQ_API_KEYS` *(optional, Version 20, 21-Dec-2026)* — more Groq keys, comma separated, same rules as Gemini: `GROQ_API_KEY` is tried first, then each of these; a key that is over its limit (429) or rejected (401/403) moves to the next key at once, while a Groq outage (5xx) goes straight to Gemini. The user adds these keys in Apps Script; never paste them in chat or git.
  - **Checking keys (Version 19, 21-Dec-2026):** in the Apps Script editor, pick **`checkApiKeys`** in the function list next to Run and press **Run**. The Execution log shows one line per Gemini key and one per Groq key, with a total for each: ✅ working, ⚠️ over its limit right now, or ❌ not valid. Keys are never shown, only their last 4 characters. It changes nothing. It is the only key tool in the editor (a reset option was added in Version 18 and removed in Version 19 at the user's request). Adding or removing a key happens in Script Properties, because an editor function cannot ask you to type a value, and a key pasted into the code would stay in the project history. Only `GEMINI_API_KEY` and `GEMINI_API_KEYS` are read; a property with any other name (for example `GEMINI_API_KEY_2`) is ignored.
  - `GEMINI_IMAGE_MODEL` *(optional)* — model for photos, default `gemini-helium` (falls back to `gemini-3.5-flash-lite` if the model is not found).
- **Schedule: Monday to Saturday only, never Sunday (exact times, IST — study hour 6:45–7:30 PM):**
  - **6:30 PM** `sendStatusEmail` — email with today's counts (see below).
  - **6:45 PM** `sendDailyReminder` — "send today's Present names".
  - **Sunday:** nothing is booked or sent. `planTodayReminders` skips Sunday (IST) and all three functions return early on Sunday, so a reminder booked before a change stays silent too (20-Dec-2026).
  - **7:30 PM** `sendFinishReminder` — only if any Adilabad row is still blank: counts + a **Finish day** button (never marks anyone by itself).
  - How: Apps Script day timers only offer 1-hour windows, so `installAttendanceSchedule()` (run once from the editor, approve the permission popup) creates a daily `planTodayReminders` trigger (1–2 AM IST) that books all three as one-time triggers at the exact times. Change times via Script Properties `EMAIL_TIME` / `REMINDER_TIME` / `FINISH_TIME` (`HH:mm`) and run `installAttendanceSchedule` again. It also removes the old `7pm to 8pm` day-timer trigger.
  - Installed and live since 19-Dec-2026 (web app Version 8; Version 7 kept for rollback). The `script.scriptapp` permission had to be approved from a normal Chrome window — the popup in Claude's browser pane kept failing.
- **6:30 PM email, sent by the bot itself (since 22-Dec-2026):** `sendStatusEmail` emails today's counts (P / A / other marks / blank, blanks among Column F = `Yes`) to the Google account that owns the script, Monday to Saturday. **Counts only, no student names, never writes to the sheet.** If the sheet can't be read, the email says so; if the email can't be sent, the bot says so in Telegram. It needs the script's "send email" permission (approved 22-Dec-2026).
- **Nothing in attendance depends on Antigravity, the Claude cloud or the laptop** (user's request, 22-Dec-2026): the email and both Telegram reminders run from Google Apps Script. The old Claude cloud task `Adilabad attendance 6:30 PM check` (`trig_01GuZepybFC83FvsAg77bhay`) and Antigravity's 7:00 PM Google Chat reminder are both **off; keep them off**, or the user gets duplicates.
- **Capabilities:**
  - Accepts **text lists**, **voice notes** ((**Groq `whisper-large-v3-turbo` primary** + **Gemini `gemini-transcribe-1` automatic fallback**)) or a **photo of the handwritten sign-in sheet**, in **as many messages as needed**.
  - **Photo (Version 16, 21-Dec-2026):** send a photo (or an image file) in the private chat or topic 8. The bot replies "Reading the photo…", sends it to Gemini (`gemini-helium`, `store: false`, the Adilabad class list as spelling help) and asks for every written name plus the mark beside it. If the sheet has marks, only names marked present are added and the rest are listed as **Skipped**; if it has no marks, every written name counts. The names then go through the same matching, tap-to-choose buttons and running-list preview as typed names. Nothing is written until **Mark N Present**; a photo never writes `A`. Since Version 17, when `gemini-helium` is busy (HTTP 5xx) or over its limit the photo goes straight to `gemini-3.5-flash-lite`; the next key is used only when a key itself is over its limit or rejected.
  - Answers each update via `HtmlService`, deduplicates `update_id` via `CacheService`, and serialises updates with `LockService`.
  - **Running list per day** (Script Property `DAY_<chatId>_<yyyy-MM-dd>`): every message adds to the waiting list; the preview shows all waiting names with a ✅/⬜ tick button each, plus **Mark N Present** / **Clear list**. Older previews are marked outdated and their buttons do nothing.
  - **Mark N Present** writes only `P` (blank/`A` → `P`), never `A`, and re-reads today's column at the moment of writing.
  - **Finish day** (button, `/finish`, or plain text like "mark the blanks A" / "absent all blanks") is the only step that writes `A`: it lists the Column F = `Yes` students who would become `A`, waits for **Yes, mark N Absent**, and fills only blank cells. Blocked while names are still waiting.
  - **Mark a named student absent:** "name absent", "Mark name as absent", "name A" or `absent: name` (typed or spoken, anywhere in the sentence) previews the change for students who are `P` or blank and waits for **Yes**. **Mark present:** "name present", "Mark name as present" or just the name (A/blank → P after **Mark N Present**). **Centre brief:** "centre", "mark up centre", "summary" or `/status` → P / A / blank counts plus a **🏁 Mark N blanks Absent** button (asks once more). **`remove: name`** drops a name from the waiting list without writing.
  - Refuses to write if two columns carry today's date.
  - `getWebhookInfo` may still show an old `last_error` "Wrong response from the webhook: 302 Found" (Apps Script web apps answer POSTs with a redirect). Checked 20-Dec-2026: last such error 19-Dec 17:49 IST, `pending_update_count` 0, so nothing was stuck; any retried update is dropped by the `update_id` check.
  - Commands: `/list`, `/status`, `/finish`, `/help`, `/id` (in the group `/status@John07071999_bot` also works; `/id` there also shows the topic number). Questions such as "how many are blank?" or "…marked A or blank, check" get the `/status` counts (never a write). `/uploader` (Version 21, only in the Google Authentication topic or private chat) shows the Test Scheduling "who uploads" buttons; it writes `'Automation Control'!B3` of the test planner, never the attendance sheet.
  - Voice notes go to Groq as `.ogg`. Telegram names them `.oga`, which made Groq reject every voice note with HTTP 400 (fixed 19-Dec-2026, Version 9). Gemini is retried once on 429/500/503, then the next key in `GEMINI_API_KEYS` is tried; errors show the service's own reason and never a key.
- **Offline tests:** `tests/bot_harness.html` (fake sheet + fake Telegram, made-up names). Build with `tests/build_harness.ps1`, then open `tests/.built/harness.html` in a browser.
- **GitHub:** `Study Hour Attendance/` folder in `https://github.com/charanmanojg-07/Antigravity` (local folder: `D:\Vedantu work flow\Antigravity\Study Hour Attendance`). Merged in from the old `student-attendance-automation` repo on 19-Dec-2026 with full history; that repo is retired. The skill lives at `.agents/skills/adilabad-study-hour-attendance/SKILL.md` in the Antigravity repo.

