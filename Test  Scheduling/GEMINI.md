# Adilabad Test Scheduling — Quick Memory & Rules

- **Full SOP & Memory:** `Test  Scheduling/ADILABAD_TEST_SCHEDULING_MEMORY.md`
- **Apps Script v4.5 Reference:** `Test  Scheduling/VLC_CSV_Generator_v4.5_reference.gs`
- **Final Listing ID Gate:** `Test  Scheduling/Verify_Listing_IDs.ps1` (`-Fix` repairs one-sided gaps & re-exports CSV; called automatically by `notify_chat.ps1` before sending any completion card — exit `0` / `RESULT: PASS` required)
- **Master Google Sheet:** `TEST Planner Adilabad (2026)` (`1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94`) — `BA(52)=Listing ID`, `BB(53)=Schedule Status in System`
- **Two Dedicated Google Chat Webhooks (local gitignored `.env`; never commit keys/tokens):**
  - **Completion Reports (`Adilabad Test Reminders`, `spaces/AAQAAUsM138`, `$env:ADILABAD_CHAT_WEBHOOK`):** Send **automatically without asking approval** immediately after verified browser scheduling/rescheduling + write-back (`notify_chat.ps1`). Never send on check/analysis-only runs.
  - **`Continue with Google` Auth Alerts (`spaces/AAQANaJox5E`, `$env:ADILABAD_AUTH_WEBHOOK`):** Short urgent Card v2 alert via `notify_chat.ps1 -AuthAlert` (`2 × 5 min` cadence during the 10-min hold; `-TimeoutAlert` at 10 min).
- **`Continue with Google` Hold, 2-Min Poll & Post-Repaste 404 Rule:** Send `-AuthAlert` at `0 min` & `5 min`; re-paste `https://tools.vedantu.com/tools/classroom-bulk-test-scheduling` every `2 min` (max `10 min`). If **any `HTTP ERROR 404`** / blank body appears, **do not stop** — run the Tab-Switch Glitch Fix and continue.
- **Listing Decision Table (V-Tools `Download the test details`, `±1 day`, `Yes` & `No`):** Build expected row first, pair by `Test ID` then `Test Title`.
  - No listing → schedule fresh (Col A blank).
  - `Test Cancelled? = Yes` → ignore old `Listing ID`, schedule fresh (Col A blank), log old ID.
  - `Cancelled = No`, `Linked = Yes`, all fields match → already scheduled (no upload, `Scheduled? = Yes`).
  - `Cancelled = No`, `Linked = Yes`, any field mismatches → **reschedule on same `Listing ID`** (review screen must show an **update**, not a new test).
  - `Cancelled = No`, `Linked = No` → pre-created listing (Col A = that `Listing ID`).
- **Adilabad Timing & Validation Rules:** **Rule A** (`09:00:00` collision → 2nd `14:00:00`); **Rule B** (`18:00:00` → `19:00:00` & Result `+1 hr`); **Rule C** (missing valid 24-hex `Test Id` → drop row & log); **Rule D** (`Eklavya NEET` afternoon `12:00`–`16:59` → `09:00:00`).
- **Mirror CSV in Test Planner:** Clone `VLC_Classroom_19-12-2026_to_19-12-2026_17-12-2026` (`duplicateSheet` + `updateCells` with `fields: "userEnteredValue"`) to keep exact colors, 2 frozen rows, borders, numeric grace, string timestamps, wrapped Col J syllabus, and `Classroom Name` cell notes on `B3:B*`.
- **Post-Upload Write-Back & Full 30-Day Cleanup:** Write final `Listing ID` into Col A of `VLC_Classroom_*` (`RAW`), re-export local `<tab>.csv`, update `Test Log`, append `logs/scheduler.log`, run `Verify_Listing_IDs.ps1 -Fix` until `RESULT: PASS`, and prune Day 31 > Day 1 across `Test Log` rows, `VLC_Classroom_*` tabs, local CSVs, and `logs/scheduler.log`.
- **Single Reused Conversation:** Scheduled automation uses `--reuse-conversation` (`10:00 AM` & `6:00 PM Asia/Kolkata`).
