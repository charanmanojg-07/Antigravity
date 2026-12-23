# Test Scheduling Planner: how to install it

For anyone who schedules tests in V-Tools. It takes about five minutes, once.

**You need:** Google Chrome, a Google account that can open your test sheet, a V-Tools login, and the link of the sheet with your test details.

## 1. Install
1. Right-click the zip file and choose **Extract All**.
2. Open the folder and double-click **Install**. If Windows warns, choose **More info**, then **Run anyway**.
3. A page opens in Chrome with the last steps: open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked** and paste the folder shown there.

The page **Sheets and centre** then opens by itself.
Chrome does not let a folder add an extension without these clicks.

## 2. Test sheet
Paste the link of the sheet with the test details and press **Connect**.
The first time, press **Allow Google**, choose the account that can open your test sheet, press Allow, come back and press **Connect** again.
With an account outside vedantu.com, Google first warns that it has not checked the app.
The planner only reads this sheet. It finds the columns by their headings, wherever they are.

## 3. Your centre
The centre names from your sheet appear in a list. Choose yours.

## 4. Work sheet
Paste the link of an empty sheet, or leave it empty and the planner makes one for you.
It makes the tabs Upload Plan, Test Log and Sample Tests, and a CSV tab when Listing IDs are written. Tabs that already exist are used, not made again.

## 5. Save
Press **Save as my centre**. This centre is now your default. You can change it later.

## 6. Telegram (if you want to approve from your phone)
Make your own bot with BotFather, paste its token on the same page and send the bot the code that is shown.

## Every day
Open the V-Tools bulk test scheduling page, sign in, and press the round logo at the bottom right. Choose an option, then press **Start**. **Back** returns to the menu.
Press **Test sample** first: it shows every step and changes nothing in V-Tools. **Test schedule** does the real work and always asks you before anything is confirmed. There, and in **Automation**, you also choose the **Joining Grace Time**: 30 or 180 minutes. Tests that are already scheduled keep theirs. Before it schedules, it asks for the start time of the morning and afternoon exams, on the page and in your Telegram; the first Confirm counts. **Check test scheduling** only checks and never uploads.

## Headings the test sheet must have
Center Name, Classroom Name, Classroom ID, Curriculum, Test Name, Test Date, Time, Test Link.
Also used when they are there: Day, Physics, Chemistry, Math, Botany/Biology, Zoology.
The headings can be in any column, in one of the first 20 rows. An Excel file (.xlsx) must first be saved as a Google Sheet.
