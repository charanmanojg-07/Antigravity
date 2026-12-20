/**
 * Adilabad Test Automation (cloud) - standalone Apps Script project.
 * Runs in Google's cloud on time triggers (10:00 and 18:00 IST, Monday-Saturday;
 * Sunday runs are skipped), laptop not needed. Owner: gadarla.charanmanoj@vedantu.com.
 *
 * What it does on every run:
 *   1. Builds the "upcoming tests - next 7 days" digest from Test DUMP 2026
 *      (start time parsing + Adilabad Rules A, B, D; status from Test Log)
 *      and posts it to the Telegram topic "Test Notification & Scheduling".
 *   2. Runs the Listing ID check between Test Log and the generated VLC_Classroom_* tabs,
 *      fixes one-sided gaps (an ID present on one side only), and reports anything else.
 *   3. Deletes the Telegram messages it sent more than 30 days ago.
 *
 * What it can NOT do: anything in V-Tools (upload, confirm, Listing ID look-up,
 * Test Cancelled? check). V-Tools needs a browser signed in with "Continue with Google";
 * that step stays with the laptop agent (or a person).
 *
 * Script Properties:
 *   TELEGRAM_BOT_TOKEN  (required, set by the owner in Project Settings - never in code)
 *   TG_CHAT_ID / TG_TOPIC_TESTS / TG_TOPIC_AUTH  (optional overrides of CONFIG)
 *   GCHAT_WEBHOOK_TESTS (optional, Google Chat incoming-webhook URL; same text is posted there too)
 *   GCHAT_WEBHOOK_AUTH  (optional, Google Chat webhook for Google access/sign-in alerts; Telegram topic 6)
 *
 * Setup once: set TELEGRAM_BOT_TOKEN, run previewDigest() (authorise), run sendDigestNow(),
 * then run installTriggers().
 * No template literals on purpose (keeps the file easy to paste into the editor).
 */

var CONFIG = {
  SHEET_ID: '1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94',
  DUMP_TAB: 'Test DUMP 2026',
  LOG_TAB: 'Test Log',
  TZ: 'Asia/Kolkata',
  DIGEST_DAYS: 7,
  DUE_SOON_DAYS: 2,
  RETENTION_DAYS: 30,
  CHAT_ID: '-1005686006030',
  TOPIC_TESTS: 4,
  TOPIC_AUTH: 6,
  PLANNER_URL: 'https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit',
  VTOOLS_URL: 'https://tools.vedantu.com/tools/classroom-bulk-test-scheduling'
};

// DUMP 0-based columns (v4.5 spec)
var COL = { CLASS_NAME: 2, CLASS_ID: 3, CURRICULUM: 4, TEST_NAME: 7, TEST_DATE: 10, TIME: 12, TEST_LINK: 27 };

var ICON = { OK: '\u2705', PEND: '\u23F3', WARN: '\u26A0\uFE0F', CAL: '\uD83D\uDCC5', BELL: '\uD83D\uDD14', SEARCH: '\uD83D\uDD0E', DOT: '\u00B7', DASH: '\u2014' };
var HEX24 = /^[0-9a-f]{24}$/;
var TAB_RE = /^VLC_Classroom_(\d{2})-(\d{2})-(\d{4})_to_(\d{2})-(\d{2})-(\d{4})_(\d{2})-(\d{2})-(\d{4})$/;

/* ------------------------------------------------------------------ entry points */

function runMorning() { runScheduled_('Morning'); }
function runEvening() { runScheduled_('Evening'); }

/** Build the digest and log it - sends nothing. Use this first to authorise and to compare. */
function previewDigest() {
  var res = buildDigest_();
  var check = checkListingIds_(false);
  Logger.log(res.text + '\n\n' + checkSummaryLine_(check));
  Logger.log('Listing ID check problems: ' + JSON.stringify(check.fails));
}

/** Send the digest right now (manual test). */
function sendDigestNow() { runScheduled_('Manual'); }

