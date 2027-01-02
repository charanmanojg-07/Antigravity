# Test Scheduling Planner: Apps Script and a Chrome extension

Started 22-Dec-2026 as a trial called TESTING; made official under this name the same evening (owner), version 1.0.0. The folder is still called `testing` and the script's functions still start with `testing`: moving the folder would disconnect the extension in the owner's Chrome and lose the saved Telegram token. The other automations keep running beside it. The extension uploads only after the owner approves at **Confirm changes**. It works from its own tab `Upload Plan` and has no entry in `Automation Control`, which belongs to the cloud, Antigravity and Claude desktop (owner, 22-Dec-2026). No real upload has been made with it yet.

| Part | What it does | Laptop needed |
|---|---|---|
| `apps-script/Test_Scheduling_Planner.gs` | Reads `Test DUMP 2026` and `Test Log`, prepares the upload rows for the next 10 days (further when a later date is chosen in the extension, up to 90 days), writes them to the tab `Upload Plan` of the same sheet | No |
| `chrome-extension/` | Adds a Vedantu logo to the V-Tools bulk scheduling page; its menu has **Check test scheduling**, **Test schedule**, **Automation**, **Telegram** and **Test sample**. It checks V-Tools first, makes the CSV, cross-checks it, sends it to the review page and asks the owner to approve (see below). | Yes, Chrome signed in to Vedantu |
| `tests/run.js` | 80 checks with tests scheduled in December 2026: `node tests/run.js` | - |

The Apps Script project is called **Test Scheduling Planner**. It is separate from `Adilabad Test Automation` and from the sheet's `VLC CSV Generator`.

## The full check (1.7.0, owner, 23-Dec-2026)
The same for **Check test scheduling**, **Test schedule** and **Automation**, always before anything is uploaded:
1. **Read the sheet:** the Upload Plan is filled again, then the exams of the chosen days are taken.
2. **Check V-Tools:** each class is searched, 8 days either side. Checked per test: Listing ID, cancelled or not, our Test ID linked, date and times. While it runs the panel says `Checking V-Tools: 4 of 11 tests`.
3. **Make the CSV as a tab in the work sheet** (`VLC_Classroom_*`), before any upload, with the Listing ID where there is a live one. A test that is already in such a tab is corrected there and never added twice. A test without a test link is not in the CSV, only in the report. A test that is not scheduled yet gets a `Test Log` row with `No`, because the daily Listing ID check of the older script asks for one.
4. **Compare:** the CSV is read back against the planner and a second V-Tools search.
5. **Report.**

| In V-Tools | What happens |
|---|---|
| Listing ID, not cancelled, our Test ID, date and times as in the sheet | Already scheduled. Never uploaded again |
| Listing ID, but no Test ID | This test should be scheduled: same Listing ID plus the Test ID. A wrong date or time is corrected with it |
| Date or time different | The same listing is corrected from the sheet. If the start has already passed: only reported |
| Cancelled | The old one was cancelled, this will be scheduled as new, with a blank Listing ID. A `Test Log` row that said `Yes` goes back to `No` |
| Nothing found | New listing. Exception: when the `Test Log` says it was scheduled, it is only reported, so that no test goes up twice |
| Two live listings, or a similar test | Only reported |

**Check test scheduling** ends here and never uploads (owner). **Test schedule** and **Automation** go on with the steps below. If the CSV cannot be made or does not match, nothing is uploaded and the panel says why.

