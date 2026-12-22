/**
 * Telegram approval flow.
 *
 * 1. Charan tells the bot who sent an admission form and when, e.g. "Kiran 12:00".
 * 2. The brain finds that email in Gmail (sender name, a 20-minute window, a PDF attached),
 *    processes the form, and sends Charan a summary with the script link.
 * 3. Charan replies "approve 100001 21 Dec 4:30pm" (or "reject 100001").
 * 4. On approval, the brain creates an open Google Meet and sends a Calendar invite
 *    to whoever emailed the form.
 *
 * Only messages from the linked Telegram chat are read. Everything else is ignored.
 */

const TZ = 'Asia/Kolkata';

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

// ---------------------------------------------------------------- setup (menu items)

function setTelegramToken() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt(
    'Telegram bot token',
    "Paste the token BotFather gave you. It is saved in this script's properties, never in the sheet.",
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty('TELEGRAM_BOT_TOKEN', res.getResponseText().trim());
  ui.alert('Saved. Now send any message to your bot in Telegram, then choose Link my Telegram chat.');
}

function linkTelegramChat() {
  const ui = SpreadsheetApp.getUi();
  const updates = (tg_('getUpdates', {}).result || []).filter(u => u.message);
  if (!updates.length) {
    ui.alert('No message found. Send any message to your bot in Telegram first, then try again.');
    return;
  }
  const last = updates[updates.length - 1];
  const props = PropertiesService.getScriptProperties();
  props.setProperty('TELEGRAM_CHAT_ID', String(last.message.chat.id));
  props.setProperty('TELEGRAM_OFFSET', String(last.update_id + 1));
  tgSend_('Connected. Only this chat can control the Admission Brain.');
  ui.alert(`Linked to the Telegram chat of ${last.message.chat.first_name || 'you'}.`);
}

function startTelegramPolling() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'pollTelegram')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pollTelegram').timeBased().everyMinutes(1).create();
  SpreadsheetApp.getUi().alert('Listening. The brain checks Telegram every minute.');
}

// ---------------------------------------------------------------- Telegram

