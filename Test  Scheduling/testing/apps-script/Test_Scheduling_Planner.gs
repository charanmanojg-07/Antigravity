/**
 * Test Scheduling Planner (called "TESTING - Adilabad Test Planner" until 22-Dec-2026)
 *
 * The parts of test scheduling that need no browser. Separate from
 * "Adilabad Test Automation" and from the sheet's own "VLC CSV Generator"; it changes neither.
 *
 * Source: the sheet TEST Planner Adilabad (2026), tabs "Test DUMP 2026" and "Test Log".
 * Writes: the tab "Upload Plan". And, since 22-Dec-2026 at the owner's request, the Listing IDs the extension found
 * in V-Tools: into column A of the VLC_Classroom_* tab and into "Test Log" (see testingRecord_).
 * Never uploads, never sends messages.
 *
 * All dates, times and Test IDs come from fixed rules (SOP sections 4 and 7). AI is optional: it only
 * suggests what an unreadable time cell could mean, in its own column. It never changes a row.
 *
 * Script Properties (optional, typed in by the owner): GEMINI_API_KEY, NVIDIA_API_KEY, OPENROUTER_API_KEY
 *
 * Start: run testingSetup once. After that tick B2 in the tab, or wait for 10:00 / 17:00 (Mon-Sat).
 * No template literals on purpose (keeps the file easy to put into the editor).
 */

var T = {
  SHEET_ID: '1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94',
  DUMP: 'Test DUMP 2026',
  LOG: 'Test Log',
  PLAN: 'Upload Plan',
  TZ: 'Asia/Kolkata',
  DAYS: 7,
  FIRST_ROW: 6
};
// Test DUMP 2026, 0-based columns
var C = { CLASS: 2, CLASS_ID: 3, CURR: 4, NAME: 7, DATE: 10, TIME: 12, DAY: 13, PHY: 16, CHEM: 17, MATH: 18, BOT: 19, ZOO: 20, LINK: 27 };
var HEAD = ['Status', 'Exam Date', 'Class', 'Listing ID', 'Classroom Ids*', 'Test Title*', 'Test Type*', 'Test Start Date Time',
  'Joining Grace Time(mins)*', 'Result Date Time', 'Subjects*', 'Syllabus Type*', 'Syllabus', 'Test Id', 'Test Cancelled?',
  'Number of Days Test is Valid', 'tags', 'Jumbling Allowed?', 'Notes', 'AI suggestion (check it yourself)'];
var HEX = /^[0-9a-f]{24}$/;

/* ---------------------------------------------------------------- run these */

/** Run once: makes the Upload Plan tab, the daily runs and the tick-box, then builds the first plan. */
function testingSetup() {
  var ss = SpreadsheetApp.openById(T.SHEET_ID);
  planTab_(ss);
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); }); // this project's own only
  ScriptApp.newTrigger('testingDailyRun').timeBased().atHour(10).nearMinute(0).everyDays(1).inTimezone(T.TZ).create();
  ScriptApp.newTrigger('testingDailyRun').timeBased().atHour(17).nearMinute(0).everyDays(1).inTimezone(T.TZ).create();
  ScriptApp.newTrigger('testingOnEdit').forSpreadsheet(ss).onEdit().create();
  testingBuildPlan();
}

function testingDailyRun() {
  if (Utilities.formatDate(new Date(), T.TZ, 'EEE') === 'Sun') return; // never on Sunday
  testingBuildPlan();
}

/** The tick-box in B2 of the Upload Plan tab. Every other edit is ignored. */
function testingOnEdit(e) {
  if (!e || !e.range || e.range.getSheet().getName() !== T.PLAN || e.range.getA1Notation() !== 'B2' || e.range.getValue() !== true) return;
  try { testingBuildPlan(); } finally { e.range.setValue(false); }
}

