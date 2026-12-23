# Vedantu Bulk Test Scheduling (Adilabad)

Tests are scheduled with the Chrome extension **Test Scheduling Planner**. The older Antigravity, Claude and Windows schedulers and their scripts were removed on 23-Dec-2026 at the owner's request; old versions are in the Git history.

- `testing/`: the extension, its Apps Script, tests, set-up and install folder. Start with `testing/README.md` and `testing/INSTALL.md`.
- `apps-script/`: **Adilabad Test Automation**, the Apps Script that checks Listing IDs and sends the 7-day list of tests at 10:00 and 18:00, Monday to Saturday.
- `ADILABAD_TEST_SCHEDULING_MEMORY.md`: the rules for tests, times, CSV rows and Listing IDs.
- `VLC_CSV_Generator_v4.5_reference.gs`: short reference of the sheet's own CSV generator.
- `GEMINI.md`: quick rules for agents that open this folder.

Never commit tokens, keys or webhook links.