function tg_(method, payload) {
  const token = prop_('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('No Telegram bot token. Use Admission Brain > Set Telegram bot token.');
  const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  return JSON.parse(res.getContentText());
}

function tgSend_(text) {
  tg_('sendMessage', { chat_id: prop_('TELEGRAM_CHAT_ID'), text: text.slice(0, 4000), disable_web_page_preview: true });
}

// Runs every minute from a trigger.
function pollTelegram() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the previous run is still working
  try {
    const props = PropertiesService.getScriptProperties();
    const chatId = props.getProperty('TELEGRAM_CHAT_ID');
    const offset = Number(props.getProperty('TELEGRAM_OFFSET') || 0);
    let busy = false; // after a button's job (it can take a minute), the rest waits for the next run
    (tg_('getUpdates', { offset, timeout: 0 }).result || []).forEach(u => {
      if (busy) return;
      props.setProperty('TELEGRAM_OFFSET', String(u.update_id + 1));
      const q = u.callback_query; // a tap on a button under one of the bot's messages
      if (q) {
        if (!q.message || String(q.message.chat.id) !== chatId) return;
        tg_('answerCallbackQuery', { callback_query_id: q.id });
        tg_('editMessageReplyMarkup', { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } });
        try {
          busy = true;
          handleButton_(q.data);
        } catch (e) {
          tgSend_('Something went wrong: ' + e.message);
        }
        return;
      }
      const m = u.message;
      if (!m || !m.text || String(m.chat.id) !== chatId) return;
      try {
        handleCommand_(m.text);
      } catch (e) {
        tgSend_('Something went wrong: ' + e.message);
      }
    });
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- understanding Charan's message

function parseCommand_(text) {
  const now = Utilities.formatDate(new Date(), TZ, "EEEE d MMMM yyyy, HH:mm");
  const prompt = `It is now ${now} (India time). Charan sent this message to his admission bot:
"${text}"
Return ONLY JSON:
{"action": "find" or "approve" or "reschedule" or "invite" or "remove" or "cancel" or "reject" or "status" or "help",
 "counselor": "",
 "received_at": "",
 "form_no": "",
 "student": "",
 "meet_at": "", "people": []}
"find": he says an admission form email came from a counselor at a time. Put the counselor's name in "counselor" and the date and time in "received_at" (ISO 8601 with +05:30; today if no date is given).
"approve": he approves a form and gives the meeting date and time. Put it in "meet_at" (ISO 8601 with +05:30).
"reject": he rejects a form. "reschedule": he moves an already booked Meet to a new time (e.g. "can we reschedule Asha for 3 pm"); put the new time in "meet_at" (ISO 8601 with +05:30), or only "HH:mm" if he gives no date, and the name he calls the meeting by (the student, or whoever sent the form, e.g. "Charan Manoj meeting") in "student". "invite": he asks to add someone to a booked Meet; put each person he names without an email address (e.g. "Ravi") in "people", and the name he calls the meeting by in "student" the same way (e.g. "add Ravi to Asha meet": people ["Ravi"], student "Asha").
"cancel": he cancels a booked Meet (e.g. "cancel Asha's meeting"); put the name he calls the meeting by in "student". "remove": he takes someone off a booked Meet without cancelling it (e.g. "remove Ravi from Asha meet"); put each person he names without an email address in "people" and the meeting name in "student". "status": he asks what is pending.
"help": anything else.
Put a form number in "form_no" if he mentions one.`;
  return ai_(prompt, true);
}

function handleCommand_(text) {
  const first = text.trim().toLowerCase().split(' ')[0].replace(/[^a-z]/g, '');
  if (['hi', 'hii', 'hiii', 'hello', 'hey'].indexOf(first) >= 0) return askToCheck_();
  if (['check', 'scan'].indexOf(first) >= 0) return scanInbox_();
  const waiting = prop_('WAITING_MEET_TIME'); // Charan tapped Approve and this message is the Meet time
  const moving = prop_('WAITING_NEW_TIME'); // Charan tapped Reschedule and this message is the new time
  if (moving) {
    PropertiesService.getScriptProperties().deleteProperty('WAITING_NEW_TIME');
    text = 'reschedule ' + moving + ' to ' + text;
  } else if (waiting) {
    PropertiesService.getScriptProperties().deleteProperty('WAITING_MEET_TIME');
    text = 'approve ' + waiting + ' ' + text;
  }
  const c = parseCommand_(text);
  const emails = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []; // more people to invite to the Meet
  if (c.action === 'find') return findAndProcess_(c.counselor, c.received_at);
  if (c.action === 'approve') return approve_(c.form_no, c.meet_at, emails);
  if (c.action === 'reschedule') return reschedule_(c.form_no, c.meet_at, c.student, emails);
  if (c.action === 'invite') return addGuests_(c.form_no, c.student, emails, c.people);
  if (c.action === 'cancel') return askCancel_(c.form_no, c.student);
  if (c.action === 'remove') return removeGuests_(c.form_no, c.student, emails, c.people);
  if (c.action === 'reject') return reject_(c.form_no);
  if (c.action === 'status') return status_();
  askToCheck_();
}

// ---------------------------------------------------------------- finding the form email

function findAdmissionEmails_(counselor, receivedAt, windowMinutes) {
  const start = new Date(new Date(receivedAt).getTime() - 5 * 60000);
  const end = new Date(new Date(receivedAt).getTime() + windowMinutes * 60000);
  const query = `from:(${counselor}) has:attachment filename:pdf ` +
    `after:${Math.floor(start.getTime() / 1000)} before:${Math.floor(end.getTime() / 1000)}`;
  const found = [];
  GmailApp.search(query, 0, 20).forEach(thread => thread.getMessages().forEach(msg => {
    const at = msg.getDate();
    if (at < start || at > end) return;
    if (msg.getFrom().toLowerCase().indexOf(counselor.toLowerCase()) < 0) return;
    const pdf = msg.getAttachments().find(a => a.getContentType() === 'application/pdf');
    if (pdf) found.push({ msg, pdf });
  }));
  return found;
}

function senderParts_(from) {
  const m = from.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/);
  return m ? { name: m[1].trim(), email: m[2].trim() } : { name: from, email: from.trim() };
}