function testingBuildPlan() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var ss = SpreadsheetApp.openById(T.SHEET_ID), sh = planTab_(ss);
    var today = Utilities.formatDate(new Date(), T.TZ, 'yyyy-MM-dd');
    var rows = buildRows_(ss, today, addDays_(today, T.DAYS));
    var log = logStatus_(ss);
    var out = rows.map(function (r) {
      var done = log[r.classId + '|' + r.name.toLowerCase() + '|' + r.key];
      var status = r.fix.length ? 'Needs fixing' : 'Ready';
      if (done && HEX.test(done)) { r.csv[0] = done; status = 'Scheduled'; }
      return [status, r.key, r.cls].concat(r.csv, [r.fix.concat(r.notes).join('; '), r.timeBad ? suggestTime_(r.timeRaw) : '']);
    });
    out.sort(function (a, b) { return a[1] + a[2] + a[7] < b[1] + b[2] + b[7] ? -1 : 1; });
    var last = sh.getLastRow();
    if (last >= T.FIRST_ROW) sh.getRange(T.FIRST_ROW, 1, last - T.FIRST_ROW + 1, HEAD.length).clearContent();
    if (out.length) {
      sh.getRange(T.FIRST_ROW, 1, out.length, HEAD.length).setNumberFormat('@').setValues(out);
      sh.setRowHeightsForced(T.FIRST_ROW, out.length, 24); // long syllabus text would make the rows huge
    }
    var n = function (s) { return out.filter(function (o) { return o[0] === s; }).length; };
    sh.getRange('C2').setValue('Built ' + Utilities.formatDate(new Date(), T.TZ, 'dd-MMM-yyyy HH:mm') + ' for ' + today + ' to ' + addDays_(today, T.DAYS) +
      ': ' + n('Scheduled') + ' scheduled, ' + n('Ready') + ' ready, ' + n('Needs fixing') + ' need fixing');
    sh.getRange('C3').setValue(testingCheckRules());
    Logger.log(sh.getRange('C2').getValue());
  } finally { lock.releaseLock(); }
}

/** Rebuilds every row of the real VLC_Classroom_* tabs from the planner and compares them cell by cell. Changes nothing. */
function testingCheckRules() {
  var ss = SpreadsheetApp.openById(T.SHEET_ID), same = 0, bad = [];
  ss.getSheets().forEach(function (sh) {
    var m = sh.getName().match(/^VLC_Classroom_(\d\d)-(\d\d)-(\d{4})_to_(\d\d)-(\d\d)-(\d{4})_/);
    if (!m || sh.getLastRow() < 3) return;
    var mine = {};
    buildRows_(ss, m[3] + '-' + m[2] + '-' + m[1], m[6] + '-' + m[5] + '-' + m[4]).forEach(function (r) { mine[r.classId + '|' + r.csv[10]] = r.csv; });
    sh.getRange(3, 1, sh.getLastRow() - 2, 15).getDisplayValues().forEach(function (v) {
      if (!v[1]) return;
      var r = mine[v[1].trim() + '|' + v[10].trim()];
      if (!r) { bad.push(v[2] + ': not found in the planner'); return; }
      var diff = [];
      for (var i = 1; i < 15; i++) if (squash_(v[i]) !== squash_(r[i])) diff.push(HEAD[i + 3]);
      if (diff.length) bad.push(v[2] + ': ' + diff.join(', ')); else same++;
    });
  });
  var text = 'Rule check against the real upload tabs: ' + same + ' rows identical, ' + bad.length + ' different' + (bad.length ? ' (' + bad.join(' | ') + ')' : '');
  Logger.log(text);
  return text;
}

/* ---------------------------------------------------------------- the rules */

