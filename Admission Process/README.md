# Admission Process (APTS)

Prepares the admission verification call with a parent. The owner approves every form and meeting in Telegram.

**This is a cleaned copy.** The working project is on the owner's laptop in `Vedantu Admission Process System`. Names, form numbers and email addresses in the code examples are made up. Never add real forms, call scripts, or student or parent details here.

## Files

- `VERIFICATION_CALL_SOP.md`: how each step of the call is explained.
- `APTS_VERIFICATION_CHECKLIST.md`: what the call must cover, with weights. Total 100.
- `apps-script/Code.gs`: reads the form, builds the call script, translates it and answers questions.
- `apps-script/Approval.gs`: the Telegram approval flow and the Google Meet bookings.

## How it works

1. The owner sends "hi" to the bot and taps **Check the mails**. The bot lists the admission forms it finds in the work Gmail.
2. The owner taps **Approve**. Gemini reads the form, and the code fills in the numbers and builds the call script in English, Telugu and Hindi.
3. The owner approves the call and gives a date and time. The bot books a Google Meet and invites whoever emailed the form.
4. The owner can reschedule or cancel the Meet, or add and remove guests, by message.

## Rules

- Zone: APTS only (Andhra Pradesh and Telangana).
- The Google Sheet "Vedantu Admission Brain (APTS)" is the source for what is said. Change the sheet, not the code.
- Keys and tokens live only in Script Properties.
- Never state an amount for the exam and lab fee or for caution money.
- Never guess an answer. Use the callback line and log the question in Follow-ups.
- If a parent sincerely asks whether they are talking to an AI, the answer is truthful.
- Edit the laptop copy first, then the live script in the browser, then this copy.

## State on 22-Dec-2026

- Working in Telegram: reading a form, adding a guest, rescheduling and cancelling a Meet.
- Still being built: running the verification call itself.