function findAndProcess_(counselor, receivedAt) {
  const s = settings_();
  if (!counselor || !receivedAt) return tgSend_('Tell me the counselor name and the time, e.g. "Kiran 12:00".');
  const windowMinutes = Number(s.EMAIL_WINDOW_MINUTES) || 20;
  const when = Utilities.formatDate(new Date(receivedAt), TZ, 'd MMM, HH:mm');

  const found = findAdmissionEmails_(counselor, receivedAt, windowMinutes);
  if (!found.length) {
    return tgSend_(`No email from "${counselor}" with a PDF between ${when} and ${windowMinutes} minutes after. Check the name or the time.`);
  }
  if (found.length > 1) {
    const list = found.map(f => `• ${f.msg.getFrom()} at ${Utilities.formatDate(f.msg.getDate(), TZ, 'HH:mm')}: ${f.msg.getSubject()}`).join('\n');
    return tgSend_(`I found ${found.length} emails. Send me a narrower time:\n${list}`);
  }

  const { msg, pdf } = found[0];
  const already = rowsOf_(TAB.forms).find(r => r[FORM_COL.emailId] === msg.getId());
  if (already) return tgSend_(`That email was already processed (form ${already[FORM_COL.formNo]}, ${already[FORM_COL.status]}).`);

  processEmail_(msg, pdf, s, true);
}

// Saves one email's PDF to Drive, reads the form, records it and sends Charan the summary.
function processEmail_(msg, att, s, announce) {
  if (announce) tgSend_(`Found it: ${msg.getFrom()}, "${msg.getSubject()}". Reading the form now…`);
  const file = formsRoot_(s).createFile(att.copyBlob());
  const r = processForm_(file, s);
  const sender = senderParts_(msg.getFrom());
  recordForm_(r, file.getId(), 'Awaiting approval', sender.name, sender.email, msg.getId());

  const d = r.d;
  tgSend_(
    `Form ${d.form_no}: ${d.student_name}\n` +
    `${d.course_name}\n` +
    `${d.payment_mode}, final fee ₹${inr_(d.vedantu_total + d.partner_total)}\n` +
    `From: ${sender.name} <${sender.email}>\n` +
    `Checks: ${r.issues.length ? '\n- ' + r.issues.join('\n- ') : 'all OK'}\n` +
    `Script: ${r.url}\nDrive folder: ${r.folderUrl}`
  );
  askApproval_(d.form_no);
}

// ---------------------------------------------------------------- checking the inbox on "hi"

// "hi": asks whether to check the mail. No email is read and no AI is used until Charan taps Check.
function askToCheck_() {
  buttons_('Hi Charan! Shall I check your mail for new admission forms?', [
    { text: '✅ Check the mails', callback_data: 'check' },
    { text: "❌ Don't check", callback_data: 'skip' },
  ]);
}

// After a form is read: Approve (the bot then asks for the Meet time) or Don't approve (rejects it).
function askApproval_(formNo) {
  buttons_('Approve form ' + formNo + ' for the verification call?', [
    { text: '✅ Approve', callback_data: 'ok:' + formNo },
    { text: "❌ Don't approve", callback_data: 'no:' + formNo },
  ]);
}

// Sends a message with one row of buttons under it.
function buttons_(text, row) {
  tg_('sendMessage', { chat_id: prop_('TELEGRAM_CHAT_ID'), text, reply_markup: { inline_keyboard: [row] } });
}

// Button taps. check/skip: the hi question. read/drop: a form found in the mail
// (read:<email id>:<which PDF>). ok/no: approving a form after it has been read (ok:<form no>).
function handleButton_(data) {
  const [action, id, n] = data.split(':');
  if (action === 'check') return scanInbox_();
  if (action === 'skip') return tgSend_("Okay, I won't check the mails.");
  if (action === 'read') {
    const msg = GmailApp.getMessageById(id);
    const pdf = msg.getAttachments().filter(a => a.getContentType() === 'application/pdf')[Number(n) || 0];
    markChecked_([id]);
    return processEmail_(msg, pdf, settings_());
  }
  if (action === 'drop') {
    markChecked_([id]);
    return tgSend_('Okay, not approved. I will leave that form.');
  }
  if (action === 'ok') {
    PropertiesService.getScriptProperties().setProperty('WAITING_MEET_TIME', id);
    return tgSend_('Approved. When should the Meet be for form ' + id + '? Reply with the date and time, e.g. 22 Dec 4:30pm. Add an email address to invite someone else too.');
  }
  if (action === 'move') {
    PropertiesService.getScriptProperties().setProperty('WAITING_NEW_TIME', id);
    return tgSend_('What is the new date and time for the Meet of form ' + id + '? e.g. 23 Dec 5:00pm');
  }
  if (action === 'pick') { // a name matched several people and Charan tapped one (pick:<id>:<n>)
    const pick = JSON.parse(prop_('PICK_GUESTS') || '{}');
    const email = pick.id === id ? (pick.list || [])[Number(n)] : '';
    if (!email) return tgSend_('That choice has expired. Send the email address in full.');
    return addGuests_(pick.no, '', [email]);
  }
  if (action === 'none') return tgSend_('Okay, nobody added.');
  if (action === 'cancel') return cancelMeet_(id); // the Yes button under "Cancel the Meet…?"
  if (action === 'keep') return tgSend_('Okay, the Meet stays as it is.');
  if (action === 'no') return reject_(id);
}

