# Ticket Assistant

Helps the VLC Adilabad team answer parent tickets in [Ticket Hub](https://ticket-hub.vedantu.com/tickets).

**This is a cleaned copy.** Never add ticket contents or student, parent or staff names here.
Notes from a read-only look at the site on 22 Dec 2026.

## Rules

- Nothing is sent, saved, assigned, resolved or closed without the owner's approval.
- Replies state only facts confirmed by the team. No promises on fees, waivers or footage without the owner's confirmation.
- Child safety, injury and staff-behaviour tickets go to a person senior enough to decide, not to a routine reply.
- No parent phone numbers or emails are kept in this folder.

## How the site works

**List:** tabs are Open, Resolved, Closed, Junk, All. "Show" filters include Assigned to me and Unassigned.
"Hot tickets" are open tickets older than 72 hours.

**A ticket has:**

- Three SLA timers: Assignment, First response, Resolution.
- Tabs: Conversation, History (who did what), Student journey (the student's other tickets).
- Reply box with three modes:
  - **Internal note** - staff only, the student never sees it.
  - **Email** - goes to the parent. Choose From mailbox, optional template, To/CC/BCC.
  - **WhatsApp** - seen as a tab, not opened yet.
- **Call** button in the list. Not tested, as it may start a real call.

**Edit form:**

| Field | Values |
|---|---|
| Status | New, In progress, Waiting on team, Waiting on student, Resolved, Closed, Junk |
| Priority | Low, Medium, High, Critical (changing it can move SLA deadlines) |
| Category (required) | academic, administrative, attendance, behavioral, enrollment, financial, health, refund, technical, In App Feedback, Dropout Risk, and others |
| Query type | Complaint, Request, Spam |

**Watch out:** web-form tickets often arrive with no category and no contact email shown. Category is marked
required in the Edit form, and an email reply needs an address.

## Suggested steps per ticket

1. Read the description, conversation, attachments and Student journey.
2. Check for duplicates from the same parent.
3. Confirm the facts with the right person.
4. Draft the reply, and get approval.
5. Send, set category and status, and add an internal note of what was done.
6. Close only when the parent's question has been answered.

## Current state (22 Dec 2026, evening)

- **Phone widget:** a private Android widget, "Adilabad Tickets", shows the open tickets. Its code is in `phone-widget/widget.js`. The ticket data (`data.json`) stays on the laptop.
- **Automatic check:** the 15-minute check was cancelled on 22 Dec, so the widget no longer updates and there are no new-ticket alerts. It ran only while the Claude app was open on the laptop. To bring it back, ask for it in the ticket chat.
- **Changed in Ticket Hub so far:** 7 tickets were reassigned to the owner, at the owner's request. No reply was sent, and no status was changed.
- Do not read the owner's Gmail for ticket updates (owner's decision).
