# Test Scheduling Planner 1.12.0: ready for changes in V-Tools and the sheets

Status: approved by the owner on 02-Jan-2027 ("Got it. Fix that. and build it.") and built on the practice version the same day. Live since 02-Jan-2027 on the owner's yes ("Yes, go live.").

## Why

V-Tools got a new page design. Version 1.11.2 finds the upload box, buttons and tables by their hidden class names. On 02-Jan-2027 all 12 names checked were gone, so it stopped with "V-Tools is not on its first step". The owner wants a permanent solution: when the website, the upload template or the sheet changes, the planner notices it by itself and asks what to do.

## Goals

- Works on the new V-Tools page.
- A change of design, position, button text, table column, template column or sheet heading is noticed before anything is uploaded.
- What is certain goes on by itself. What is not certain becomes a question, on the page and in Telegram. An answer is remembered, so the same question comes only once.
- No API key and no AI.

## Not goals

- Guessing. Two possible answers always mean a question.
- Scheduling through a V-Tools process that did not exist before (a new step, another sign-in, another page address). Then the hand-over (part 6) is used.
- Any change to the approval at Confirm changes, the exam rules, times, Test IDs or tests that are already scheduled.

## Approaches

| Way | Good | Bad |
|---|---|---|
| Only repair the names | Quick | Breaks again at the next design |
| AI reads the page (Gemini) | Can describe unknown changes | Needs a key, can misread, costs time |
| **Fixed rules notice, the owner answers, the answer is remembered** | No key, same result every time, never guesses | A new kind of change needs an answer once |

The owner chose the third one: "We can add automatically without any kind of API keys ... it can ask and it can detect ... using the app script."

## The design

### 1. Finding things on the page by what a person sees
One list describes each part: its visible words, its kind (button, file box, text field, table, heading) and the section it is in. Hidden class names are not used. Clues are tried in this order:

| Clue | What happens |
|---|---|
| The words are the same, one match | Goes on |
| Other words, but it is the only one of its kind in its section (the only file box of the page, the only button beside it) | Goes on by itself and reports the new words. Not for Confirm changes: there it always asks |
| Other words and several possible ones | Question, with the words that are there as choices |
| Nothing that fits | Question: "Show me": the owner clicks the right place on the page. That click is caught, it does not press the button |
| Several exact matches | Question |

Tried on 02-Jan-2027 on the real page, reading only, with the changes made on a copy in memory: all parts were found; with all class names removed and the upload part moved, still all; "Upload" renamed to "Submit file" and the text of the file box changed: found; table columns moved: found; "Classroom ID" renamed to "Batch ID": question with the six field names as choices.

Tables are read by their headings, never by column number. The grace time is read as minutes (new page) or as a time (old page).

### 2. Checking the upload template before each run
The address comes from the link "Download reference template" on the page; only an address on vedantu.com is read. Its two heading rows become the heading rows of our CSV. Values are put under their headings by name.

| Change | What happens |
|---|---|
| Same columns, other order | Goes on by itself |
| A heading with another spelling | Question: "Is Test Name the old Test Title?" |
| A new column | Question: leave empty, one of the values that the template allows, type a value, or stop. A column marked * cannot stay empty |
| A column is gone | If it was empty in all our rows: goes on and says so. Otherwise it stops and uses the hand-over |
| The note under a heading has changed (for example another date format) | Shows old and new: same values, or stop |
| The template cannot be read | Stops before the upload and says so |

JMMT tests keep the tag AITS and Exam Integrity Rules? = OFF. For other tests that column stays empty, as now.

### 3. The sheets
The test sheet's columns are already found by heading. New: if a needed heading is missing, the question shows the headings that are there, and the answer is remembered for that sheet.

### 4. The question
The same box as today's questions, on the page and in Telegram; the first answer counts. "Show me" works only on the page; Telegram then says so. No answer means nothing is uploaded.

    V-Tools has changed
    The upload file has a new column: Exam Mode
    V-Tools allows: ONLINE / OFFLINE
    [Leave empty] [ONLINE] [OFFLINE] [Type it] [Stop]

### 5. The memory (Apps Script)
A tab "V-Tools Changes" in the work sheet: date, what changed, before, now, the answer. Both Apps Scripts (Charan and Global) create it, read it and add to it. Deleting a row makes the planner ask again. It is not part of the 30-day clean-up. Buttons in this tab are stored as visible words, never as code.

Once a day, when the V-Tools page is open, the page and the template are compared with the last good state. A difference is reported in Telegram before the next run needs it. No difference, no message.

### 6. When it cannot go on: the hand-over
It stops before Confirm changes, keeps the finished CSV in the work sheet, and shows the steps to upload it by hand. After that, the owner presses "I have uploaded it", and it checks V-Tools and writes the Listing IDs as after a normal run. Telegram gets the same text.

### 7. Safety
- The Confirm changes button is pressed only if its words are exactly "Confirm changes" (or words the owner has approved), the page shows our tests, and the owner has approved this upload. It is pressed once.
- The page must be the review page (its table with the change log says it, then its heading), because the new error page also has a button with the words "Confirm changes".
- Values on the review page that differ from the plan always stop the run. Lines with unknown wording are shown to the owner with the approval question instead of stopping.
- After Confirm, only a fresh search decides whether a test is scheduled. If V-Tools says "some of them may be saved" or gives no answer, it never uploads again by itself.
- Practice ("Test sample") never confirms, as now.

### 8. The new page: what the first step must handle
- Parts: "Select CSV file", "Upload", "Remove"; "Find test schedules" with Classroom ID, From date, To date, Test linked ("Show all" instead of "Show All"), Search; "Test details"; "Review changes" with Change log; "Validation results" with Errors; "Back"; the notice "Changes confirmed successfully!".
- The review table has pages: all pages are read and the count is compared with the tests sent.
- V-Tools takes up to 100 tests in one file: more tests go in several files, each with its own review and approval.

## Order of work (practice version first)
1. Parts 1, 7 and 8: works on the new page.
2. Part 2, then part 5 and part 4, then part 3.
3. Part 6.
4. Tests: imitated old page, new page, and changed pages (moved, renamed, doubled, missing button; new, renamed, missing, reordered column; changed note; missing sheet heading), plus all existing tests.
5. The owner runs "Test sample" on the real V-Tools page: up to the review page, nothing is confirmed.
6. Live only after the owner's yes: both Apps Scripts, the extension, then the Web Store file.

## Calls made by Claude, open to correction
- The answer to a new column counts for all exams of the run, and is remembered. It can be changed by deleting its row in the tab.
- Other users get the same system and answer their own questions in their own work sheet.
- No new permission for the extension, so the Web Store permission answers stay the same. The privacy policy says where the answers are kept.

## Known limits
Reading the list of scheduled tests uses a V-Tools address, not the page. If V-Tools changes that address, the planner stops, says so and uses the hand-over. No system can promise to work through every change; this one promises not to upload on a guess.