/** Create the two daily triggers (10:00 and 18:00 IST); removes old copies first. */
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'runMorning' || f === 'runEvening') { ScriptApp.deleteTrigger(t); }
  });
  ScriptApp.newTrigger('runMorning').timeBased().atHour(10).nearMinute(0).everyDays(1).inTimezone(CONFIG.TZ).create();
  ScriptApp.newTrigger('runEvening').timeBased().atHour(18).nearMinute(0).everyDays(1).inTimezone(CONFIG.TZ).create();
  Logger.log('Triggers installed: runMorning 10:00, runEvening 18:00 (' + CONFIG.TZ + ')');
}

/* ------------------------------------------------------------------ main run */

function runScheduled_(label) {
  // No scheduled runs on Sunday (owner's rule, 20-Dec-2026). Manual runs still work.
  if (Utilities.formatDate(new Date(), CONFIG.TZ, 'EEE') === 'Sun') { Logger.log('Sunday - scheduled run skipped.'); return; }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) { Logger.log('Another run is in progress - skipped.'); return; }
  try {
    var check = checkListingIds_(true);           // fix one-sided gaps first, so the digest sees them
    var res = buildDigest_();
    var text = res.text + '\n\n' + checkSummaryLine_(check);
    if (check.fails.length) {
      text += '\n' + check.fails.slice(0, 10).map(function (f) { return ICON.WARN + ' ' + f; }).join('\n');
      if (check.fails.length > 10) { text += '\n...and ' + (check.fails.length - 10) + ' more'; }
    }
    if (res.count > 0 || check.fails.length > 0) {
      tgSend_(topicTests_(), text, [[
        { text: '\uD83D\uDCCA Test Planner', url: CONFIG.PLANNER_URL },
        { text: '\uD83D\uDE80 V-Tools', url: CONFIG.VTOOLS_URL }
      ]]);
      chatSend_(text + '\n\n' + CONFIG.PLANNER_URL);
    } else {
      Logger.log('No tests in the next ' + CONFIG.DIGEST_DAYS + ' days and no Listing ID problems - nothing sent.');
    }
    tgCleanup_();
    Logger.log(label + ' run done. Tests: ' + res.count + ', fixes: ' + check.fixed + ', problems: ' + check.fails.length);
  } catch (e) {
    var msg = String(e && e.message || e);
    var isAuth = /authori[sz]|permission|access denied|do not have access|not have permission|login|sign.?in/i.test(msg);
    var failText = ICON.WARN + ' *Cloud test check failed* (' + label + ')\n' + msg;
    if (isAuth) {
      failText = '\uD83D\uDD10 *Google access problem - cloud test check* (' + label + ')\n' + msg +
        '\nOpen the Apps Script project "Adilabad Test Automation", run previewDigest once and approve Google access again.';
    }
    try { tgSend_(isAuth ? topicAuth_() : topicTests_(), failText, null); } catch (ignore) {}
    chatSend_(failText, isAuth ? 'AUTH' : 'TESTS');
    throw e;
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ digest */

function buildDigest_() {
  var ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  var now = new Date();
  var today = istDateKey_(now);
  var until = addDaysKey_(today, CONFIG.DIGEST_DAYS);
  var dueSoon = addDaysKey_(today, CONFIG.DUE_SOON_DAYS);

  var status = readLogStatus_(ss);
  var dump = ss.getSheetByName(CONFIG.DUMP_TAB);
  var values = dump.getDataRange().getValues();
  var display = dump.getDataRange().getDisplayValues();

  var entries = [];
  for (var r = 1; r < values.length; r++) {
    var name = String(values[r][COL.TEST_NAME] || '').trim();
    var d = values[r][COL.TEST_DATE];
    if (!name || !(d instanceof Date)) { continue; }
    var key = istDateKey_(d);
    if (key < today || key > until) { continue; }

    var timeRaw = String(display[r][COL.TIME] || '').trim();
    var notes = [];
    var check = false;
    var start = timeRaw.split(' - ')[0].trim();
    var m = start.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    var mins;
    if (m) {
      var h = parseInt(m[1], 10) % 12;
      if (/pm/i.test(m[3])) { h += 12; }
      mins = h * 60 + parseInt(m[2], 10);
    } else {
      mins = 9 * 60; check = true;
      notes.push("time cell '" + timeRaw + "' unreadable, treated as 09:00 - fix the sheet");
    }
    var orig = mins;
    var curr = String(values[r][COL.CURRICULUM] || '');
    if (/eklavya/i.test(name) && /neet/i.test(curr) && mins >= 12 * 60 && mins < 17 * 60) {
      mins = 9 * 60; notes.push('moved from ' + fmtMins_(orig) + ', Rule D');
    }
    if (mins === 18 * 60) { mins = 19 * 60; notes.push('moved from 18:00, Rule B'); }

    var testId = extractTestId_(display[r][COL.TEST_LINK]);
    entries.push({
      dateKey: key, date: d, classId: String(values[r][COL.CLASS_ID] || '').trim(),
      cls: shortClass_(String(values[r][COL.CLASS_NAME] || '').trim()), name: name,
      mins: mins, notes: notes, check: check, testIdOk: HEX24.test(testId)
    });
  }

  // Rule A: same classroom + same date, second 09:00 test moves to 14:00 (sheet order)
  var seen9 = {};
  entries.forEach(function (e) {
    if (e.mins !== 9 * 60) { return; }
    var k = e.classId + '|' + e.dateKey;
    if (seen9[k]) { e.mins = 14 * 60; e.notes.push('moved to 14:00, same-time clash'); } else { seen9[k] = true; }
  });

  var nOk = 0, nPend = 0, nChk = 0;
  entries.forEach(function (e) {
    var s = status[e.classId + '|' + e.name.toLowerCase() + '|' + fmtLogDate_(e.date)];
    if (s && s.sched === 'Yes' && HEX24.test(s.listing)) {
      e.icon = ICON.OK;
    } else if (s && s.sched === 'Yes') {
      e.icon = ICON.WARN; e.check = true; e.notes.push('Scheduled but Listing ID missing in Test Log');
    } else {
      e.icon = ICON.PEND;
      if (!e.testIdOk) { e.check = true; e.notes.push('no Test ID in Test Link yet'); }
      if (e.dateKey <= dueSoon) { e.notes.push(ICON.BELL + ' due within ' + CONFIG.DUE_SOON_DAYS + ' days - needs V-Tools upload'); }
    }
    if (e.check && e.icon !== ICON.OK) { e.icon = ICON.WARN; }
    if (e.icon === ICON.OK) { nOk++; } else if (e.icon === ICON.PEND) { nPend++; } else { nChk++; }
    if (e.check && e.icon === ICON.OK) { nChk++; }
  });

  var lines = [];
  lines.push(ICON.CAL + ' *Upcoming tests ' + ICON.DASH + ' next ' + CONFIG.DIGEST_DAYS + ' days*');
  lines.push('_as of ' + Utilities.formatDate(now, CONFIG.TZ, 'EEE dd-MMM HH:mm') + ' IST (cloud)_');
  if (!entries.length) {
    lines.push('No tests in Test DUMP 2026 in this window.');
  } else {
    entries.sort(function (a, b) { return a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : (a.mins - b.mins) || (a.cls < b.cls ? -1 : 1); });
    var lastKey = '';
    entries.forEach(function (e) {
      if (e.dateKey !== lastKey) {
        lines.push('');
        lines.push('*' + Utilities.formatDate(e.date, CONFIG.TZ, 'EEE dd-MMM') + '*');
        lastKey = e.dateKey;
      }
      var line = e.icon + ' ' + e.name + ' ' + ICON.DOT + ' ' + e.cls + ' ' + ICON.DOT + ' ' + fmtMins_(e.mins);
      if (e.notes.length) { line += ' (' + e.notes.join('; ') + ')'; }
      lines.push(line);
    });
    lines.push('');
    lines.push(ICON.OK + ' ' + nOk + ' scheduled ' + ICON.DOT + ' ' + ICON.PEND + ' ' + nPend + ' pending ' + ICON.DOT + ' ' + ICON.WARN + ' ' + nChk + ' to check');
  }
  return { text: lines.join('\n'), count: entries.length };
}

function readLogStatus_(ss) {
  var v = ss.getSheetByName(CONFIG.LOG_TAB).getDataRange().getDisplayValues();
  var map = {};
  for (var i = 1; i < v.length; i++) {
    var key = String(v[i][2]).trim() + '|' + String(v[i][4]).trim().toLowerCase() + '|' + String(v[i][1]).trim();
    map[key] = { sched: String(v[i][7]).trim(), listing: String(v[i][6]).trim().toLowerCase() };
  }
  return map;
}

/* ------------------------------------------------------------------ Listing ID check */

/**
 * Same rules as Verify_Listing_IDs.ps1 (minus the local CSV, which the cloud cannot see):
 *  - Test Log rows (exam today or later) with Scheduled? = Yes need a 24-hex Listing ID.
 *  - Every row of a VLC_Classroom_* tab ending today or later needs a Test Log entry
 *    (same Classroom ID + Test ID); when that entry is Yes, column A must equal its Listing ID.
 * With fix=true, a one-sided gap is filled from the other side.
 */
function checkListingIds_(fix) {
  var ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  var today = istDateKey_(new Date());
  var fails = [], fixed = 0, ok = 0;

  var logSheet = ss.getSheetByName(CONFIG.LOG_TAB);
  var log = logSheet.getDataRange().getDisplayValues();
  var byKey = {};
  for (var i = 1; i < log.length; i++) {
    var exam = parseLogDate_(log[i][1]);
    if (!exam || exam < today) { continue; }
    var e = { row: i + 1, name: String(log[i][4]).trim(), exam: String(log[i][1]).trim(),
              classId: String(log[i][2]).trim(), testId: String(log[i][5]).trim().toLowerCase(),
              listing: String(log[i][6]).trim().toLowerCase(), sched: String(log[i][7]).trim() };
    byKey[e.classId + '|' + e.testId] = e;
    if (e.sched === 'Yes') {
      if (HEX24.test(e.listing)) { ok++; } else { e.needsListing = true; }
    }
  }

  ss.getSheets().forEach(function (sh) {
    var m = sh.getName().match(TAB_RE);
    if (!m) { return; }
    var endKey = m[6] + '-' + m[5] + '-' + m[4];
    if (endKey < today) { return; }
    var last = sh.getLastRow();
    if (last < 3) { return; }
    var rows = sh.getRange(3, 1, last - 2, 11).getDisplayValues();
    rows.forEach(function (r, j) {
      var rowNo = j + 3;
      var classId = String(r[1]).trim(), title = String(r[2]).trim(), testId = String(r[10]).trim().toLowerCase();
      var listing = String(r[0]).trim().toLowerCase();
      if (!testId && !title) { return; }
      var where = sh.getName() + ' row ' + rowNo + ' (' + title + ')';
      if (classId.indexOf(',') >= 0) { return; }
      var e = byKey[classId + '|' + testId];
      if (!e) { fails.push(where + ': no Test Log entry'); return; }
      if (e.sched !== 'Yes') { return; }
      var logOk = HEX24.test(e.listing), tabOk = HEX24.test(listing);
      if (logOk && tabOk && listing === e.listing) { ok++; return; }
      if (logOk && !tabOk) {
        if (fix) { sh.getRange(rowNo, 1).setValue(e.listing); fixed++; } else { fails.push(where + ': Listing ID column A empty'); }
        return;
      }
      if (!logOk && tabOk) {
        if (fix) { logSheet.getRange(e.row, 7).setValue(listing); e.listing = listing; e.needsListing = false; fixed++; }
        else { fails.push('Test Log row ' + e.row + ': Listing ID empty (tab has it)'); }
        return;
      }
      if (logOk && tabOk) { fails.push(where + ': Listing ID differs from Test Log row ' + e.row + ' - check V-Tools'); return; }
      fails.push(where + ': Listing ID missing in tab AND Test Log - look it up in V-Tools');
    });
  });

  Object.keys(byKey).forEach(function (k) {
    var e = byKey[k];
    if (e.sched === 'Yes' && e.needsListing && !HEX24.test(e.listing)) {
      fails.push('Test Log row ' + e.row + ' (' + e.name + ', ' + e.exam + '): Scheduled? = Yes but no Listing ID');
    }
  });
  return { fails: fails, fixed: fixed, ok: ok };
}

function checkSummaryLine_(check) {
  var s = ICON.SEARCH + ' Listing IDs: ';
  if (!check.fails.length) { s += 'all OK'; } else { s += check.fails.length + ' problem(s)'; }
  if (check.fixed) { s += ' (' + check.fixed + ' gap(s) filled automatically)'; }
  return s;
}

/* ------------------------------------------------------------------ Telegram */

function tgToken_() {
  var t = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN');
  if (!t) { throw new Error('Script Property TELEGRAM_BOT_TOKEN is not set (Project Settings > Script Properties).'); }
  return t;
}
function tgChat_() { return PropertiesService.getScriptProperties().getProperty('TG_CHAT_ID') || CONFIG.CHAT_ID; }
function topicTests_() { return Number(PropertiesService.getScriptProperties().getProperty('TG_TOPIC_TESTS') || CONFIG.TOPIC_TESTS); }
function topicAuth_() { return Number(PropertiesService.getScriptProperties().getProperty('TG_TOPIC_AUTH') || CONFIG.TOPIC_AUTH); }

function tgCall_(method, body) {
  var resp = UrlFetchApp.fetch('https://api.telegram.org/bot' + tgToken_() + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var out = JSON.parse(resp.getContentText() || '{}');
  if (!out.ok) { throw new Error('Telegram ' + method + ': ' + (out.description || resp.getResponseCode())); }
  return out.result;
}

function tgSend_(threadId, text, keyboard) {
  var body = { chat_id: tgChat_(), message_thread_id: threadId, text: toHtml_(text).slice(0, 4000),
               parse_mode: 'HTML', disable_web_page_preview: true };
  if (keyboard) { body.reply_markup = { inline_keyboard: keyboard }; }
  var res = tgCall_('sendMessage', body);
  var props = PropertiesService.getScriptProperties();
  var sent = JSON.parse(props.getProperty('TG_SENT') || '[]');
  sent.push({ c: body.chat_id, m: res.message_id, t: Date.now() });
  if (sent.length > 400) { sent = sent.slice(sent.length - 400); }
  props.setProperty('TG_SENT', JSON.stringify(sent));
  return res.message_id;
}

function tgCleanup_() {
  var props = PropertiesService.getScriptProperties();
  var sent = JSON.parse(props.getProperty('TG_SENT') || '[]');
  var cutoff = Date.now() - CONFIG.RETENTION_DAYS * 86400000;
  var keep = [];
  sent.forEach(function (s) {
    if (s.t > cutoff) { keep.push(s); return; }
    try { tgCall_('deleteMessage', { chat_id: s.c, message_id: s.m }); } catch (e) { /* too old or already gone */ }
  });
  props.setProperty('TG_SENT', JSON.stringify(keep));
}

/* ------------------------------------------------------------------ Google Chat (parallel to Telegram) */

/**
 * Posts to a Google Chat space through its incoming-webhook URL, kept in Script Property
 * GCHAT_WEBHOOK_TESTS (test notifications) or GCHAT_WEBHOOK_AUTH (Google access/sign-in alerts).
 * The owner sets these; the URLs hold a key - never put them in code.
 * Optional: if the property is missing nothing happens. Never throws, so Chat can't block Telegram.
 * Google Chat reads *bold* and _italic_ natively, so the same text works unchanged.
 */
function chatSend_(text, which) {
  var url = PropertiesService.getScriptProperties().getProperty(which === 'AUTH' ? 'GCHAT_WEBHOOK_AUTH' : 'GCHAT_WEBHOOK_TESTS');
  if (!url) { return false; }
  try {
    var resp = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json; charset=UTF-8',
      payload: JSON.stringify({ text: String(text).slice(0, 4000) }), muteHttpExceptions: true
    });
    if (resp.getResponseCode() >= 300) { Logger.log('Google Chat webhook HTTP ' + resp.getResponseCode()); return false; }
    return true;
  } catch (e) {
    Logger.log('Google Chat webhook failed: ' + String(e && e.message || e).replace(/key=[^&\s]+|token=[^&\s]+/g, '[hidden]'));
    return false;
  }
}

