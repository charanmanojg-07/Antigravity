# Privacy policy: Test Scheduling Planner

Last updated: 2 January 2027

Test Scheduling Planner is a Chrome extension that schedules classroom tests in V-Tools from the user's own Google Sheet. It works with Vedantu's V-Tools. It is not an official Vedantu product.

## What the extension uses

| Data | Why | Where it is kept or sent |
|---|---|---|
| Links of your test sheet and work sheet, your centre, chosen days, time and grace time | To know what to schedule and when | In your Chrome. The sheet links and centre are also sent to the planner's Google Apps Script when it works on your sheets |
| Test details: class, class ID, test name, test ID, date, time, subjects | To check, prepare and upload the tests | Your own Google Sheets and V-Tools, and Telegram if you connect it |
| Telegram bot token, your Telegram ID and first name (optional) | To send questions and reports to you, and to accept answers only from you | In your Chrome. The token is sent only to Telegram |
| Messages sent to your bot (optional) | To read your approval, the times you choose and your answers to questions | Read from Telegram. The times you choose and your answers about changes in V-Tools are kept in your work sheet. Other messages are not stored |
| Your answers about changes in V-Tools or in your sheet, for example the new name of a column | So that the same question is not asked again | In the tab V-Tools Changes of your work sheet. Delete a row there and the planner asks again |

The extension does not read your browsing history, location, health or payment data. It uses your existing Google and V-Tools sign-ins and never sees your passwords.

## Google Sheets

A Google Apps Script does the work in your sheets. It runs with your own Google account after you allow it. Google's permission covers all your spreadsheets, but the script opens only the sheets you give it and the work sheet it makes for you. It reads the test sheet and writes only to the work sheet. In the work sheet it deletes its own log rows and upload tabs when their exam is more than 30 days ago.

Google keeps technical records of script runs. They can contain the time, errors, the number of tests and class names. The developer may be able to see them and uses them only to find faults.

## Sharing

Data goes only to the services needed for scheduling: Google, V-Tools and, if you connect it, Telegram. Data is not sold, not used for advertising, and not used to decide on credit or loans. The developer does not receive a copy of your sheets or your bot token.

The use of information received from Google APIs, and of all user data, follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Your choices

- Disconnect Telegram on the extension's settings page. This removes the bot token from your Chrome.
- Remove the extension. This removes all its settings from your Chrome. Your Google Sheets stay with you.
- Take back the Google permission at https://myaccount.google.com/connections.

## Changes and contact

If the use of data changes, this page is updated and users are told in the extension before the change applies. For questions, use the contact address on the extension's Chrome Web Store page.