// Reads the text inside a PDF with Google Drive's own text reader (OCR: free, no AI, works on
// scanned forms). It makes a temporary Google Doc and deletes it straight after.
function pdfText_(att) {
  const doc = Drive.Files.create({ name: 'Admission Brain temp', mimeType: MimeType.GOOGLE_DOCS }, att.copyBlob(), { ocrLanguage: 'en' });
  try {
    return DocumentApp.openById(doc.id).getBody().getText();
  } finally {
    Drive.Files.remove(doc.id);
  }
}

// Says whether a PDF is an admission form, from the text inside it (or from its file name if
// the text can't be read), and picks out the student's name and form number when it can.
function formCheck_(att) {
  let text = '';
  try {
    text = pdfText_(att);
  } catch (e) {
    // fall back to the file name
  }
  const t = text.toLowerCase();
  const isForm = text
    ? (t.indexOf('application form') >= 0 || t.indexOf('admission form') >= 0) && t.indexOf('student') >= 0
    : /admission|application/i.test(att.getName());
  const details = text.slice(Math.max(0, t.indexOf('student details')));
  const name = (details.match(/name\s*:\s*([^\n]{2,60})/i) || [])[1] || '';
  const formNo = (text.match(/form no[.:]*\s*(\d{4,})/i) || [])[1] || '';
  return { isForm, read: !!text, name: name.trim(), formNo };
}

// The emails already looked at (the last 300), so they are not opened twice.
function checkedMails_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('CHECKED_MAIL_IDS') || '[]');
}

function markChecked_(ids) {
  const all = checkedMails_().concat(ids).slice(-300);
  PropertiesService.getScriptProperties().setProperty('CHECKED_MAIL_IDS', JSON.stringify(all));
}

// "Check the mails": opens each new email's PDF and looks inside for an admission form (no AI).
// For each form found, Charan gets the student, form number and sender, with Approve / Don't approve.
function scanInbox_() {
  const s = settings_();
  const days = Number(s.SCAN_DAYS) || 2;
  const since = new Date(Date.now() - days * 24 * 3600000);
  const seen = checkedMails_().concat(rowsOf_(TAB.forms).map(r => r[FORM_COL.emailId]));

  const mails = [];
  GmailApp.search('has:attachment filename:pdf -from:me newer_than:' + days + 'd', 0, 50).forEach(thread => thread.getMessages().forEach(msg => {
    if (msg.getDate() < since || seen.indexOf(msg.getId()) >= 0) return;
    const files = msg.getAttachments().filter(a => a.getContentType() === 'application/pdf');
    if (files.length) mails.push({ msg, files });
  }));
  if (!mails.length) return tgSend_('No new emails with a PDF in the last ' + days + ' days.');

  const started = Date.now();
  const picks = [];
  const others = [];
  let notOpened = 0;
  mails.forEach(m => {
    if (Date.now() - started > 240000) {
      notOpened++;
      return;
    }
    let found = null;
    let read = false;
    m.files.forEach(att => {
      if (found) return;
      const c = formCheck_(att);
      read = read || c.read;
      if (c.isForm) found = { m, file: att, check: c };
    });
    if (found) picks.push(found);
    else others.push({ m, read });
  });
  markChecked_(others.map(o => o.m.msg.getId()));

  if (others.length) {
    tgSend_('Not admission forms (' + others.length + '):\n' + others.slice(0, 10).map(o =>
      '• ' + o.m.msg.getFrom() + ': ' + (o.m.msg.getSubject() || '(no subject)') +
      (o.read ? '' : ' (the PDF could not be opened)')).join('\n'));
  }
  if (!picks.length) tgSend_('No new admission forms found.');

  picks.forEach(x => {
    const sender = senderParts_(x.m.msg.getFrom());
    buttons_('Admission form received\nStudent: ' + (x.check.name || 'name not readable') +
      (x.check.formNo ? '\nForm no: ' + x.check.formNo : '') +
      '\nSent by: ' + sender.name + ' (' + sender.email + ')\nShall I proceed?', [
      { text: '✅ Approve', callback_data: 'read:' + x.m.msg.getId() + ':' + x.m.files.indexOf(x.file) },
      { text: "❌ Don't approve", callback_data: 'drop:' + x.m.msg.getId() },
    ]);
  });
  if (notOpened) tgSend_(notOpened + ' more email(s) not opened yet. Send "hi" again to check them.');
}