## What the upload does, in the owner's order (22-Dec-2026)
1. **Check V-Tools first.** Searches every planned class, 8 days either side, linked and not linked. Shows each Listing ID with linked Yes/No and cancelled Yes/No, and decides with the table in SOP section 2.
2. **Make the CSV.** Only exams of the chosen days that still need it. A live listing (cancelled = No) puts its Listing ID in column A with the corrected values. A cancelled or missing listing leaves column A blank. Tests already right are left out of the uploaded file.
3. **Cross-check.** Reads the finished CSV back, searches V-Tools again and compares every row. The download link appears only when nothing differs.
4. **Send to the review page.** The button appears only while no other automation is set to upload: `'Automation Control'!B3` must read `Cloud only (no upload)`. The extension only reads that cell, so that a test never goes up twice. On the click it reads B3, the planner and V-Tools again, and stops if anything changed. Then it gives the CSV to the page's own **Upload**. V-Tools changes nothing at this point.
5. **Approve and confirm.** For new tests, every line on `Confirmation - Review Changes` must be one we expect (class, name, Test ID, start, grace, subjects, syllabus type); otherwise it stops. Then it lists the new tests and every change to an existing listing, and asks **Do you approve this upload?** Only after **Yes, approve and confirm** does it check everything again and press **Confirm changes** once. **No, stop** goes back without a change. The question stays until the owner says the extension works properly (owner, 22-Dec-2026).
6. **Check again.** Searches V-Tools until every test is live, linked, not cancelled and equal to the planner. Without that it says so and warns not to upload again. Then it shows the Listing IDs, with a button to copy them.
7. **Write the Listing IDs into the sheet** (0.12.0, see below).

## Test schedule and Automation (version 0.10.0, owner, 22-Dec-2026)
- **Test schedule (manual):** before Start the owner chooses how many days (1 to 10, normally 4) or a From and a To date, at most 90 days from today (since 1.11.0, before 10). Then it does all the steps above for the exams of those dates. First it shows a report of every test: Listing ID, cancelled, Test ID linked, date and times, and what happens with it. The CSV is made from that report. It stops at Confirm changes and asks for approval.
- **Automation:** the owner chooses from which weekday to which weekday (Monday to Saturday, never Sunday), the **time** (India time, 6 PM if nothing is chosen) and **how many days ahead** (1 to 5, normally 3; since 1.5.0) and presses **Turn on**. It is off until then. On those days, once within an hour from that time, it fills the Upload Plan again and does the same as Test schedule for those exams, and waits at Confirm changes for the approval. The V-Tools bulk scheduling page must be open and signed in. It leaves the page alone when someone is working on it. The choice is kept in that Chrome (`chrome.storage`).
- **Report after every automatic run (1.7.0, owner, 23-Dec-2026):** Already scheduled, Scheduled now, Not scheduled (what is missing in the sheet and in V-Tools, and what is there) and the next attempt. When the exam starts before the next run: `No next attempt before the exam. Please schedule it yourself.` It goes to Telegram, or to a Windows notification without Telegram. With Automation off there is no automatic message.
- No exam in those days: it only reads the planner, changes nothing and says so in Telegram. Without Telegram the message comes as a Windows notification (1.5.0).
- A test that could not go up (for example no Test ID yet) is tried again at every run until it is scheduled. A scheduled test is never uploaded again.
- **30-day rule (owner, 22-Dec-2026):** each time the Upload Plan is filled, the script deletes Test Log rows and `VLC_Classroom_*` tabs whose exam is more than 30 days ago. It never deletes from the test sheet, never a tab with another name, never a row with an unreadable date. What it deleted is written in C3 of the Upload Plan.
- A test without a Test ID is left out and named in the report; the other tests of that day still go up. A rule to hold the whole day was asked for and withdrawn the same evening (a test may be postponed at the last moment).
- Both stop when the plan is older than 2 days or when another uploader is chosen. Neither uses Claude's cloud tasks or Antigravity.

## Listing IDs into the sheet (version 0.12.0, owner, 22-Dec-2026) - switched on 22-Dec-2026, 21:03
- After the upload the extension searches V-Tools again by Classroom ID. Only a test that is live, linked, not cancelled and equal to the planner is written.
- The Listing ID goes into column A of the `VLC_Classroom_*` tab (the tab that has the test, or a new one with the layout of the newest tab) and into `Test Log` with `Scheduled? = Yes`. Then the upload plan is rebuilt, so the ID shows there too. Every write is read back. An entry that is already right is left alone.
- Test schedule also does this for tests that are live in V-Tools but missing from the Test Log.
- The extension cannot write to the sheet itself. It asks the Test Scheduling Planner Apps Script, published as a web app: **Execute as: Me**, **Who has access: Only myself**. Never choose wider access. The script accepts only tests of its own upload plan and wants a one-time key for each request. Its address is in `chrome-extension/writer.js` (`self.WRITER_URL = '...'`), which stays on the owner's laptop and is not in this repository. Without that file the panel says that the IDs are not in the sheet yet. After a change to the script: Deploy > Manage deployments > pencil > New version, so the address stays the same.
- **Test sample** also asks the script whether writing works, without writing anything.

