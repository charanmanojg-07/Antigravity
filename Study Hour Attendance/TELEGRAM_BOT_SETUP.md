# Telegram Bot Setup Guide — Adilabad Study Hour Attendance

Runs **24/7 in Google's cloud** via Google Apps Script — your laptop and Antigravity do **not** need to stay on.

## Step 1 — Create Your Bot on Telegram (2 min)
1. Open Telegram and search for **`@BotFather`** (verified blue checkmark).
2. Send `/newbot`.
3. Choose a display name (e.g., `Adilabad Attendance Bot`) and a username ending in `bot` (e.g., `adilabad_attendance_bot`).
4. Copy the **Bot Token** it gives you (keep it private — never commit or share it).

## Step 2 — Create the Apps Script Project (3 min)
1. Open [script.google.com](https://script.google.com/) (sign in with an account that has **Editor** access to `Daily Absentee Remarks_APTS Sheet`).
2. Click **New project** and rename it `Adilabad Attendance Bot`.
3. Delete the sample `myFunction()` code and paste the full contents of [Telegram_Attendance_Bot.gs](Telegram_Attendance_Bot.gs).
4. Click **Project Settings (gear icon)**:
   - Set **Time zone** to `(GMT+05:30) India Standard Time — Kolkata`.
   - Under **Script Properties**, click **Add script property** and add:
     - `TELEGRAM_BOT_TOKEN` = *(your BotFather token)*
     - `WEBHOOK_SECRET` = *(any random passphrase, e.g. 20 letters/numbers)*

## Step 3 — Deploy as a Web App (2 min)
1. Click **Deploy → New deployment**.
2. Click the gear next to *Select type* → **Web app**.
3. Set:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` *(required so Telegram's servers can reach your bot)*
4. Click **Deploy** → authorize Google Sheets access when prompted.
5. Copy the **Web app URL** (ends in `/exec`).
6. Go back to **Project Settings → Script Properties** and add:
   - `WEB_APP_URL` = *(the `/exec` URL you just copied)*

*(If your `@vedantu.com` Workspace admin blocks `"Who has access: Anyone"`, pause here and check with IT or use a different approved option.)*

## Step 4 — Connect Telegram Webhook (1 min)
1. In the Apps Script editor toolbar, select **`setTelegramWebhook`** from the function dropdown.
2. Click **Run** (authorize if prompted) and check **Execution log** — you should see `"ok":true,"description":"Webhook was set"`.

## Step 5 — Lock the Bot to Your Telegram ID (1 min)
1. Open your new bot in Telegram and send `/start` (or `/id`).
2. It replies with your numeric **chat ID**.
3. In Apps Script **Project Settings → Script Properties**, add:
   - `ALLOWED_CHAT_ID` = *(that numeric ID)*

Now **only you** can preview or update attendance!

**Optional — use it inside a group topic too:** add the bot to a group with Topics as an admin, open the topic you want, send `/id` there, and add Script Properties `GROUP_CHAT_ID` (the group's ID, starts with `-100`) and `GROUP_TOPIC_ID` (the topic number it shows). The bot then reads only your own messages in that one topic, replies there, ignores every other topic and member, and sends the daily reminders there. Your private chat keeps working with the same list.

## Step 6 — Install the Schedule: 6:30, 6:45 and 7:30 PM IST, Monday to Saturday (1 min)
1. In the Apps Script editor, pick **`installAttendanceSchedule`** in the function dropdown and click **Run**.
2. Approve the Google permission popup (it needs access to manage this script's triggers and to send you email). Use a normal Chrome window.
3. The Execution log shows what was booked for today. From now on:
   - **6:30 PM** — `sendStatusEmail`: emails you today's counts, no names.
   - **6:45 PM** — `sendDailyReminder`: "send today's Present names".
   - **7:30 PM** — `sendFinishReminder`: if anyone still has no mark, sends the counts and a **Finish day** button. It never marks anyone absent by itself.
   - A daily `planTodayReminders` trigger (1–2 AM) books those exact times Monday to Saturday (nothing on Sunday). *(Apps Script's own day timers only offer 1-hour windows.)*
4. Different times? Add Script Properties `EMAIL_TIME` / `REMINDER_TIME` / `FINISH_TIME` (e.g. `18:45`) and run `installAttendanceSchedule` again.

## Updating the Bot Code (keep the same Web App URL)
1. Open the Apps Script project → replace all of `Code.gs` with the new [Telegram_Attendance_Bot.gs](Telegram_Attendance_Bot.gs) → **Save**.
2. **Deploy → Manage deployments** → pencil (edit) on the existing Web app → **Version: New version** → **Deploy**.
   *(Do not create a brand-new deployment — that changes the `/exec` URL and Telegram would keep calling the old one.)*
3. Send `/help` to the bot — the reply should mention **Finish day**.

## Daily Usage
- Send **Present** names — typed (one per line or comma-separated), as a voice note, or as a **photo of the handwritten sign-in sheet**. Send as many messages as you need.
- **Not sure which student?** The bot never guesses: when a name could be two or more students, or it cannot find a name, it shows buttons — one per possible student (e.g. `1) Kiran Rao (Yes)` / `1) Kiran Rani (No)`) plus `❌ 1) None`. Tap the right one; it joins the waiting list. **Finish day** waits until every such name is answered (or tap **Clear list**).
- **Every message is added** to today's waiting list. The preview shows **all** waiting names (from every message) with a ✅ button each:
  - tap a name to untick it (⬜) if that student should not be marked,
  - tap **`Mark N Present`** to write **`P`** for the ticked names, or **`Clear list`** to drop them all.
- **Approving never marks anyone absent.** Older previews say *outdated* and their buttons do nothing.
- When everyone present is in, tap **`Finish day`** (or send `/finish`, or just type "mark the blanks A"). It shows how many students will get **`A`** (and lists the Column F = `Yes` ones). Tap **`Yes, mark N Absent`** to write it, or **`Not yet`**.
- A student came late after Finish? Just send the name — approval flips their `A → P`.
- Someone absent? Send `name absent` or "Mark name as absent" (typed or voice). It asks before changing `P` or blank to `A`.
- Someone present after all? Send `name present` (or just the name) and approve.
- Need the numbers? Send `centre` (or "mark up centre", `/status`). You get P / A / blank, plus a button to mark all blanks Absent.
- Wrong name in the waiting list? Send `remove: name` (or untick it).
- Commands: `/list` (show waiting list again), `/status` (today's counts, or just ask "how many are blank?"), `/finish`, `/help`, `/id`.

## Optional: Voice Notes (Dual-Engine: Groq Primary + Gemini Automatic Fallback!)
1. Get free API keys (add **either or both**):
   - **Groq (Primary — blazing fast `whisper-large-v3-turbo`):** [console.groq.com/keys](https://console.groq.com/keys) → add as **`GROQ_API_KEY`**
   - **Gemini (Fallback — `gemini-transcribe-1` with all 197 names in `custom_vocabulary`):** [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → add as **`GEMINI_API_KEY`**
2. Paste them in Apps Script **Project Settings → Script Properties** (never commit keys to Git).
3. Send a **voice note** to `@John07071999_bot` reading the **Present** student names — it tries **Groq first**, automatically falls back to **Gemini** if Groq fails/rate-limits (or uses Gemini standalone if only `GEMINI_API_KEY` is set), shows what it heard + the fuzzy-matched preview, and still waits for you to tap **Approve & Update**!

## Optional: Photo of the Sign-in Sheet (Gemini) + More Gemini Keys
1. Needs a **`GEMINI_API_KEY`** (same free key as above). To keep working when one key hits its daily limit, add more keys as **`GEMINI_API_KEYS`** in Script Properties, separated by commas. The bot tries `GEMINI_API_KEY` first, then each of these in turn (for photos and voice notes). Never paste keys in chat or commit them.
   - To test the keys: open the Apps Script editor, choose **`checkApiKeys`** in the function list next to **Run**, press **Run**, and read the Execution log (✅ working / ⚠️ over its limit / ❌ not valid; only the last 4 characters of each key are shown). To add or remove a key, edit `GEMINI_API_KEYS` in Script Properties.
   - Groq works the same way: extra Groq keys go in **`GROQ_API_KEYS`** (comma separated) and are tried after `GROQ_API_KEY`; `checkApiKeys` tests them too.
2. Send a **photo** (or the image as a file) of the handwritten sheet in the private chat or the Study Hour Attendance topic. The bot replies "Reading the photo…".
3. If the sheet has ticks / P / signatures, only those names are added and the others are listed as **Skipped**. If it has no marks, every written name counts.
4. Names it is unsure about get the tap-to-choose buttons above. Nothing is written until you tap **Mark N Present**, and a photo never marks anyone absent.
5. Optional: `GEMINI_IMAGE_MODEL` changes the photo model (default `gemini-helium`).