// ---------------------------------------------------------------- approving and scheduling

// Returns {row, rowNumber} for the form to act on, or sends a message and returns null.
function pendingForm_(formNo) {
  const rows = rowsOf_(TAB.forms);
  const pending = rows
    .map((row, i) => ({ row, rowNumber: i + 2 }))
    .filter(x => (x.row[FORM_COL.status] === 'Awaiting approval' || x.row[FORM_COL.status] === 'Meet cancelled') && !x.row[FORM_COL.meetLink]); // a row with a Meet link is already booked
  const pick = formNo
    ? pending.filter(x => String(x.row[FORM_COL.formNo]) === String(formNo))
    : pending;
  if (pick.length === 1) return pick[0];
  if (!pick.length) tgSend_(formNo ? `Form ${formNo} is not awaiting approval.` : 'No form is awaiting approval.');
  else tgSend_('More than one form is waiting. Include the form number, e.g. "approve 100001 21 Dec 4:30pm".');
  return null;
}

function setFormCells_(rowNumber, values) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(TAB.forms);
  Object.keys(values).forEach(col => sheet.getRange(rowNumber, FORM_COL[col] + 1).setValue(values[col]));
}

function approve_(formNo, meetAt, emails) {
  const target = pendingForm_(formNo);
  if (!target) return;
  if (!meetAt) return tgSend_('Give me the date and time too, e.g. "approve 100001 21 Dec 4:30pm".');

  const s = settings_();
  const minutes = Number(s.MEET_MINUTES) || 45;
  const start = new Date(meetAt);
  if (isNaN(start.getTime())) return tgSend_('I could not read that date and time. Try e.g. "21 Dec 4:30pm".');
  const end = new Date(start.getTime() + minutes * 60000);
  const row = target.row;
  const no = row[FORM_COL.formNo];

  // Calendar event with a Google Meet link; the invite goes to whoever emailed the form.
  // Who can join without knocking follows Vedantu's Meet settings; the host can set
  // Host controls > Meet access type > Open in the call.
  const event = Calendar.Events.insert(
    {
      summary: `Admission verification: Form ${no} (${row[FORM_COL.student]})`,
      description: `Admission verification call for form ${no}.`,
      start: { dateTime: start.toISOString(), timeZone: TZ },
      end: { dateTime: end.toISOString(), timeZone: TZ },
      attendees: [{ email: row[FORM_COL.senderEmail] }].concat((emails || []).map(e => ({ email: e }))),
      guestsCanInviteOthers: true,
      conferenceData: {
        createRequest: { requestId: Utilities.getUuid(), conferenceSolutionKey: { type: 'hangoutsMeet' } },
      },
    },
    'primary',
    { conferenceDataVersion: 1, sendUpdates: 'all' }
  );
  const link = event.hangoutLink || '(no Meet link: check the Calendar event)';

  const when = Utilities.formatDate(start, TZ, 'EEE d MMM, h:mm a');
  setFormCells_(target.rowNumber, { status: 'Meet scheduled', meetTime: when, meetLink: link });
  buttons_(`Scheduled. Form ${no}, ${when}, ${minutes} minutes.\nInvite sent to ${[row[FORM_COL.senderEmail]].concat(emails || []).join(', ')}.\n${link}`, [{ text: '🔁 Reschedule', callback_data: 'move:' + no }]);
}