/** Manual check of both Google Chat webhooks: posts one short test line to each space that is set. */
function testChatWebhook() {
  var ok1 = chatSend_('\u2705 Adilabad Test Automation (cloud) is connected to this space - test notifications.', 'TESTS');
  var ok2 = chatSend_('\u2705 Adilabad Test Automation (cloud) is connected to this space - Google access alerts.', 'AUTH');
  Logger.log('GCHAT_WEBHOOK_TESTS: ' + (ok1 ? 'OK' : 'NOT set or failed') + ' | GCHAT_WEBHOOK_AUTH: ' + (ok2 ? 'OK' : 'NOT set or failed'));
}

/** Sends one SAMPLE of each alert type, so the owner can see what they look like. */
function sendSampleAlerts() {
  var auth = '\uD83D\uDD10 *SAMPLE - Google access problem - cloud test check* (Morning)\n' +
    'Exception: You do not have permission to access the requested document.\n' +
    'Open the Apps Script project "Adilabad Test Automation", run previewDigest once and approve Google access again.\n' +
    '_This is only a sample - nothing is wrong._';
  var fail = ICON.WARN + ' *SAMPLE - Cloud test check failed* (Evening)\n' +
    'Exception: Service Spreadsheets timed out while accessing document.\n' +
    '_This is only a sample - nothing is wrong._';
  tgSend_(topicAuth_(), auth, null); chatSend_(auth, 'AUTH');
  tgSend_(topicTests_(), fail, null); chatSend_(fail, 'TESTS');
  Logger.log('Sample alerts sent: auth -> auth space + topic 6, failure -> Test Reminders + topic 4');
}

