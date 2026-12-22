/**
 * TESTING - Adilabad Test Planner
 *
 * Trial replacement for the parts of test scheduling that need no browser. Separate from
 * "Adilabad Test Automation" and from the sheet's own "VLC CSV Generator"; it changes neither.
 *
 * Source: the sheet TEST Planner Adilabad (2026), tabs "Test DUMP 2026" and "Test Log" (read only).
 * Writes: ONLY the tab "TESTING - Upload Plan" of the same sheet.
 * Never uploads, never sends messages, never fills Test Log.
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
  PLAN: 'TESTING - Upload Plan',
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

/** Run once: makes the TESTING tab, the daily runs and the tick-box, then builds the first plan. */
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

/** The tick-box in B2 of the TESTING tab. Every other edit is ignored. */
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

/* ---------------------------------------------------------------- the TESTING tab */

function planTab_(ss) {
  var sh = ss.getSheetByName(T.PLAN);
  if (sh) return sh;
  sh = ss.insertSheet(T.PLAN, ss.getNumSheets());
  sh.setTabColor('#f4b400');
  sh.getRange('A1').setValue('TESTING ONLY - this tab uploads nothing. Source: Test DUMP 2026 and Test Log.').setFontWeight('bold').setFontSize(13);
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