// The booked Meet for a form number or a student's name: its Forms row and its Calendar event.
function bookedMeet_(formNo, student) {
  const key = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, ''); // "Charan Manoj" = "charanmanoj"
  const who = key(student);
  const booked = rowsOf_(TAB.forms).map((row, i) => ({ row, rowNumber: i + 2 }))
    // Booked = status "Meet scheduled", or a Meet link on the row (so a wrong status can't hide a booked Meet).
    .filter(x => (x.row[FORM_COL.status] === 'Meet scheduled' || (x.row[FORM_COL.meetLink] && x.row[FORM_COL.status] !== 'Rejected')) &&
      (!formNo || String(x.row[FORM_COL.formNo]) === String(formNo)) &&
      // The name may be the student's, the sender's, or the sender's email name.
      (who.length < 3 || [x.row[FORM_COL.student], x.row[FORM_COL.senderName], String(x.row[FORM_COL.senderEmail]).split('@')[0]]
        .map(key).some(n => n.length >= 3 && (n.indexOf(who) >= 0 || who.indexOf(n) >= 0))));
  if (booked.length !== 1) {
    tgSend_(booked.length ? 'More than one Meet is booked. Include the form number, e.g. "reschedule 100001 to 23 Dec 5pm".' : 'No Meet is booked' + (formNo ? ' for form ' + formNo : '') + (who ? ' for ' + student : '') + '.');
    return null;
  }
  const target = booked[0];
  const no = target.row[FORM_COL.formNo];
  const title = 'Admission verification: Form ' + no + ' (';
  const event = (Calendar.Events.list('primary', { q: 'Admission verification Form ' + no, maxResults: 50 }).items || [])
    .filter(e => e.status !== 'cancelled' && String(e.summary || '').indexOf(title) === 0).pop();
  if (!event) {
    tgSend_('I could not find the Calendar event for form ' + no + '. Change it in Google Calendar instead.');
    return null;
  }
  return { target, no, event };
}

// The event's guests plus any new email addresses (undefined when there are none, so a patch leaves them as they are).
function guests_(event, emails) {
  if (!emails || !emails.length) return undefined;
  const all = (event.attendees || []).slice();
  emails.forEach(e => { if (!all.some(a => String(a.email).toLowerCase() === e.toLowerCase())) all.push({ email: e }); });
  return all;
}

// Moves a booked Meet to a new time: the Reschedule button, "reschedule 100001 to 23 Dec 5pm" or
// "can we reschedule Asha for 3 pm" (a time with no date keeps the booked day).
// The same Calendar event is moved, so the Meet link stays the same and Google emails the new time.
// Email addresses in the message are invited too.
function reschedule_(formNo, meetAt, student, emails) {
  const found = bookedMeet_(formNo, student);
  if (!found) return;
  const { target, no, event } = found;
  const raw = String(meetAt || '').trim();
  const time = raw.length <= 5 && raw.match(/^(\d{1,2}):(\d{2})/);
  if (time) meetAt = Utilities.formatDate(new Date(event.start.dateTime), TZ, 'yyyy-MM-dd') + 'T' + ('0' + time[1]).slice(-2) + ':' + time[2] + ':00+05:30';
  const start = new Date(meetAt);
  if (!meetAt || isNaN(start.getTime())) return tgSend_('I could not read the new date and time. Try e.g. "23 Dec 5:00pm".');
  const minutes = Number(settings_().MEET_MINUTES) || 45;
  const end = new Date(start.getTime() + minutes * 60000);
  Calendar.Events.patch(Object.assign({ start: { dateTime: start.toISOString(), timeZone: TZ }, end: { dateTime: end.toISOString(), timeZone: TZ } }, emails && emails.length ? { attendees: guests_(event, emails) } : {}), // no new emails: leave the guest list alone
    'primary', event.id, { sendUpdates: 'all' });
  const when = Utilities.formatDate(start, TZ, 'EEE d MMM, h:mm a');
  setFormCells_(target.rowNumber, { meetTime: when });
  buttons_('Rescheduled. Form ' + no + ' is now on ' + when + ', ' + minutes + ' minutes.\nGoogle has emailed the new time to ' + [target.row[FORM_COL.senderEmail]].concat(emails || []).join(', ') + '. The Meet link stays the same:\n' + target.row[FORM_COL.meetLink],
    [{ text: '🔁 Reschedule', callback_data: 'move:' + no }]);
}