function toHtml_(text) {
  var t = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  t = t.replace(/\*([^*\r\n]+)\*/g, '<b>$1</b>');
  t = t.replace(/(^|[^A-Za-z0-9])_([^_\r\n]+)_(?![A-Za-z0-9])/g, '$1<i>$2</i>');
  return t;
}

/* ------------------------------------------------------------------ helpers */

function istDateKey_(d) { return Utilities.formatDate(d, CONFIG.TZ, 'yyyy-MM-dd'); }
function addDaysKey_(key, n) {
  var p = key.split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n, 12));
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}
function fmtLogDate_(d) { return Utilities.formatDate(d, CONFIG.TZ, 'dd-MMM-yyyy'); }
function parseLogDate_(s) {
  var m = String(s).trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m) { return null; }
  var mon = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].toLowerCase());
  if (mon < 0) { return null; }
  return m[3] + '-' + ('0' + (mon + 1)).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}
function fmtMins_(mins) { return ('0' + Math.floor(mins / 60)).slice(-2) + ':' + ('0' + (mins % 60)).slice(-2); }
function shortClass_(name) { return name.replace(/-WD-Adilabad-\(\d+-\d+\)/, ''); }
function extractTestId_(link) {
  var s = String(link || '').trim();
  if (/^(none|n\/a)$/i.test(s)) { return ''; }
  s = s.replace(/[?#].*$/, '').replace(/\/+$/, '');
  return s.length >= 24 ? s.slice(-24).toLowerCase() : '';
}
