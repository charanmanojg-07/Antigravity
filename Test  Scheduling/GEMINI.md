# Adilabad Test Scheduling — Quick Memory & Rules

- **Full SOP & Memory:** `Test  Scheduling/ADILABAD_TEST_SCHEDULING_MEMORY.md`
- **Apps Script v4.5 Reference:** `Test  Scheduling/VLC_CSV_Generator_v4.5_reference.gs`
- **Master Google Sheet:** `TEST Planner Adilabad (2026)` (`1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`)
- **Two Dedicated Google Chat Webhooks (set in local gitignored `.env`, never commit keys/tokens):**
  - **Completion Reports (`Adilabad Test Reminders`, `spaces/AAQAAUsM138`, `$env:ADILABAD_CHAT_WEBHOOK`):** Send **only** after scheduling/uploading is actually completed via the browser on that day (`notify_chat.ps1`). Never send on check/analysis-only runs.
  - **`Continue with Google` Auth Alerts (`spaces/AAQANaJox5E`, `$env:ADILABAD_AUTH_WEBHOOK`):** Short urgent Card v2 alert via `notify_chat.ps1 -AuthAlert` (`2 × 5 min` cadence during the 10-min hold; `-TimeoutAlert` at 10 min).
- **`Continue with Google` Hold, 2-Min Poll & Post-Repaste 404 Rule:**
  - Keep browser open at `Continue with Google`; send `notify_chat.ps1 -AuthAlert` at `0 min` and `5 min`.
  - Every `2 min` (up to `10 min` = 5 checks), re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling`.
  - If **any `HTTP ERROR 404`** / blank body appears after re-pasting, **do not stop** — run the Tab-Switch Glitch Fix (open new tab `+`, switch straight back to the `tools.vedantu.com` tab) and continue directly into the next steps.
- **Listing ID & `Test Cancelled?` Rule:** Always search **Test Scheduling Bulk → Download the test details** (`Classroom ID`, `Date range` ±1 day, `Test Linked` = `Yes`/`No`) and inspect **all columns including `Test Cancelled?`**. Only mark `Scheduled? = Yes` when `Test Linked = Yes` AND `Test Cancelled? = No`. If `Test Cancelled? = Yes`, ignore that cancelled `Listing ID`, leave Column A **blank**, and schedule as a new listing.
- **Adilabad Timing & Validation Rules:**
  - **Rule A (Collision):** Same Classroom ID at `09:00:00` → shift 2nd test to `14:00:00`.
  - **Rule B (Evening `18:00:00`):** Shift start to `19:00:00` and `Result Date Time` `+1 hour`.
  - **Rule C (Missing `Test Id`):** Exclude/delete any row lacking a valid 24-hex `Test Id` and log in `Test Log`.
  - **Rule D (`Eklavya NEET` Afternoon → Morning):** Any `Eklavya` test for `NEET` in the afternoon (`12:00`–`16:59`) shifts to **`09:00:00`**.
- **Mirror Generated CSV in Test Planner:** When generating directly from `Test DUMP 2026` (e.g., Apps Script sidebar iframe blocked), clone `VLC_Classroom_19-12-2026_to_19-12-2026_17-12-2026` (`duplicateSheet` + `updateCells` with `fields: "userEnteredValue"`) to preserve exact colors, 2 frozen rows, borders, numeric grace, string timestamps, wrapped Col J syllabus, and `Classroom Name` cell notes on `B3:B*`.
- **Single Reused Conversation:** Scheduled automation uses `--reuse-conversation` so `10:00 AM` & `6:00 PM` (`Asia/Kolkata`) runs stay in one persistent thread.