## Joining Grace Time (1.8.0, owner, 23-Dec-2026)
- **Test schedule** and **Automation** have the choice **Joining Grace Time (mins)**: 30 or 180. 180 is selected at first; each of the two remembers its own last choice.
- Every test that the run schedules or corrects gets the chosen number, whatever its name (without a choice the Upload Plan's rule stays: UT 30, others 180). The result time does not change.
- A test that is already scheduled right keeps its 30 or 180, also when the other one is chosen (owner: leave them). Any other number, such as 10, counts as wrong and is corrected.
- The number goes into the CSV tab of the work sheet and into the uploaded file. For new tests the review page must show it, otherwise nothing is confirmed. After Confirm the listing must have exactly this number, otherwise the panel says that not every test is right.
- The report, the approval message and the Telegram report name it. **Check test scheduling** has no choice: it accepts 30 and 180, and its CSV tab shows the number V-Tools has, or the rule by test name for a test that is not scheduled yet.
- Script side: the extension sends `grace` with every CSV row; `csvRow_` takes only 30 or 180.

## Start times (1.9.0, owner, 23-Dec-2026)
- In **Test schedule** and **Automation**, after the sheet and V-Tools are read and before anything is written, a box opens by itself: how many exams in the morning (before 12:00), afternoon (12:00 to 16:59) and, only if there are any, evening (from 17:00), which ones, and the start time for each. The time can be typed or chosen with the clock.
- The same question goes to the owner's Telegram, there with the grace time (30 or 180) too. Pressing a time opens a list that moves with **Earlier** and **Later** (every 15 minutes); any time can be typed instead, for example `9:30 AM, 2 PM` or `grace 30`. Telegram has no turning wheel for bots. The first **Confirm** counts, on the page or in Telegram.
- One time counts for all exams of that part of the day, on all chosen days, that still have to be scheduled. Already scheduled tests are named but never changed. Refused: a time that has passed, and two tests of one class at the same time. If the times in the sheet differ, the field is empty and empty keeps them.
- Nothing to schedule = no question. **Stop**, or no answer until midnight = nothing is scheduled, with a report. Check test scheduling and Test sample never ask.
- After Confirm the times go to the script (`do: 'times'`), which keeps them in the Test Log remark `Time chosen by the owner: HH:MM (sheet HH:MM)` and builds the Upload Plan with them. `Test DUMP 2026` is never changed. If its time is changed later, the sheet counts again. Then V-Tools is checked again and everything goes on as before, with the approval at **Confirm changes**.

## Mistyped times (owner, 23-Dec-2026, script only)
- A time such as `9:00 :1200 PM` no longer stops a test. The first time in the cell is the start; what comes after it does not count.
- Morning, afternoon or evening is not guessed: the script takes the one that the clearly written exams of the same sheet have at that hour (in Adilabad 9 AM, 2 PM and 6 PM). AM or PM right after the start counts as written.
- When no other exam starts at that hour, or there is no time in the cell, the test still needs fixing.
- The Upload Plan notes say `time in M295 read as 09:00, like the other exams`. The test sheet itself is never changed. Rules A, B and D and the start time the owner chooses work as before.

## Botany and Zoology (1.9.1, owner, 23-Dec-2026)
- Biology and Botany + Zoology count as one subject. The sheet, the Upload Plan and the CSV tab always say Biology; nobody has to change anything there.
- V-Tools takes only the subject names the test paper was made with. For a paper made with Botany and Zoology it refuses the whole file: `Test subject and Upload subject are different`.
- When that is the only error, the file goes once more, with `Chemistry,Physics,Botany,Zoology` in the Subjects cell of just the refused test. Any other error, also next to this one, stops the run with nothing changed and names the test.
- V-Tools' error page shows the row number and Listing ID of another row. Only its Classroom ID and Test Title are right, so the extension goes by those.
- Only the extension changed. Neither Apps Script needed a new version.

## The pop-up (1.7.0, owner, 23-Dec-2026)
- One thing at a time, always in the same place: the menu, a box, or the mini pop-up.
- Top right of every box: **Minimize** and **Maximize**.
- Logo while something runs: the box becomes a mini pop-up (`... is processing...` and the step). The work goes on. Logo or mini pop-up opens the box again.
- Logo when nothing runs: closes what is open and shows the menu.
- The box opens by itself for an approval and for a problem. A normal end stays small, with the result in one line.

## Start and Back (version 1.3.0, owner, 22-Dec-2026)
Check test scheduling, Test schedule and Test sample first show what they do, with **Start** and **Back**. Nothing runs before Start. Every result and the Automation page have **Back** to the menu; the page Sheets and centre / Telegram has **Back to V-Tools**. Only the automatic run starts without a press, at the time chosen under Automation. A time that has already passed today starts on the next chosen day.

## Zones, centres, choice of exams, batch list (1.10.0, owner, live since 30-Dec-2026)
- **Sheets and centres:** first the zones (all or some), then their centres (all or some), then the classroom list (step 4 since 1.11.1, live since 30-Dec-2026; the file is checked at once and goes into the work sheet at Save), then the work sheet. After Save the page shows, below the saved sheets, **Sample CSV** and **Upload CSV** for the classroom list. Set-ups with one centre keep working.
- **Before scheduling:** the times for morning, afternoon and evening on top, below them every exam with its batch, date and time. An exam can be ignored or get its own time; one without its own time follows the session. The same choice comes in Telegram. Exams that are already scheduled are shown as such and never changed.
- **Classroom list:** tab `Batch List` in the work sheet (only Classroom Name and Classroom ID, owner, 30-Dec-2026), or a tab the owner already has. An uploaded CSV is added to it at once and the Upload Plan is filled again: new classrooms are added, the same ID gets the new name, nothing is taken away (to remove one, delete its row in the tab). An APTS exam for a group ("Manthan&Sankal JEE Batches") has no Classroom ID in the test sheet: it becomes one test for each class of the list with the group's name and the curriculum in its name. Nothing fits = Needs fixing.
- **Ignored exams (owner, 30-Dec-2026):** quarterly, half-yearly and pre-final exams (names starting with QT, HY, PF, or with those words) never enter the Upload Plan, the exam list, Telegram or Sample Tests. `IGNORED` in the script.
- **Evening exams (owner, 30-Dec-2026):** the old rule B (18:00 becomes 19:00) is gone. The evening has its own time box like the morning and the afternoon, starting with the time of the sheet; the owner chooses. Exams scheduled at 19:00 before stay there. Rules A and D are unchanged.
- **JMMT tests (owner, 30-Dec-2026):** every test with JMMT in its name gets the tag `AITS` and `Exam Integrity Rules?` = `OFF`, a 16th CSV column that only files with JMMT tests have. On 22-Dec-2026 V-Tools answered OFF with "this is a ranked test, so it will be stored as STANDARD"; whether the tag changes that is not known yet, so its own words are shown in the approval question. `JMMT` in the Test Link cell only means that the link is not there yet.
- **Not built, on the owner's word (30-Dec-2026):** batch IDs per subject for quarterly, half-yearly and pre-final IPE exams.
- **Checked:** 111 tests; the real big sheet read with imitated Google Sheets (72 centres, 9 zones); the set-up page and the exam list in the browser with an imitated Chrome. 30-Dec-2026: both scripts deployed on the owner's yes; the first build in the real Adilabad sheet took 6 seconds and put the JMMT tests on Sankalp JEE A and B. JMMT tests on a Sunday are scheduled too (owner, 30-Dec-2026), with the result the same day at 10 PM like every JMMT test (since 1.11.2); every other Sunday exam is still marked as needing fixing, and no automatic run starts on a Sunday. Not checked: the run time on Google with all centres, a real V-Tools run, a real APTS exam (no test links in the sheet yet).

## Sheets and centre, for anybody (version 1.2.0, owner, 22-Dec-2026)
Logo > **Sheets and centre** opens the set-up page. A new installation opens it by itself.
1. **Test sheet:** paste the link, press Connect. It is only read. The script looks for the headings in any column of the first 20 rows, because the sheet differs every year, and lists the centre names it finds.
2. **Centre:** the chosen one is saved as the default. Only its tests are used.
3. **Work sheet:** gets Upload Plan, Test Log and Sample Tests by itself, and a CSV tab at every check. Empty link = a new sheet is made. Tabs that already exist are named on the page and used; one with the same name and another layout stops the set-up.

The settings stay in that Chrome. As long as nothing is saved there, the owner's laptop uses the owner's own sheet (`MINE` in the local `writer.js`). With saved sheets the Upload Plan is filled again at every start, so nobody else needs the 10:00 / 17:00 runs. The time and result rules (SOP sections 4 and 7) are the same for every centre.

**Sharing it:** nobody has to copy or deploy a script. One second Apps Script project with the same `Code.gs` and `apps-script/shared.appsscript.json` serves all: it runs as the person who uses it, so it opens only what that person may open. Its address goes into `shared-url.txt` (local), then `node make-package.js` makes the zip in `dist/` (local): the folder with `Install.cmd` to hand to people. Steps for the people who install it: [INSTALL.md](INSTALL.md).
- **Published 22-Dec-2026, 21:32, for everyone with a Google account** (owner's decision). The owner's own script stays "Only myself". After a change to the code, update both: Deploy > Manage deployments > pencil > New version.
- Google takes the name in the permission window from the moment a project is created. A later rename does not change it, so a new shared project must be made as a Drive copy that already has the right name.
- Google has not verified the script. People outside vedantu.com see a warning first, and at most 100 of them can allow it. Verification needs a Google Cloud project, a website and a privacy policy.
- Chrome on Windows installs an extension by itself only from the Chrome Web Store. `Install.cmd` copies the files to the user's folder and opens a page with the three clicks that are left. The owner does not want the store.
- **Not done yet:** nobody has pressed Allow Google for the shared script yet, so it has not read a sheet yet. The same code was tested in the owner's own script.

## Approval by Telegram (version 0.11.0)
- Needs a **new** bot, only for test scheduling. A bot that is already in use (the attendance bot) is refused.
- Logo > **Telegram**: the owner pastes the token there, presses Save and sends the shown 6-digit code to the bot in a private chat. The token stays in that Chrome. Never put it in chat, code or this repository.
- At Confirm changes the bot then sends the tests with Approve and Reject buttons. The page shows the same question; the first answer counts, and only the owner's.
- The laptop must be on, with Chrome and the V-Tools page open.

## Test sample
- **Test sample:** works the V-Tools page live, slowly enough to watch, about 2 minutes (owner, 22-Dec-2026). For each real test in the tab `Sample Tests` it types the Classroom ID, sets 7 days before and after the exam and presses **Search**, again for every check: check 1 Listing ID, check 2 cancelled, check 3 Test ID linked (search with Test Linked = Yes), check 4 date and times in that result. When no test is found it says so, and that the later checks cannot be done. V-Tools refuses a test whose date has passed, so the upload part takes a test from the plan that is already scheduled and has not started; without one it says "not tested". It sends that test to the real review page and asks **Do you approve this upload?** Yes and No both go back and take the file out; it never confirms. **Stop** ends it at any moment. To try another test, copy its row from a `VLC_Classroom_*` tab into the sample tab.
- **Check all systems** was removed in 0.9.0 (owner: Test sample already covers it). Its warning about an old plan moved into the full check.

It stops and asks for: two live listings, a similar name it cannot be sure of, or an exam that has started. It does not make cancel rows (`Y`) yet.

After new code: press the reload arrow on the extension card in `chrome://extensions`, then refresh V-Tools.

## What it will not do
- Upload without the owner's click, or while another uploader is chosen. Never cancel a test. Only `upload.js` presses V-Tools buttons.
- Write to any tab except `Upload Plan` and, for Listing IDs, the `VLC_Classroom_*` tab and `Test Log`.
- Send the Google Chat completion card. After an upload, ask Claude to do the Listing ID gate and the card.
- Let AI decide a date, time, Test ID or upload. AI only suggests what an unreadable time could mean, in its own column.

## Set up
1. Apps Script: run `testingSetup` once and approve Google access. It then runs Mon-Sat around 10:00 and 17:00, and when cell B2 of the tab is ticked.
2. Extension: open `chrome://extensions` in the Vedantu Chrome profile, switch on Developer mode, choose **Load unpacked** and pick the folder `chrome-extension`.
3. Optional AI keys: Project Settings > Script Properties: `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`. Run `testingCheckKeys` to see which work. Never put a key in the code or in this repository.

## Before it may run without the owner
- Cell C3 of the tab must show 0 different rows against the real upload tabs.
- For a few test days the extension must agree with what was really scheduled.
- The first uploads, done with the owner watching, go right.
- The owner says yes.

## Results so far
- 23-Dec-2026, version 1.9.1 on the real V-Tools page with Confirm locked: the 6 real tests of 28 December were refused because of Manthan RT-11 (Botany and Zoology), went again by themselves and reached the review page with all 6 right. With a wrong Test ID added it stopped and named both tests. Nothing was confirmed; the listings were the same before and after. Not tried yet: a real upload in the owner's Chrome.
- 23-Dec-2026, version 1.8.0 on the V-Tools page with upload and Confirm imitated: with 30 chosen, two tests of 28 December went into the file with 30 and the one of 24 December stayed at 180; choosing 180 afterwards uploaded nothing; a review page with the wrong number stopped it with 0 confirms; a wrong number after Confirm was reported; Automation saved and used 30. The published script changed one real CSV row to 30 and back to 180, all else the same. Not tried yet: a real upload, and how V-Tools words a grace change of an existing listing on the review page (the owner reads those lines before approving).
- 23-Dec-2026, version 1.9.0 on the V-Tools page with upload, Confirm and Telegram imitated: new times from the page and from Telegram (button, typed time, grace 30) were in the file for the three tests to schedule, the scheduled one stayed; clash, Stop, a sheet that does not answer and no answer until midnight all ended with nothing scheduled. The published script set one real test (Eklavya-JEE-Rev-10, class A) to 10:30 in the Upload Plan and back to 09:00, all else the same. Not tried yet: the question in the owner's real Telegram, and a real upload.
- 23-Dec-2026, version 1.7.0 on the V-Tools page with upload and Confirm locked, today's real plan (11 tests to 28 December): 4 already scheduled, 5 to schedule, 2 without a test link. Dhristi RT-11 was a real case of a Listing ID without a Test ID and with the wrong time. Tried with imitated answers: a cancelled listing, approval No (0 confirms) and Yes (1 confirm), a sheet that does not answer, the three Telegram reports, and the logo, mini, Minimize and Maximize. The published script really made the tab for 28 December (5 tests) and 5 `No` rows in the `Test Log`; a second run added nothing. Not tried yet: the owner's own Chrome, the real bot, a real upload.
- 22-Dec-2026, 21:18, version 1.2.0: with the planner as test sheet and no work sheet, a new sheet was made with all tabs; 3 imitated Listing IDs went into a new CSV tab and the Test Log (sheet deleted afterwards). On the owner's own sheet the result stayed the same: 8 rows identical. The set-up page was tried with imitated answers. Not tried yet: the page in the owner's own Chrome, a second person, a sheet with several centres in Google (only in the automatic tests).
- 22-Dec-2026, 21:03, writing: the published script accepted the 4 live tests of 24 December and left the sheet as it was, refused a test that is not in the plan, and refused a used key. On a temporary copy of the planner sheet it made the new tab for 28 December with the right layout, notes and values, and 4 new Test Log rows (copy deleted afterwards). Not tried yet: the call from the owner's own Chrome (Test sample shows it) and a real upload.
- 22-Dec-2026, versions 0.11.0 and 0.12.0 on the V-Tools page with Confirm locked, Telegram and the sheet imitated: Approve pressed Confirm once, the new listing (imitated) was found again and its ID handed over for writing; Reject and a refused file went back to the first page. The writing itself ran only on an imitated sheet. Not tried yet: the real bot, a real upload.
- 22-Dec-2026, version 0.10.0 on the V-Tools page with Confirm locked: Test schedule showed the report and reached the approval with 1 and 2 stand-in rows; No changed nothing; Yes pressed Confirm once (blocked by the lock) and then warned that the tests were not there. It stopped for another uploader, an old plan and a time changed before the approval. The automatic run, with the clock moved to 18:05, started once, waited for approval and did not start again.
- 22-Dec-2026, first run in the planner sheet: 8 of 8 rows identical to the real upload tabs (exams of 21 and 24 December). Tick-box and daily runs are set.
- The extension's decisions were right for the 24 December tests when run on the live V-Tools page. 
- 22-Dec-2026, version 0.4.0 on the V-Tools page: Test (sample) gave the right answer for all 6 samples, Check all systems found all 9 parts working, and with parts broken on purpose it named the broken ones. The one-press upload was rehearsed with all uploads blocked: it confirmed once, and stopped on an unexpected line. No real test has been uploaded yet.
- 22-Dec-2026, version 0.6.0 on the V-Tools page, with all uploads faked: all 11 practice steps open and nothing is sent. The upload waits at Confirm changes; No goes back with 0 confirms, Yes confirms exactly once and shows the Listing IDs. No real test has been uploaded yet.
- 22-Dec-2026, version 0.7.0 on the V-Tools page with Confirm locked: three real tests of 21 December searched live and all matched (the cancelled CT-09 listing was left aside), a November test too; a wrong time and a missing test were caught; Yes, No and Stop all left V-Tools unchanged. Check all systems: 9 of 9.
- 22-Dec-2026, version 0.9.0 on the V-Tools page with Confirm locked: 3 real tests of 21 December matched, Eklavya-JEE-Rev-10 of 28 December was correctly not found, every check sent its own search, Yes and No changed nothing, and the sample file was taken out afterwards.
- 22-Dec-2026, real review page: the 4 live tests of 24 December were sent with their Listing IDs up to `Confirmation - Review Changes`, at the owner's request, with Confirm locked. V-Tools took the file and showed the 4 right rows; the only change listed was `syllabus is added /syllabus is changed`, which V-Tools shows even when the same syllabus is sent again. Not confirmed; all listings were identical before and after.
- Version 0.3.0 (upload) was rehearsed on the V-Tools page with a stand-in test and all upload requests blocked, so nothing reached V-Tools. Version 0.3.1 took the testing out of `Automation Control`. Tried: another uploader chosen, an unexpected line on the review page, the choice changed before confirming, V-Tools changed before confirming, and a normal run. It stopped each time it should and pressed Confirm once. V-Tools' answers to the upload were imitated from its real wording of 22-Dec-2026.
- Version 0.2.0 (check, CSV, cross-check) ran on the live V-Tools page with real and stand-in rows. Its CSV is byte for byte the same as the file V-Tools accepted on 22-Dec-2026.

## Ready for changes in V-Tools and the sheets (1.12.0, owner, live since 02-Jan-2027)

- Why: V-Tools got a new page on 02-Jan-2027 and 1.11.2 stopped before every upload, because it looked for hidden class names. Now `upload.js` finds everything by the words a person sees; the old page still works too.
- `changes.js` holds the rules, without AI and without any key. Certain = it goes on and says what is new. Not certain = a question on the page and in Telegram; the first answer counts. Confirm changes is never guessed.
- Before each run the upload template of V-Tools is compared with the 16 columns we know (other order, other name, new, missing, new note, newly needed). The file gets V-Tools' own headings.
- A missing heading in the test sheet is a question too.
- The answers are kept in the tab `V-Tools Changes` of the work sheet, made by the Apps Script. Delete a row and it is asked again. Without the new script the extension works, but forgets the answers.
- Once a day, with the V-Tools page open, it looks for changes and reports them in Telegram only when something differs. Not on Sundays.
- When it cannot go on, it stops before Confirm changes, gives the CSV and the steps to upload it by hand, and checks V-Tools after "I have uploaded it".
- More than 100 tests go in several files, each with its own approval. All pages of the review table are read.
- Checked on 02-Jan-2027: `node tests/run.js` (133 tests, both scripts) and 31 cases on an imitated V-Tools page: `node tests/page/serve.js`, then open `http://localhost:8766/classroom-bulk-test-scheduling.html?all`. On the real page only reading: parts, template and search. Not yet tried: a real upload, and the questions in the real Telegram.

### The name of the test paper (1.12.1, owner, 02-Jan-2027, built on the practice version, not live)

- V-Tools gives every listing the name of the linked test paper: "RT-11" becomes "11-RT-11-JEE-Mains". 1.12.0 took this for a wrong value and stopped the first real upload (nothing was changed). Its test had used an invented name instead of a real one.
- Now another title never stops. Only when the name says another exam (another number, another kind, or Mains instead of Adv) the owner reads it first, before the approval: the test link in the sheet may be wrong. Date, time, Test ID, grace time and subjects are checked as strictly as before.
- "11-RT-11-JEE-Adv" is now recognised as the (A) paper, like "RT-11(A)".
- Checked with V-Tools' real lines of 23-Dec-2026 and 02-Jan-2027 and with the names of 204 linked tests of the test sheet: none stops, 2 get the extra line (EAPCET-Part Test-03 has the paper "EAPCET-2027-Revision Test-03"). The rule of 1.12.0 would have stopped 159 of them.
- Only the extension changes, the two scripts stay as they are. `node tests/run.js` (135 tests), 33 cases on the imitated page.

## Result date and time of each exam (1.11.0, owner, live since 30-Dec-2026)

- In the list of exams (Test schedule and Automation) every exam has its own result date and time beside its start time. In Telegram: Exams, then the button with the calendar; or typed, "same day 6 PM", "2 days 10 PM", "05/01 8:30 PM".
- Not changed = the usual rule: a JMMT test the same day at 10 PM, also on Sundays (owner, 30-Dec-2026, since 1.11.2; only one that starts after 7 PM follows the next rule), from 5 PM and on Sundays 7 hours after the start, a UT 5 days later at 8 PM, all others 3 days later at 8 PM.
- Refused: a result before the exam is over (3 hours after the start, 1 hour for a UT) or more than 59 days later.
- The choice is kept in the remarks of the Test Log, "Result chosen by the owner: 04/01/2027 18:00", like a chosen start time, so a later check does not change it back. When the exam moves to another date the choice is over.
- Exams that are already scheduled are not touched, and the test sheet gets no new column. The script and the extension must go live together: with the old script the extension stops before any upload.
- Later dates (owner, 30-Dec-2026): Test schedule and Check test scheduling take any dates up to 90 days ahead (before 10). The daily runs still fill the Upload Plan for 10 days; when a later date is chosen, the extension asks the script to fill it that far for this run (`far`). If the plan does not reach the chosen date, the run stops and says so.
- 30-Dec-2026: both scripts deployed and pushed on the owner's yes. Tried on a practice page with made-up exams only; not yet tried on the real V-Tools page or in Telegram.