function buildRows_(ss, from, to) {
  var range = ss.getSheetByName(T.DUMP).getDataRange(), v = range.getValues(), shown = range.getDisplayValues(), rows = [];
  for (var i = 1; i < v.length; i++) {
    var name = String(v[i][C.NAME]).trim(), d = v[i][C.DATE];
    if (!name || !(d instanceof Date)) continue;
    var key = Utilities.formatDate(d, T.TZ, 'yyyy-MM-dd');
    if (key < from || key > to) continue;
    rows.push(oneRow_(v[i], name, key, String(shown[i][C.TIME]).trim(), i + 1));
  }
  // Rule A: second 09:00 test of the same class on the same day moves to 14:00 (sheet order)
  var nine = {}, taken = {};
  rows.forEach(function (r) {
    var k = r.classId + '|' + r.key;
    if (r.mins === 540) { if (nine[k]) { r.mins = 840; r.notes.push('Rule A: moved to 14:00'); } else nine[k] = true; }
    if (taken[k + '|' + r.mins]) r.fix.push('two tests of this class at the same time'); else taken[k + '|' + r.mins] = true;
    r.csv = csv_(r);
  });
  return rows;
}

function oneRow_(row, name, key, timeRaw, sheetRow) {
  var r = { name: name, key: key, cls: String(row[C.CLASS]).trim(), classId: String(row[C.CLASS_ID]).trim(), timeRaw: timeRaw, notes: [], fix: [] };
  var curr = String(row[C.CURR]);
  var m = timeRaw.split(' - ')[0].trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  r.timeBad = !m;
  r.mins = m ? (Number(m[1]) % 12 + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]) : 540;
  if (r.timeBad) r.fix.push('time in M' + sheetRow + ' cannot be read, 09:00 assumed');
  if (/eklavya/i.test(name) && /neet/i.test(curr) && r.mins >= 720 && r.mins < 1020) { r.mins = 540; r.notes.push('Rule D: moved to 09:00'); }
  if (r.mins === 1080) { r.mins = 1140; r.notes.push('Rule B: moved to 19:00'); }
  r.special = /^(UT|QT|HY|PF)(-| |$)/i.test(name);
  r.sunday = /^sun/i.test(String(row[C.DAY]).trim()) || new Date(key + 'T00:00:00Z').getUTCDay() === 0;
  if (r.sunday) r.fix.push('exam is on a Sunday');
  r.testId = testId_(row[C.LINK]);
  if (!HEX.test(r.testId)) r.fix.push('no valid test link in AB' + sheetRow); // Rule C
  if (!HEX.test(r.classId)) r.fix.push('no valid Classroom ID in D' + sheetRow);
  var bio = [clean_(row[C.BOT]), clean_(row[C.ZOO])].filter(String).join(',');
  var parts = /neet/i.test(curr)
    ? [['Chemistry', clean_(row[C.CHEM])], ['Physics', clean_(row[C.PHY])], ['Biology', bio]]
    : [['Chemistry', clean_(row[C.CHEM])], ['Mathematics', clean_(row[C.MATH])], ['Physics', clean_(row[C.PHY])]];
  r.subjects = parts.map(function (p) { return p[0]; }).join(',');
  r.syllabus = parts.map(function (p) { return p[1]; }).filter(String).join('; \n');
  var blank = parts.filter(function (p) { return !p[1]; }).map(function (p) { return p[0]; });
  if (blank.length) r.notes.push('syllabus blank for ' + blank.join(', '));
  return r;
}

function csv_(r) {
  var result = r.mins >= 1020 || r.sunday ? stamp_(r.key, 0, r.mins + 420) : stamp_(r.key, r.special ? 5 : 3, 1200);
  return ['', r.classId, r.name, 'REGULAR', stamp_(r.key, 0, r.mins), r.special ? '30' : '180', result, r.subjects, 'OPEN', r.syllabus,
    HEX.test(r.testId) ? r.testId : '', '', '', '', 'N'];
}

