# TESTING: test scheduling with Apps Script and a Chrome extension

A trial, started 22-Dec-2026. It does not replace anything yet, and it cannot upload.

| Part | What it does | Laptop needed |
|---|---|---|
| `apps-script/Testing_Planner.gs` | Reads `Test DUMP 2026` and `Test Log`, prepares the upload rows for the next 7 days, writes them to the tab `TESTING - Upload Plan` of the same sheet | No |
| `chrome-extension/` | Adds the button **TESTING: check tests** to the V-Tools bulk scheduling page. Checks V-Tools first, then makes the CSV, then cross-checks it (see below) | Yes, Chrome signed in to Vedantu |
| `tests/run.js` | 33 checks with tests scheduled in December 2026: `node tests/run.js` | - |

The Apps Script project is called **TESTING - Adilabad Test Planner**. It is separate from `Adilabad Test Automation` and from the sheet's `VLC CSV Generator`.

## What the button does, in the owner's order (22-Dec-2026)
1. **Check V-Tools first.** Searches every planned class, 8 days either side, linked and not linked. Shows each Listing ID with linked Yes/No and cancelled Yes/No, and decides with the table in SOP section 2.
2. **Make the CSV.** Only exams 1-2 days ahead that still need it. A live listing (cancelled = No) puts its Listing ID in column A with the corrected values. A cancelled or missing listing leaves column A blank. Tests already right are left out.
3. **Cross-check.** Reads the finished CSV back, searches V-Tools again and compares every row. The download link appears only when nothing differs.

It stops and asks for: two live listings, a similar name it cannot be sure of, or an exam that has started. It does not make cancel rows (`Y`) yet.

After new code: press the reload arrow on the extension card in `chrome://extensions`, then refresh V-Tools.

## What it will not do
- Upload, confirm or cancel anything in V-Tools. The extension only uses the search behind the page's own Search button.
- Write to any tab except `TESTING - Upload Plan`.
- Send Telegram or Google Chat messages.
- Let AI decide a date, time, Test ID or upload. AI only suggests what an unreadable time could mean, in its own column.

## Set up
1. Apps Script: run `testingSetup` once and approve Google access. It then runs Mon-Sat around 10:00 and 17:00, and when cell B2 of the tab is ticked.
2. Extension: open `chrome://extensions` in the Vedantu Chrome profile, switch on Developer mode, choose **Load unpacked** and pick the folder `chrome-extension`.
3. Optional AI keys: Project Settings > Script Properties: `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`. Run `testingCheckKeys` to see which work. Never put a key in the code or in this repository.

## Before uploads are added
- Cell C3 of the tab must show 0 different rows against the real upload tabs.
- For a few test days the extension must agree with what was really scheduled.
- The owner says yes. The upload then becomes one more choice next to Antigravity and Claude desktop, under the same lock and duplicate check (SOP section 5e).

## Results so far
- 22-Dec-2026, first run in the planner sheet: 8 of 8 rows identical to the real upload tabs (exams of 21 and 24 December). Tick-box and daily runs are set.
- The extension's decisions were right for the 24 December tests when run on the live V-Tools page. 
- Version 0.2.0 (check, CSV, cross-check) ran on the live V-Tools page with real and stand-in rows. Its CSV is byte for byte the same as the file V-Tools accepted on 22-Dec-2026.