// "cancel Asha's meeting": asks first with buttons, because Google emails every guest that the Meet is cancelled.
function askCancel_(formNo, student) {
  const found = bookedMeet_(formNo, student);
  if (!found) return;
  const guests = (found.event.attendees || []).filter(a => !a.self).map(a => a.email);
  buttons_('Cancel the Meet for form ' + found.no + ' (' + when_(found.event) + ')? Google will email ' + (guests.join(', ') || 'the guests') + ' that it is cancelled.',
    [{ text: 'Yes, cancel it', callback_data: 'cancel:' + found.no }, { text: 'Keep it', callback_data: 'keep' }]);
}

// The Yes button: deletes the Calendar event (Google emails the guests) and frees the form, so it can be approved for a new Meet later.
function cancelMeet_(formNo) {
  const found = bookedMeet_(formNo, '');
  if (!found) return;
  Calendar.Events.remove('primary', found.event.id, { sendUpdates: 'all' });
  setFormCells_(found.target.rowNumber, { status: 'Meet cancelled', meetTime: '', meetLink: '' });
  tgSend_('Cancelled the Meet for form ' + found.no + ' (' + when_(found.event) + '). Google has emailed the guests. To book it again: "approve ' + found.no + ' 23 Dec 4pm".');
}

// "remove Ravi from Asha's meet": takes people off a booked Meet without cancelling it. Names are matched against
// the Meet's own guest list (not the mail). Google emails them that they are no longer invited.
function removeGuests_(formNo, student, emails, people) {
  const key = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const names = (people || []).map(p => String(p).trim()).filter(p => p && p.indexOf('@') < 0);
  if (!emails.length && !names.length) return tgSend_('Who should I remove? e.g. "remove Ravi from Asha\'s meet".');
  const found = bookedMeet_(formNo, student);
  if (!found) return;
  const guests = (found.event.attendees || []).filter(a => !a.self && !a.organizer);
  const out = [];
  const notes = [];
  emails.forEach(e => {
    const g = guests.find(a => String(a.email).toLowerCase() === e.toLowerCase());
    if (g) out.push(g.email);
    else notes.push(e + ' is not on this Meet.');
  });
  names.forEach(n => {
    const want = key(n);
    const hits = want.length < 3 ? [] : guests.filter(a => key(a.displayName).indexOf(want) >= 0 || key(String(a.email).split('@')[0]).indexOf(want) >= 0);
    if (!hits.length) notes.push('Nobody called "' + n + '" is on this Meet.');
    else if (hits.length > 1) notes.push('More than one guest matches "' + n + '": ' + hits.map(a => a.email).join(', ') + '. Send the full email address.');
    else out.push(hits[0].email);
  });
  const gone = out.map(e => e.toLowerCase()).filter((e, i, a) => a.indexOf(e) === i);
  if (gone.length) {
    Calendar.Events.patch({ attendees: (found.event.attendees || []).filter(a => gone.indexOf(String(a.email).toLowerCase()) < 0) }, 'primary', found.event.id, { sendUpdates: 'all' });
    notes.unshift('Removed ' + gone.join(', ') + ' from the Meet for form ' + found.no + ' (' + when_(found.event) + '). Google has emailed them that they are no longer invited.');
  }
  tgSend_(notes.join('\n'));
}

// A Meet's start time for messages, e.g. "Mon 21 Dec, 3:00 PM".
function when_(event) {
  return Utilities.formatDate(new Date(event.start.dateTime), TZ, 'EEE d MMM, h:mm a');
}

// Finds email addresses for a name (e.g. "Ravi") in Charan's mail: people who sent or received his
// emails in the last year whose name or address contains it. No AI. Returns [{ name, email }], most seen first.
function findPeople_(name) {
  const key = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = key(name);
  if (want.length < 3) return [];
  const words = String(name).replace(/[^A-Za-z0-9. ]/g, ' ').trim();
  const seen = {};
  GmailApp.search('{from:(' + words + ') to:(' + words + ') cc:(' + words + ')} newer_than:365d', 0, 30).forEach(thread => thread.getMessages().forEach(msg => {
    const list = [msg.getFrom(), msg.getTo(), msg.getCc()].join(', ');
    const re = /("[^"]*"|[^,<>"]*)\s*<([^<>\s]+@[^<>\s]+)>|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
    let m;
    while ((m = re.exec(list))) {
      const email = (m[2] || m[3]).toLowerCase();
      const who = (m[1] || '').replace(/"/g, '').trim();
      if (/no-?reply|notification|mailer-daemon/.test(email)) continue;
      if (key(who).indexOf(want) < 0 && key(email.split('@')[0]).indexOf(want) < 0) continue;
      seen[email] = seen[email] || { name: who, email, count: 0 };
      seen[email].count++;
      if (!seen[email].name) seen[email].name = who;
    }
  }));
  return Object.keys(seen).map(e => seen[e]).sort((a, b) => b.count - a.count).slice(0, 5);
}