function testId_(link) { return String(link || '').trim().split(/[?#]/)[0].replace(/\/+$/, '').slice(-24).toLowerCase(); }
function clean_(x) { var s = String(x === null || x === undefined ? '' : x).replace(/\r/g, '').trim(); return /^(none|n\/a|na|n\.a)$/i.test(s) ? '' : s; }
function squash_(x) { return String(x).replace(/\s+/g, ' ').trim(); }
function addDays_(key, n) { return new Date(Date.parse(key + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
function stamp_(key, days, mins) {
  var s = new Date(Date.parse(key + 'T00:00:00Z') + days * 864e5 + mins * 6e4).toISOString();
  return s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) + ' ' + s.slice(11, 19);
}

/** Listing ID of every Test Log row marked Yes: class | test name | yyyy-MM-dd */
function logStatus_(ss) {
  var map = {}, mon = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
  ss.getSheetByName(T.LOG).getDataRange().getDisplayValues().slice(1).forEach(function (v) {
    var d = String(v[1]).trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
    if (d && v[7].trim() === 'Yes') map[v[2].trim() + '|' + v[4].trim().toLowerCase() + '|' + d[3] + '-' + mon[d[2]] + '-' + ('0' + d[1]).slice(-2)] = v[6].trim().toLowerCase();
  });
  return map;
}

/* ---------------------------------------------------------------- the Upload Plan tab */

function planTab_(ss) {
  var sh = ss.getSheetByName(T.PLAN);
  if (sh) return sh;
  sh = ss.insertSheet(T.PLAN, ss.getNumSheets());
  sh.setTabColor('#f4b400');
  sh.getRange('A1').setValue('Test Scheduling Planner - upload plan. Source: Test DUMP 2026 and Test Log.').setFontWeight('bold').setFontSize(13);
  sh.getRange('A2').setValue('Tick to rebuild now');
  sh.getRange('B2').insertCheckboxes();
  sh.getRange('A3').setValue('Rule check');
  sh.getRange(T.FIRST_ROW - 1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#fff2cc');
  sh.setFrozenRows(T.FIRST_ROW - 1);
  sh.setColumnWidth(1, 130).setColumnWidth(2, 95).setColumnWidth(3, 250).setColumnWidth(8, 150).setColumnWidth(10, 150).setColumnWidth(13, 260).setColumnWidth(19, 320);
  return sh;
}

/* ---------------------------------------------------------------- optional AI */

/** Which keys work. Prints names only, never a key. */
function testingCheckKeys() {
  providers_().forEach(function (p) {
    if (!p.key) { Logger.log(p.name + ': no key'); return; }
    try { Logger.log(p.name + ': ' + (p.ask('Reply with exactly 14:00') ? 'working' : 'empty answer')); } catch (e) { Logger.log(p.name + ': ' + e.message); }
  });
}

function suggestTime_(raw) {
  if (!raw) return '';
  var prompt = 'A school test planner has this text in its time cell: ' + JSON.stringify(raw) +
    '. What is the start time? Answer only HH:mm in 24-hour form, or UNKNOWN.';
  var list = providers_();
  for (var i = 0; i < list.length; i++) {
    if (!list[i].key) continue;
    try {
      var m = String(list[i].ask(prompt)).trim().match(/^([01]\d|2[0-3]):[0-5]\d$/);
      return m ? list[i].name + ' reads it as ' + m[0] : list[i].name + ' is not sure';
    } catch (e) { Logger.log(list[i].name + ': ' + e.message); }
  }
  return '';
}

function providers_() {
  var p = PropertiesService.getScriptProperties();
  var post = function (url, headers, body) {
    var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: headers, payload: JSON.stringify(body), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('error ' + r.getResponseCode());
    return JSON.parse(r.getContentText());
  };
  var chat = function (url, model, key) {
    return function (q) { return post(url, { Authorization: 'Bearer ' + key }, { model: model, messages: [{ role: 'user', content: q }], temperature: 0 }).choices[0].message.content; };
  };
  var g = p.getProperty('GEMINI_API_KEY'), n = p.getProperty('NVIDIA_API_KEY'), o = p.getProperty('OPENROUTER_API_KEY');
  return [
    { name: 'Gemini', key: g, ask: function (q) {
      return post('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', { 'x-goog-api-key': g },
        { contents: [{ parts: [{ text: q }] }], generationConfig: { temperature: 0 } }).candidates[0].content.parts[0].text; } },
    { name: 'NVIDIA', key: n, ask: chat('https://integrate.api.nvidia.com/v1/chat/completions', 'qwen/qwen4-35b-a3b', n) },
    { name: 'OpenRouter', key: o, ask: chat('https://openrouter.ai/api/v1/chat/completions', 'z-ai/glm-5.3:free', o) }
  ];
}

/* ---------------------------------------------------------------- Listing IDs from the extension */
// Web app: Execute as me, access ONLY MYSELF. The extension calls it after it has seen each test live, linked, not cancelled and
// with the right times in V-Tools. The one-time key from doGet keeps other websites from sending anything here.

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() {
  var key = Utilities.getUuid();
  CacheService.getScriptCache().put('key:' + key, '1', 300);
  return json_({ key: key });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents), cache = CacheService.getScriptCache(), k = 'key:' + body.key;
    if (cache.get(k) !== '1') return json_({ error: 'The key is not valid any more. Please try again.' });
    cache.remove(k);
    if (!body.tests.length) return json_({ tests: [] }); // the extension only asks if writing works
    var lock = LockService.getScriptLock(), out;
    if (!lock.tryLock(30000)) return json_({ error: 'The sheet is busy. Please try again.' });
    try { out = testingRecord_(SpreadsheetApp.openById(T.SHEET_ID), body.tests); } finally { lock.releaseLock(); }
    testingBuildPlan();
    return json_({ tests: out });
  } catch (err) { return json_({ error: String(err.message || err) }); }
}

/** tests = [{ classId, testId, start, id }]. Only tests of the upload plan are accepted. Returns [{ title, ok, tab, why }]. */
function testingRecord_(ss, tests) {
  var plan = rowsOf_(ss.getSheetByName(T.PLAN), T.FIRST_ROW, HEAD.length), now = new Date();
  var stamp = Utilities.formatDate(now, T.TZ, 'dd-MMM HH:mm'), fresh = [];
  var out = tests.map(function (t) {
    var p = plan.filter(function (r) { return r[4] === t.classId && r[13] === t.testId && r[7] === t.start; })[0];
    if (!p || !HEX.test(t.id) || !HEX.test(t.testId)) return { title: String(t.testId), ok: false, why: 'not in the upload plan' };
    var at = findUpload_(ss, t);
    if (at) at.sheet.getRange(at.row, 1).setNumberFormat('@').setValue(t.id); else fresh.push({ t: t, p: p });
    logId_(ss, t, p, stamp, now);
    return { title: p[5], t: t, p: p };
  });
  if (fresh.length) newUpload_(ss, fresh, now);
  SpreadsheetApp.flush();
  return out.map(function (o) { // read back
    if (!o.t) return o;
    var at = findUpload_(ss, o.t), row = logRow_(ss, o.t, o.p), ok = !!at && at.id === o.t.id && !!row && row.v[6] === o.t.id && row.v[7] === 'Yes';
    return { title: o.title, ok: ok, tab: at ? at.sheet.getName() : '', why: ok ? '' : 'could not be read back' };
  });
}

function rowsOf_(sh, first, cols) {
  var n = sh.getLastRow() - first + 1;
  return n < 1 ? [] : sh.getRange(first, 1, n, cols).getDisplayValues().map(function (r) { return r.map(function (c) { return c.trim(); }); });
}

/** The row of this test in a VLC_Classroom_* tab: same Classroom ID, Test ID and start time. */
function findUpload_(ss, t) {
  var hit = null;
  ss.getSheets().forEach(function (sh) {
    if (hit || !/^VLC_Classroom_/.test(sh.getName())) return;
    rowsOf_(sh, 3, 15).forEach(function (r, i) { if (!hit && r[1] === t.classId && r[10] === t.testId && r[4] === t.start) hit = { sheet: sh, row: i + 3, id: r[0] }; });
  });
  return hit;
}

/** No tab has these tests yet: make one from the newest VLC_Classroom_* tab, so it looks the same (SOP section 4). */
function newUpload_(ss, fresh, now) {
  var dmy = function (k) { return k.split('-').reverse().join('-'); }, days = fresh.map(function (x) { return x.p[1]; }).sort();
  var name = 'VLC_Classroom_' + dmy(days[0]) + '_to_' + dmy(days[days.length - 1]) + '_' + Utilities.formatDate(now, T.TZ, 'dd-MM-yyyy');
  var old = ss.getSheets().filter(function (x) { return /^VLC_Classroom_/.test(x.getName()); })[0], sh = ss.getSheetByName(name);
  if (!sh) {
    if (!old) throw new Error('There is no VLC_Classroom tab to copy the layout from.');
    sh = old.copyTo(ss).setName(name);
    var had = sh.getLastRow() - 2;
    if (had > 0) sh.getRange(3, 1, had, 15).clearContent().clearNote();
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(old.getIndex());
  }
  fresh.forEach(function (x) {
    var row = Math.max(sh.getLastRow() + 1, 3), to = sh.getRange(row, 1, 1, 15), v = x.p.slice(3, 18);
    if (row > 4) sh.getRange(row % 2 ? 3 : 4, 1, 1, 15).copyTo(to, { formatOnly: true });
    v[0] = x.t.id;
    to.setNumberFormat('@').setValues([v]);
    sh.getRange(row, 6).setNumberFormat('0').setValue(Number(v[5]));
    sh.getRange(row, 2).setNote(x.p[2]);
  });
}

function logDay_(key) { return Utilities.formatDate(new Date(key + 'T12:00:00+05:30'), T.TZ, 'dd-MMM-yyyy'); }
function logRow_(ss, t, p) {
  var day = logDay_(p[1]), all = rowsOf_(ss.getSheetByName(T.LOG), 2, 9).map(function (v, i) { return { row: i + 2, v: v }; });
  all = all.filter(function (x) { return x.v[2] === t.classId && ('0' + x.v[1]).slice(-11) === day; });
  return all.filter(function (x) { return x.v[5].toLowerCase() === t.testId; })[0] || all.filter(function (x) { return x.v[4].toLowerCase() === p[5].toLowerCase(); })[0];
}
function logId_(ss, t, p, stamp, now) {
  var sh = ss.getSheetByName(T.LOG), had = logRow_(ss, t, p);
  if (had && had.v[6] === t.id && had.v[7] === 'Yes' && had.v[5] === t.testId) return; // already right: leave the remark alone
  var note = 'Scheduled; found in V-Tools by the Test Scheduling Planner ' + stamp + ' (Linked=Yes, Cancelled=No; start ' + t.start + ')' +
    (had && HEX.test(had.v[6]) && had.v[6] !== t.id ? '; replaces Listing ID ' + had.v[6] : '');
  if (had) { sh.getRange(had.row, 6, 1, 4).setNumberFormat('@').setValues([[t.testId, t.id, 'Yes', note]]); return; }
  var row = sh.getLastRow() + 1, to = sh.getRange(row, 1, 1, 9);
  if (row > 2) sh.getRange(row - 1, 1, 1, 9).copyTo(to, { formatOnly: true });
  to.setNumberFormat('@').setValues([[Utilities.formatDate(now, T.TZ, 'yyyy-MM-dd'), logDay_(p[1]), t.classId, p[2], p[5], t.testId, t.id, 'Yes', note]]);
}
