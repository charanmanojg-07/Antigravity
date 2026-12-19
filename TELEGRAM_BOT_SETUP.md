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
3. Delete the sample `myFunction()` code and paste the full contents of [Telegram_Attendance_Bot.gs](file:///d:/Test%20Scheduling%20Adilabad/Telegram_Attendance_Bot.gs).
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

## Step 6 — Add the Daily 7:00 PM IST Reminder Trigger (1 min)
1. In Apps Script left sidebar, click **Triggers (clock icon) → Add Trigger**.
2. Set:
   - Function: **`sendDailyReminder`**
   - Event source: **Time-driven**
   - Type: **Day timer**
   - Time of day: **7pm to 8pm** *(India Standard Time)*
3. Click **Save**.

## Daily Usage
- Send a list of **Present** names (one per line or separated by commas).
- Bot replies with a preview (`Your name → Sheet name (Yes/No)`) + **`Approve & Update`** / **`Cancel`** buttons.
- **Nothing is edited** until you tap **`Approve & Update`**.
- First update of the day marks matched = **`P`**, remaining Adilabad rows = **`A`**.
- Sending missed names later that same day automatically switches to **Add Missed Only** (`A → P` without overwriting existing `P`s).
- Useful commands: `/status` (today's counts), `/help`, `/id`.

## Optional: Voice Notes (Dual-Engine: Groq Primary + Gemini Automatic Fallback!)
1. Get free API keys (add **either or both**):
   - **Groq (Primary — blazing fast `whisper-large-v3-turbo`):** [console.groq.com/keys](https://console.groq.com/keys) → add as **`GROQ_API_KEY`**
   - **Gemini (Fallback — `gemini-transcribe-1` with all 197 names in `custom_vocabulary`):** [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → add as **`GEMINI_API_KEY`**
2. Paste them in Apps Script **Project Settings → Script Properties** (never commit keys to Git).
3. Send a **voice note** to `@John07071999_bot` reading the **Present** student names — it tries **Groq first**, automatically falls back to **Gemini** if Groq fails/rate-limits (or uses Gemini standalone if only `GEMINI_API_KEY` is set), shows what it heard + the fuzzy-matched preview, and still waits for you to tap **Approve & Update**!
