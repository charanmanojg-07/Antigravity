# Adilabad Test Scheduling — Quick Memory & Rules

- **Full SOP & Memory:** `Test  Scheduling/ADILABAD_TEST_SCHEDULING_MEMORY.md`
- **Master Google Sheet:** `TEST Planner Adilabad (2026)` (`1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`)
- **Google Chat Webhook (`Adilabad Test Reminders`, `spaces/AAQAAUsM138`):** Set in local `.env` / `$env:ADILABAD_CHAT_WEBHOOK` (never commit keys/tokens to Git).
  - **Rule:** Send webhook notifications **only** after scheduling/uploading is actually completed via the browser (`https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`) on that day. Do **not** send a webhook on analysis-only/check-only runs.
- **V-Tools Browser 404 Glitch Fix (`VTools bug Fix.mp4`):**
  - If navigating to `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` shows `This page isn't working — HTTP ERROR 404` in Antigravity's inbuilt browser or Chrome, open a new browser tab (`+`, e.g., `https://www.google.com`) or switch to another tab, then immediately switch back to the `tools.vedantu.com` tab—the page loads normally.
- **Listing ID Rule:** Always search **Test Scheduling Bulk → Download the test details** (`Classroom ID`, `Date range` ±1 day, `Test Linked` = `Yes`/`No`) in the browser rather than guessing from memory.