// Invites more people to a booked Meet: "add priya@example.com to Asha's meet", or by name: "add Ravi to
// Asha's meet" (the address is looked up in Charan's mail; if more than one fits he picks with a button).
// Google emails them the invite.
function addGuests_(formNo, student, emails, people) {
  const names = (people || []).map(p => String(p).trim()).filter(p => p && p.indexOf('@') < 0);
  if (!emails.length && !names.length) return tgSend_('Who should I invite? e.g. "add Ravi to Asha\'s meet" or "add priya@example.com to form 100001".');
  const found = bookedMeet_(formNo, student);
  if (!found) return;
  const unsure = [];
  names.forEach(name => {
    const hits = findPeople_(name);
    if (hits.length === 1) emails.push(hits[0].email);
    else unsure.push({ name, hits });
  });
  // Someone already on the Meet is not invited again; the reply says so instead of "Invited".
  const have = (found.event.attendees || []).map(a => String(a.email).toLowerCase());
  const asked = emails.map(e => e.toLowerCase()).filter((e, i, a) => a.indexOf(e) === i);
  const already = asked.filter(e => have.indexOf(e) >= 0);
  const fresh = asked.filter(e => have.indexOf(e) < 0);
  const meet = ' the Meet for form ' + found.no + ' (' + Utilities.formatDate(new Date(found.event.start.dateTime), TZ, 'EEE d MMM, h:mm a') + ')'; // the event's own time (the sheet cell can come back as a raw date)
  if (already.length) tgSend_(already.join(', ') + (already.length > 1 ? ' are' : ' is') + ' already on' + meet + '. Nothing sent again.');
  if (fresh.length) {
    Calendar.Events.patch({ attendees: guests_(found.event, fresh) }, 'primary', found.event.id, { sendUpdates: 'all' });
    tgSend_('Invited ' + fresh.join(', ') + ' to' + meet + '.\n' + found.target.row[FORM_COL.meetLink]);
  }
  // The choices behind the pick buttons (pick:<id>:<n>). Only the latest set counts, so an old button can't invite the wrong person.
  const pick = { id: Date.now().toString(36), no: found.no, list: [] };
  unsure.forEach(u => {
    if (!u.hits.length) return tgSend_('I could not find an email address for "' + u.name + '" in your mails. Send it in full, e.g. "add ravi@example.com to form ' + found.no + '".');
    const rows = u.hits.map(h => {
      pick.list.push(h.email);
      return [{ text: (h.name ? h.name + ' <' + h.email + '>' : h.email).slice(0, 60), callback_data: 'pick:' + pick.id + ':' + (pick.list.length - 1) }];
    });
    rows.push([{ text: '✖ None of these', callback_data: 'none' }]);
    tg_('sendMessage', { chat_id: prop_('TELEGRAM_CHAT_ID'), text: 'Which "' + u.name + '" should I invite to the Meet for form ' + found.no + '?', reply_markup: { inline_keyboard: rows } });
  });
  if (pick.list.length) PropertiesService.getScriptProperties().setProperty('PICK_GUESTS', JSON.stringify(pick));
}

function reject_(formNo) {
  const target = pendingForm_(formNo);
  if (!target) return;
  setFormCells_(target.rowNumber, { status: 'Rejected' });
  tgSend_(`Form ${target.row[FORM_COL.formNo]} rejected. No Meet was sent.`);
}

function status_() {
  const pending = rowsOf_(TAB.forms).filter(r => r[FORM_COL.status] === 'Awaiting approval');
  tgSend_(pending.length
    ? 'Awaiting approval:\n' + pending.map(r => `• ${r[FORM_COL.formNo]}: ${r[FORM_COL.student]} (from ${r[FORM_COL.senderName]})`).join('\n')
    : 'Nothing is awaiting approval.');
}
