/**
 * Test Scheduling Planner (called "TESTING - Adilabad Test Planner" until 22-Dec-2026)
 *
 * The parts of test scheduling that need no browser. Separate from
 * "Adilabad Test Automation" and from the sheet's own "VLC CSV Generator"; it changes neither.
 *
 * Source: the sheet TEST Planner Adilabad (2026), tabs "Test DUMP 2026" and "Test Log".
 * Writes: the tab "Upload Plan". And, since 22-Dec-2026 at the owner's request, the Listing IDs the extension found
 * in V-Tools: into column A of the VLC_Classroom_* tab and into "Test Log" (see testingRecord_).
 * Since 23-Dec-2026 also the CSV itself: at every check the tests of the chosen days go into a VLC_Classroom_* tab, before any upload (see testingCsv_).
 * Deletes: only Test Log rows and VLC_Classroom_* tabs whose exam is more than 30 days ago (see cleanUp_), and the old CSV row of a test that moved to
 * a day outside its tab (it is written again in the right tab first).
 * Never uploads, never sends messages.
 *
 * Since version 1.2 it also works with other people's sheets: the extension sends the link of the TEST SHEET (tests are read
 * there, never written) and of the WORK SHEET (Upload Plan, Test Log, Sample Tests, CSV tabs) and the centre. See useBook_.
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
  DAYS: 10,      // the extension offers the same number (FAR in decide.js)
  KEEP: 30,      // days that old Test Log rows and CSV tabs are kept
  FIRST_ROW: 6,
  SAMPLE: 'Sample Tests',
  READ_ID: '',   // another test sheet; empty = the tests are in SHEET_ID too
  CENTRE: '',    // empty = every centre in the sheet
  BOOK: false    // true = the sheets came from the extension's set-up page
};
// Columns of the test sheet, found by their heading, in any column and in any of the first 20 rows (the sheet differs every year): [name in this file, heading for messages, accepted headings]. The first 8 must be there.
var COLUMNS = [['CENTRE', 'Center Name', 'centername|centrename|center|centre|centernames|centrenames|centers|centres|nameofcenter|nameofcentre|nameofthecenter|nameofthecentre|branchname|branch'], ['CLASS', 'Classroom Name', 'classroomname'], ['CLASS_ID', 'Classroom ID', 'classroomid'],
  ['CURR', 'Curriculum', 'curriculum'], ['NAME', 'Test Name', 'testname'], ['DATE', 'Test Date', 'testdate'], ['TIME', 'Time', 'time|testtime'], ['LINK', 'Test Link', 'testlink'],
  ['DAY', 'Day', 'day'], ['PHY', 'Physics', 'physics'], ['CHEM', 'Chemistry', 'chemistry'], ['MATH', 'Math', 'math|maths|mathematics'], ['BOT', 'Botany/Biology', 'botanybiology|botany|biology'], ['ZOO', 'Zoology', 'zoology']];
var C = {};
var HEAD = ['Status', 'Exam Date', 'Class', 'Listing ID', 'Classroom Ids*', 'Test Title*', 'Test Type*', 'Test Start Date Time',
  'Joining Grace Time(mins)*', 'Result Date Time', 'Subjects*', 'Syllabus Type*', 'Syllabus', 'Test Id', 'Test Cancelled?',
  'Number of Days Test is Valid', 'tags', 'Jumbling Allowed?', 'Notes', 'AI suggestion (check it yourself)'];
var LOG_HEAD = ['Logged Date', 'Exam Date', 'Classroom ID', 'Classroom Name', 'Test Name', 'Test ID', 'Listing ID', 'Scheduled?', 'Remarks / Status'];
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

/** false = another run is still busy. */
function testingBuildPlan() {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(30000)) return false;
  try {
    var ss = open_(T.SHEET_ID, 'work sheet'), sh = planTab_(ss);
    var today = Utilities.formatDate(new Date(), T.TZ, 'yyyy-MM-dd');
    var rows = buildRows_(readBook_(ss), today, addDays_(today, T.DAYS), chosen_(ss));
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
    var gone = cleanUp_(ss, today);
    sh.getRange('C3').setValue(testingCheckRules() + (gone ? '. ' + gone : ''));
    Logger.log(sh.getRange('C2').getValue());
    return true;
  } finally { lock.releaseLock(); }
}

/**
 * The 30-day rule (owner, 22-Dec-2026; SOP section 3): deletes Test Log rows and VLC_Classroom_* tabs whose exam is more than T.KEEP days ago.
 * Nothing else is ever deleted: not the test sheet, not a tab with another name, not a row whose date cannot be read.
 */
function cleanUp_(ss, today) {
  var first = addDays_(today, -T.KEEP), rows = 0, tabs = 0, log = ss.getSheetByName(T.LOG);
  if (log && rowsOf_(log, 1, 9).slice(0, 1).join() === LOG_HEAD.join()) {
    var v = rowsOf_(log, 2, 9);
    for (var i = v.length - 1; i >= 0; i--) { // from below, so that the row numbers stay right
      var day = dayKey_(v[i][1]);
      if (day && day < first) { log.deleteRow(i + 2); rows++; }
    }
  }
  ss.getSheets().forEach(function (sh) {
    var m = sh.getName().match(/^VLC_Classroom_\d\d-\d\d-\d{4}_to_(\d\d)-(\d\d)-(\d{4})_\d\d-\d\d-\d{4}$/);
    if (m && m[3] + '-' + m[2] + '-' + m[1] < first) { ss.deleteSheet(sh); tabs++; }
  });
  return rows || tabs ? 'Older than ' + T.KEEP + ' days, deleted: ' + rows + ' Test Log rows, ' + tabs + ' CSV tabs' : '';
}

/** Rebuilds every row of the real VLC_Classroom_* tabs from the planner and compares them cell by cell. Changes nothing. */
function testingCheckRules() {
  var ss = open_(T.SHEET_ID, 'work sheet'), from = readBook_(ss), times = chosen_(ss), same = 0, bad = [];
  ss.getSheets().forEach(function (sh) {
    var m = sh.getName().match(/^VLC_Classroom_(\d\d)-(\d\d)-(\d{4})_to_(\d\d)-(\d\d)-(\d{4})_/);
    if (!m || sh.getLastRow() < 3) return;
    var mine = {};
    buildRows_(from, m[3] + '-' + m[2] + '-' + m[1], m[6] + '-' + m[5] + '-' + m[4], times).forEach(function (r) { mine[r.classId + '|' + r.csv[10]] = r.csv; });
    sh.getRange(3, 1, sh.getLastRow() - 2, 15).getDisplayValues().forEach(function (v) {
      if (!v[1]) return;
      var r = mine[v[1].trim() + '|' + v[10].trim()];
      if (!r) { bad.push(v[2] + ': not found in the planner'); return; }
      var diff = [];
      for (var i = 1; i < 15; i++) if (squash_(v[i]) !== squash_(r[i]) && !(i === 5 && /^(30|180)$/.test(v[i].trim()))) diff.push(HEAD[i + 3]); // the grace time can be chosen
      if (diff.length) bad.push(v[2] + ': ' + diff.join(', ')); else same++;
    });
  });
  var text = 'Rule check against the real upload tabs: ' + same + ' rows identical, ' + bad.length + ' different' + (bad.length ? ' (' + bad.join(' | ') + ')' : '');
  Logger.log(text);
  return text;
}

/* ---------------------------------------------------------------- whose sheets */

/** b = { read, tab, centre, work } from the extension's set-up page. Without it: the owner's own planner sheet, as above. */
function useBook_(b) {
  if (!b) return;
  var id = /^[\w-]{20,100}$/;
  if (!id.test(b.read) || !id.test(b.work) || !b.tab || !b.centre) throw new Error('The set-up is not complete. Open Set up in the extension.');
  T.BOOK = true; T.READ_ID = b.read; T.SHEET_ID = b.work; T.DUMP = String(b.tab); T.CENTRE = String(b.centre);
}

function open_(id, what) {
  try { return SpreadsheetApp.openById(id); } catch (e) {
    throw new Error('The ' + what + ' cannot be opened. Check the link, and that your Google account may open it. If it is an Excel file (.xlsx), open it in Google Sheets first and choose File > Save as Google Sheets.');
  }
}
function readBook_(ss) { return T.READ_ID && T.READ_ID !== T.SHEET_ID ? open_(T.READ_ID, 'test sheet') : ss; }
function tab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('The tab ' + name + ' was not found in ' + ss.getName() + '.' + (T.BOOK ? ' Open Set up in the extension and save again.' : ''));
  return sh;
}

function columns_(head) {
  var c = {}, names = head.map(function (h) { return String(h).toLowerCase().replace(/[^a-z]/g, ''); });
  COLUMNS.forEach(function (x) { x[2].split('|').forEach(function (n) { if (c[x[0]] === undefined && names.indexOf(n) >= 0) c[x[0]] = names.indexOf(n); }); });
  return c;
}
function missing_(c) { return COLUMNS.slice(0, 8).filter(function (x) { return c[x[0]] === undefined; }).map(function (x) { return x[1]; }); }
/** The row with the headings: the one of the first 20 with the fewest missing. { row (0-based), c, gone } */
function heading_(rows) {
  var best = null;
  rows.slice(0, 20).forEach(function (r, i) { var c = columns_(r), gone = missing_(c); if (!best || gone.length < best.gone.length) best = { row: i, c: c, gone: gone }; });
  return best;
}
function letter_(i) { return (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26); }
function same_(a, b) { return squash_(a).toLowerCase() === squash_(b).toLowerCase(); }

/** Which tabs of this sheet hold tests, newest first, and the centres in each. Changes nothing. */
function connect_(b) {
  var ss = open_(b.read, 'test sheet'), tabs = [], near = null;
  ss.getSheets().forEach(function (sh) {
    var last = sh.getLastRow();
    if (last < 2 || sh.isSheetHidden()) return;
    var h = heading_(sh.getRange(1, 1, Math.min(last, 20), sh.getLastColumn()).getDisplayValues()), c = h.c, gone = h.gone, top = h.row + 2, n = last - top + 1, latest = 0, centres = [];
    if (n < 1) return;
    if (gone.length) { if (!near || gone.length < near.gone.length) near = { tab: sh.getName(), gone: gone }; return; }
    sh.getRange(top, c.DATE + 1, n, 1).getValues().forEach(function (v) { if (v[0] instanceof Date && +v[0] > latest) latest = +v[0]; });
    sh.getRange(top, c.CENTRE + 1, n, 1).getDisplayValues().forEach(function (v) {
      var name = squash_(v[0]), had = centres.filter(function (x) { return same_(x.name, name); })[0];
      if (had) had.tests++; else if (name) centres.push({ name: name, tests: 1 });
    });
    centres.sort(function (x, y) { return x.name < y.name ? -1 : 1; });
    if (centres.length) tabs.push({ tab: sh.getName(), latest: latest, column: letter_(c.CENTRE), row: h.row + 1, centres: centres });
  });
  if (!tabs.length) throw new Error('No tab with tests was found in ' + ss.getName() + '.' + (near ? ' The tab ' + near.tab + ' has no column ' + near.gone.join(', ') + '. The headings must be in the first 20 rows.' : ''));
  tabs.sort(function (x, y) { return y.latest - x.latest; });
  return { title: ss.getName(), tabs: tabs };
}

/** The planner's tabs that are already in the work sheet; they are used as they are. One with the same name but another layout stops the set-up, so nothing in it is lost. */
function already_(ss) {
  var must = [[T.PLAN, T.FIRST_ROW - 1, HEAD], [T.LOG, 1, LOG_HEAD], [T.SAMPLE, 4, HEAD.slice(0, 19)]];
  var had = must.filter(function (m) { return ss.getSheetByName(m[0]); });
  had.forEach(function (m) {
    var is = ss.getSheetByName(m[0]).getRange(m[1], 1, 1, m[2].length).getDisplayValues()[0];
    if (!m[2].every(function (h, i) { return same_(h, is[i]); })) throw new Error('The work sheet already has a tab ' + m[0] + ', but it looks different. Rename that tab, or use another work sheet. Nothing was changed.');
  });
  had = had.map(function (m) { return m[0]; });
  return had.concat(ss.getSheets().map(function (x) { return x.getName(); }).filter(function (n) { return /^VLC_Classroom_/.test(n); }));
}

/** Saves nothing here: it only gets the work sheet ready and builds the first plan. Without a work sheet it makes a new one. */
function setup_(b) {
  var from = open_(b.read, 'test sheet'), v = tab_(from, b.tab).getDataRange().getValues(), h = heading_(v), c = h.c;
  var mine = v.slice(h.row + 1).filter(function (r) { return same_(r[c.CENTRE], b.centre) && String(r[c.NAME]).trim(); });
  if (h.gone.length || !mine.length) throw new Error('No tests of ' + b.centre + ' were found in the tab ' + b.tab + '. Connect the test sheet again.');
  var fresh = !b.work, ss = fresh ? SpreadsheetApp.create('Test Scheduling Planner - ' + b.centre) : open_(b.work, 'work sheet'), first = ss.getSheets()[0];
  useBook_({ read: b.read, tab: b.tab, centre: b.centre, work: ss.getId() });
  var had = already_(ss);
  planTab_(ss); logTab_(ss); sampleTab_(ss, from);
  if (fresh) ss.deleteSheet(first);
  if (!testingBuildPlan()) throw new Error('The sheet is busy. Please save again.');
  return { work: T.SHEET_ID, title: ss.getName(), control: !!ss.getSheetByName('Automation Control'), had: had,
    made: [T.PLAN, T.LOG, T.SAMPLE].filter(function (n) { return had.indexOf(n) < 0; }), built: String(ss.getSheetByName(T.PLAN).getRange('C2').getValue()),
    undated: mine.filter(function (r) { return !(r[c.DATE] instanceof Date); }).length };
}

/* ---------------------------------------------------------------- the rules */

/** times = the start times the owner chose, from chosen_(). They win over the time in the test sheet and over rules A, B and D. */
function buildRows_(ss, from, to, times) {
  var range = tab_(ss, T.DUMP).getDataRange(), v = range.getValues(), shown = range.getDisplayValues(), rows = [];
  var h = heading_(shown);
  C = h.c;
  if (h.gone.length) throw new Error('The tab ' + T.DUMP + ' has no column ' + h.gone.join(', ') + '.');
  var usual = usual_(shown.slice(h.row + 1));
  for (var i = h.row + 1; i < v.length; i++) {
    var name = String(v[i][C.NAME]).trim(), d = v[i][C.DATE];
    if (!name || !(d instanceof Date) || (T.CENTRE && !same_(v[i][C.CENTRE], T.CENTRE))) continue;
    var key = Utilities.formatDate(d, T.TZ, 'yyyy-MM-dd');
    if (key < from || key > to) continue;
    rows.push(oneRow_(v[i], name, key, String(shown[i][C.TIME]).trim(), i + 1, usual));
  }
  // Rule A: second 09:00 test of the same class on the same day moves to 14:00 (sheet order)
  var nine = {}, taken = {};
  rows.forEach(function (r) {
    var k = r.classId + '|' + r.key;
    if (r.mins === 540) { if (nine[k]) { r.mins = 840; r.notes.push('Rule A: moved to 14:00'); } else nine[k] = true; }
    var pick = times && times[r.classId + '|' + name_(r.name) + '|' + r.key];
    if (pick && pick.sheet === hm_(r.mins)) { r.mins = Number(pick.time.slice(0, 2)) * 60 + Number(pick.time.slice(3)); r.notes.push(pick.text); } // the sheet's time has changed since: the choice is over
    if (taken[k + '|' + r.mins]) r.fix.push('two tests of this class at the same time'); else taken[k + '|' + r.mins] = true;
    r.csv = csv_(r);
  });
  return rows;
}

function oneRow_(row, name, key, timeRaw, sheetRow, usual) {
  var r = { name: name, key: key, cls: String(row[C.CLASS]).trim(), classId: String(row[C.CLASS_ID]).trim(), timeRaw: timeRaw, notes: [], fix: [] };
  var curr = String(row[C.CURR]);
  var start = start_(timeRaw, usual);
  r.timeBad = start === null;
  r.mins = r.timeBad ? 540 : start;
  if (r.timeBad) r.fix.push('time in ' + letter_(C.TIME) + sheetRow + ' cannot be read, 09:00 assumed');
  else if (cleanTime_(timeRaw) === null) r.notes.push('time in ' + letter_(C.TIME) + sheetRow + ' read as ' + hm_(start) + ', like the other exams');
  if (/eklavya/i.test(name) && /neet/i.test(curr) && r.mins >= 720 && r.mins < 1020) { r.mins = 540; r.notes.push('Rule D: moved to 09:00'); }
  if (r.mins === 1080) { r.mins = 1140; r.notes.push('Rule B: moved to 19:00'); }
  r.special = /^(UT|QT|HY|PF)(-| |$)/i.test(name);
  r.sunday = /^sun/i.test(String(row[C.DAY]).trim()) || new Date(key + 'T00:00:00Z').getUTCDay() === 0;
  if (r.sunday) r.fix.push('exam is on a Sunday');
  r.testId = testId_(row[C.LINK]);
  if (!HEX.test(r.testId)) r.fix.push('no valid test link in ' + letter_(C.LINK) + sheetRow); // Rule C
  if (!HEX.test(r.classId)) r.fix.push('no valid Classroom ID in ' + letter_(C.CLASS_ID) + sheetRow);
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

var CLEAN_TIME = /^(\d{1,2}):(\d{2})\s*(AM|PM)(?= - |$)/i;
/** "09:00 AM - 12:00 PM" -> 540, or null when it is written in another way */
function cleanTime_(raw) { var m = raw.match(CLEAN_TIME); return m ? (Number(m[1]) % 12 + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]) : null; }
/** How often each start time is clearly written in the test sheet: { 540: 256, 840: 32 } */
function usual_(shown) {
  var n = {};
  shown.forEach(function (r) { var t = cleanTime_(String(r[C.TIME]).trim()); if (t !== null) n[t] = (n[t] || 0) + 1; });
  return n;
}
/**
 * The start time in minutes, or null. In a mistyped cell the first time is the start, what comes after it does not count: "9:00 :1200 PM" is 9:00.
 * Morning or evening is never guessed: it is the one the other exams of the sheet have at that hour (owner, 23-Dec-2026). No such exam, or as many of both = null.
 */
function start_(raw, usual) {
  var clean = cleanTime_(raw);
  if (clean !== null) return clean;
  var m = raw.match(/^\D*?(\d{1,2})(?:\s*[:.]\s*(\d{2})|(\d{2}))?(?!\d)\s*(?:o.?clock)?\s*([ap])?/i);
  if (!m) return null;
  var h = Number(m[1]), n = Number(m[2] || m[3] || 0);
  if (h > 23 || n > 59 || (m[4] && (h < 1 || h > 12))) return null;
  if (m[4]) return (h % 12 + (/p/i.test(m[4]) ? 12 : 0)) * 60 + n;
  if (h > 12) return h * 60 + n;
  var early = h % 12 * 60 + n, am = usual[early] || 0, pm = usual[early + 720] || 0;
  return am === pm ? null : am > pm ? early : early + 720;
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

/** "21-Dec-2026" -> "2026-12-21"; '' when it is no such date */
function dayKey_(s) {
  var d = String(s).trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/), m = d ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(d[2]) : -1;
  return m < 0 || m % 3 ? '' : d[3] + '-' + ('0' + (m / 3 + 1)).slice(-2) + '-' + ('0' + d[1]).slice(-2);
}

/**
 * The start time the owner chose in the extension or in Telegram (owner, 23-Dec-2026) is kept in the remarks of the Test Log, so that every computer and every
 * runner sees it: "Time chosen by the owner: 10:00 (sheet 09:00)". It counts as long as the test sheet still gives the time in brackets.
 */
var CHOSEN = /Time chosen by the owner: (\d\d:\d\d) \(sheet (\d\d:\d\d)\)/;
function name_(s) { return String(s).trim().toLowerCase(); }
function hm_(mins) { return ('0' + Math.floor(mins / 60)).slice(-2) + ':' + ('0' + mins % 60).slice(-2); }
function chosen_(ss) {
  var map = {};
  rowsOf_(tab_(ss, T.LOG), 2, 9).forEach(function (v) {
    var day = dayKey_(v[1]), m = v[8].match(CHOSEN);
    if (day && m) map[v[2] + '|' + name_(v[4]) + '|' + day] = { time: m[1], sheet: m[2], text: m[0] };
  });
  return map;
}
/** A new remark that keeps the chosen time of the old one. */
function remark_(note, old) { var m = String(old || '').match(CHOSEN); return m && !CHOSEN.test(note) ? note + '; ' + m[0] : note; }
/** tests = [{ classId, testId, start, time }], start as in the Upload Plan now, time = 'HH:MM'. The sheet's own time takes the choice away. Returns the tests that are not in the plan. */
function testingTimes_(ss, tests) {
  var plan = rowsOf_(ss.getSheetByName(T.PLAN), T.FIRST_ROW, HEAD.length), now = new Date(), sh = tab_(ss, T.LOG);
  var jobs = tests.map(function (t) { return { t: t, p: plan.filter(function (r) { return r[4] === t.classId && r[13] === t.testId && r[7] === t.start; })[0] }; });
  var bad = jobs.filter(function (j) { return !j.p || !HEX.test(j.t.testId) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(j.t.time); });
  if (bad.length) return bad.map(function (j) { return j.p ? j.p[5] : String(j.t.testId); });
  jobs.forEach(function (j) {
    var t = j.t, p = j.p, m = p[18].match(CHOSEN), sheet = m ? m[2] : t.start.slice(11, 16), had = logRow_(ss, t, p);
    var text = t.time === sheet ? '' : 'Time chosen by the owner: ' + t.time + ' (sheet ' + sheet + ')';
    if (had) {
      var rest = had.v[8].replace(CHOSEN, '').replace(/[;\s]+$/, '');
      sh.getRange(had.row, 9).setNumberFormat('@').setValue(text ? (rest ? rest + '; ' : '') + text : rest);
    } else if (text) addLog_(sh, t, p, now, ['', 'No', text]);
  });
  SpreadsheetApp.flush();
  return [];
}

/** Listing ID of every Test Log row marked Yes: class | test name | yyyy-MM-dd */
function logStatus_(ss) {
  var map = {};
  tab_(ss, T.LOG).getDataRange().getDisplayValues().slice(1).forEach(function (v) {
    var day = dayKey_(v[1]);
    if (day && v[7].trim() === 'Yes') map[v[2].trim() + '|' + v[4].trim().toLowerCase() + '|' + day] = v[6].trim().toLowerCase();
  });
  return map;
}

/* ---------------------------------------------------------------- the Upload Plan tab */

function planTab_(ss) {
  var sh = ss.getSheetByName(T.PLAN);
  if (sh) return sh;
  sh = ss.insertSheet(T.PLAN, ss.getNumSheets());
  sh.setTabColor('#f4b400');
  sh.getRange('A1').setValue('Test Scheduling Planner - upload plan. Source: ' + T.DUMP + ' and Test Log.').setFontWeight('bold').setFontSize(13);
  sh.getRange('A2').setValue(T.BOOK ? 'Last filled' : 'Tick to rebuild now'); // with BOOK the extension rebuilds it at every start
  if (!T.BOOK) sh.getRange('B2').insertCheckboxes();
  sh.getRange('A3').setValue('Rule check');
  sh.getRange(T.FIRST_ROW - 1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#fff2cc');
  sh.setFrozenRows(T.FIRST_ROW - 1);
  sh.setColumnWidth(1, 130).setColumnWidth(2, 95).setColumnWidth(3, 250).setColumnWidth(8, 150).setColumnWidth(10, 150).setColumnWidth(13, 260).setColumnWidth(19, 320);
  return sh;
}

function logTab_(ss) {
  if (ss.getSheetByName(T.LOG)) return;
  var sh = ss.insertSheet(T.LOG, ss.getNumSheets());
  sh.getRange(1, 1, 1, 9).setValues([LOG_HEAD])
    .setFontWeight('bold').setBackground('#1e7e34').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  [90, 90, 180, 230, 215, 180, 185, 85, 600].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
}

/** The last tests of this centre that are over, for the button Test sample. A tab that somebody made by hand is left alone. */
function sampleTab_(ss, from) {
  var sh = ss.getSheetByName(T.SAMPLE), mark = 'SAMPLE ONLY - made by Set up. For the button Test sample in V-Tools. Nothing in this tab is ever uploaded.';
  if (sh && String(sh.getRange('A1').getValue()) !== mark) return;
  if (!sh) sh = ss.insertSheet(T.SAMPLE, ss.getNumSheets());
  var today = Utilities.formatDate(new Date(), T.TZ, 'yyyy-MM-dd');
  var rows = buildRows_(from, addDays_(today, -30), addDays_(today, -1)).filter(function (r) { return !r.fix.length; });
  rows = rows.sort(function (a, b) { return a.key < b.key ? 1 : -1; }).slice(0, 4).map(function (r) { return ['Ready', r.key, r.cls].concat(r.csv, [r.notes.join('; '), '']); });
  sh.getRange('A1').setValue(mark).setFontWeight('bold');
  sh.getRange(4, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#f4b400');
  sh.getRange(5, 1, 4, HEAD.length).clearContent();
  if (rows.length) { sh.getRange(5, 1, rows.length, HEAD.length).setNumberFormat('@').setValues(rows); sh.setRowHeightsForced(5, rows.length, 24); }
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
// Two web apps use this file. The owner's own: Execute as me, access ONLY MYSELF. The shared one is a separate project: Execute as the
// USER ACCESSING it, so it can open only what that person can open, and the owner's sheets and keys stay out of it. The extension calls it after it has seen each test live, linked, not cancelled and
// with the right times in V-Tools. The one-time key from doGet keeps other websites from sending anything here.

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  if (e && e.parameter && e.parameter.page) return ContentService.createTextOutput('Google is connected. Close this tab and go back to the Set up page.');
  var key = Utilities.getUuid();
  CacheService.getUserCache().put('key:' + key, '1', 300);
  return json_({ key: key });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents), cache = CacheService.getUserCache(), k = 'key:' + body.key;
    if (cache.get(k) !== '1') return json_({ error: 'The key is not valid any more. Please try again.' });
    cache.remove(k);
    if (body.do === 'connect') return json_(connect_(body.book));
    if (body.do === 'setup') return json_(setup_(body.book));
    useBook_(body.book);
    if (body.do === 'build') return json_(testingBuildPlan() ? { ok: true } : { error: 'The sheet is busy. Please try again.' });
    if (!body.tests.length) return json_({ tests: [] }); // the extension only asks if writing works
    var lock = LockService.getUserLock(), out;
    if (!lock.tryLock(30000)) return json_({ error: 'The sheet is busy. Please try again.' });
    if (body.do === 'times') {
      try { out = testingTimes_(open_(T.SHEET_ID, 'work sheet'), body.tests); } finally { lock.releaseLock(); }
      if (out.length) return json_({ error: 'The upload plan has changed: ' + out.join(', ') + '. Please start again.' });
      return json_(testingBuildPlan() ? { ok: true } : { error: 'The sheet is busy. Please try again.' });
    }
    try { out = (body.do === 'csv' ? testingCsv_ : testingRecord_)(open_(T.SHEET_ID, 'work sheet'), body.tests); } finally { lock.releaseLock(); }
    if (body.do === 'csv') return json_({ tests: out });
    testingBuildPlan();
    return json_({ tests: out });
  } catch (err) { return json_({ error: String(err.message || err) }); }
}

/** One CSV row (15 cells): the Upload Plan's values, with the Listing ID and the Joining Grace Time (30 or 180) that the extension sends. Without a grace time the plan's own stays. */
function csvRow_(o) {
  var v = o.p.slice(3, 18);
  v[0] = o.t.id || '';
  if ([30, 180].indexOf(o.t.grace) >= 0) v[5] = String(o.t.grace);
  return v;
}

/** tests = [{ classId, testId, start, id, grace }]. Only tests of the upload plan are accepted. Returns [{ title, ok, tab, why }]. */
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
    rowsOf_(sh, 3, 15).forEach(function (r, i) { if (!hit && r[1] === t.classId && r[10] === t.testId && r[4] === t.start) hit = { sheet: sh, row: i + 3, id: r[0], v: r }; });
  });
  return hit;
}

/**
 * The CSV of a check, in the work sheet, before any upload (owner, 23-Dec-2026). tests = [{ classId, testId, start, id, grace }], id = the live Listing ID or ''.
 * Every value but the Listing ID and the grace time (chosen in the extension: 30 or 180, owner, 23-Dec-2026) comes from the Upload Plan. A test that is already in a VLC_Classroom_* tab is updated there, so it is never in twice.
 * done = already scheduled in V-Tools. The others get a row in the Test Log that says No (see logWait_), like the other runners do.
 * Returns [{ title, ok, tab, why }], after reading everything back.
 */
function testingCsv_(ss, tests) {
  var plan = rowsOf_(ss.getSheetByName(T.PLAN), T.FIRST_ROW, HEAD.length), now = new Date(), fresh = [], moved = [];
  var equal = function (a, b) { return a.map(squash_).join('|') === b.map(squash_).join('|'); };
  var out = tests.map(function (t) {
    var p = plan.filter(function (r) { return r[4] === t.classId && r[13] === t.testId && r[7] === t.start; })[0], o = { t: t, p: p };
    if (!p || (t.id && !HEX.test(t.id)) || !HEX.test(t.testId)) return { title: String(t.testId), ok: false, why: 'not in the upload plan' };
    var at = findUpload_(ss, t), old = at ? null : findMoved_(ss, t, p, plan, now);
    if (old && old.fits) at = old; else if (old) moved.push(o);
    if (!at) fresh.push(o); else if (!equal(at.v, csvRow_(o))) putUpload_(at.sheet, at.row, csvRow_(o), p[2]);
    if (!t.done) logWait_(ss, t, p, now);
    return { title: p[5], t: t, p: p };
  });
  if (fresh.length) newUpload_(ss, fresh, now);
  moved.forEach(function (o) { var old = findUpload_(ss, o.t) && findMoved_(ss, o.t, o.p, plan, now); if (old) old.sheet.deleteRow(old.row); }); // only after the new row is there
  SpreadsheetApp.flush();
  return out.map(function (o) { // read back
    if (!o.t) return o;
    var at = findUpload_(ss, o.t), ok = !!at && equal(at.v, csvRow_(o));
    return { title: o.title, ok: ok, tab: at ? at.sheet.getName() : '', why: ok ? '' : 'could not be read back' };
  });
}

/** The same class and Test ID with another start time that the plan does not have any more, and that is not over: the exam was moved. fits = its tab covers the new day. */
function findMoved_(ss, t, p, plan, now) {
  var hit = null, today = Utilities.formatDate(now, T.TZ, 'yyyy-MM-dd'), key = function (s) { var d = s.match(/^(\d\d).(\d\d).(\d{4})/); return d ? d[3] + '-' + d[2] + '-' + d[1] : ''; };
  ss.getSheets().forEach(function (sh) {
    var m = sh.getName().match(/^VLC_Classroom_(\d\d-\d\d-\d{4})_to_(\d\d-\d\d-\d{4})_/);
    if (hit || !m) return;
    rowsOf_(sh, 3, 15).forEach(function (r, i) {
      if (hit || r[1] !== t.classId || r[10] !== t.testId || r[4] === t.start || key(r[4]) < today) return;
      if (plan.some(function (x) { return x[4] === r[1] && x[13] === r[10] && x[7] === r[4]; })) return;
      hit = { sheet: sh, row: i + 3, id: r[0], v: r, fits: key(m[1]) <= p[1] && p[1] <= key(m[2]) };
    });
  });
  return hit;
}

function putUpload_(sh, row, v, cls) {
  sh.getRange(row, 1, 1, 15).setNumberFormat('@').setValues([v]);
  sh.getRange(row, 6).setNumberFormat('0').setValue(Number(v[5]));
  sh.getRange(row, 2).setNote(cls);
}

/** No tab has these tests yet: make one from the newest VLC_Classroom_* tab, so it looks the same (SOP section 4). */
function newUpload_(ss, fresh, now) {
  var dmy = function (k) { return k.split('-').reverse().join('-'); }, days = fresh.map(function (x) { return x.p[1]; }).sort();
  var name = 'VLC_Classroom_' + dmy(days[0]) + '_to_' + dmy(days[days.length - 1]) + '_' + Utilities.formatDate(now, T.TZ, 'dd-MM-yyyy');
  var old = ss.getSheets().filter(function (x) { return /^VLC_Classroom_/.test(x.getName()); })[0], sh = ss.getSheetByName(name);
  if (!sh && !old) sh = firstUpload_(ss, name);
  if (!sh) {
    sh = old.copyTo(ss).setName(name);
    var had = sh.getLastRow() - 2;
    if (had > 0) sh.getRange(3, 1, had, 15).clearContent().clearNote();
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(old.getIndex());
  }
  fresh.forEach(function (x) {
    var row = Math.max(sh.getLastRow() + 1, 3), to = sh.getRange(row, 1, 1, 15);
    if (row > 4) sh.getRange(row % 2 ? 3 : 4, 1, 1, 15).copyTo(to, { formatOnly: true });
    putUpload_(sh, row, csvRow_(x), x.p[2]);
  });
}

/** The very first CSV tab of a new work sheet, with the headings of the V-Tools template. */
function firstUpload_(ss, name) {
  var sh = ss.insertSheet(name, 0), date = 'format: dd/mm/yy HH24:MM';
  sh.getRange(1, 1, 1, 15).setValues([HEAD.slice(3, 18)]).setFontWeight('bold').setBackground('#00b050').setFontColor('#ffffff');
  sh.getRange(2, 1, 1, 15).setValues([['Leave this empty for a new listing that needs to be added', 'Valid classroomID or comma separated classroomIDs.', 'Let us follow a good naming scheme here',
    'REGULAR/BENCHMARK-TYPE/MOCK/MISC', date, 'e.g. 10', date, 'comma separated list of valid subject names', 'FULL/OPEN', 'For Open Syllabus type, below entry is mandatory', 'valid TestID', 'Y/N',
    'No of days Subjective test will be available to attempt', '', 'Y/N']]).setFontStyle('italic').setFontSize(9).setBackground('#e2efda').setWrap(true);
  sh.getRange(3, 1, 1, 15).setBackground('#f0fff4');
  sh.setFrozenRows(2);
  [220, 220, 220, 220, 160, 165, 160, 220, 95, 320, 175, 100, 220, 60, 120].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  return sh;
}

function logDay_(key) { return Utilities.formatDate(new Date(key + 'T12:00:00+05:30'), T.TZ, 'dd-MMM-yyyy'); }
function logRow_(ss, t, p) {
  var day = logDay_(p[1]), all = rowsOf_(tab_(ss, T.LOG), 2, 9).map(function (v, i) { return { row: i + 2, v: v }; });
  all = all.filter(function (x) { return x.v[2] === t.classId && ('0' + x.v[1]).slice(-11) === day; });
  return all.filter(function (x) { return x.v[5].toLowerCase() === t.testId; })[0] || all.filter(function (x) { return x.v[4].toLowerCase() === p[5].toLowerCase(); })[0];
}
function logId_(ss, t, p, stamp, now) {
  var sh = tab_(ss, T.LOG), had = logRow_(ss, t, p);
  if (had && had.v[6] === t.id && had.v[7] === 'Yes' && had.v[5] === t.testId) return; // already right: leave the remark alone
  var note = 'Scheduled; found in V-Tools by the Test Scheduling Planner ' + stamp + ' (Linked=Yes, Cancelled=No; start ' + t.start + ')' +
    (had && HEX.test(had.v[6]) && had.v[6] !== t.id ? '; replaces Listing ID ' + had.v[6] : '');
  if (had) { sh.getRange(had.row, 6, 1, 4).setNumberFormat('@').setValues([[t.testId, t.id, 'Yes', remark_(note, had.v[8])]]); return; }
  addLog_(sh, t, p, now, [t.id, 'Yes', note]);
}
/**
 * A test that is in the CSV but not scheduled yet: the daily Listing ID check wants a Test Log row for it, so it gets one with No.
 * Yes with a Listing ID, while V-Tools has only a cancelled listing (t.id is ''), goes back to No. Otherwise that check would put the cancelled ID into the CSV again.
 */
function logWait_(ss, t, p, now) {
  var sh = tab_(ss, T.LOG), had = logRow_(ss, t, p), note = 'Not scheduled yet; CSV made by the Test Scheduling Planner ' + Utilities.formatDate(now, T.TZ, 'dd-MMM HH:mm');
  if (!had) addLog_(sh, t, p, now, ['', 'No', note]);
  else if (had.v[7] === 'Yes' && !t.id && HEX.test(had.v[6])) sh.getRange(had.row, 6, 1, 4).setNumberFormat('@').setValues([[t.testId, '', 'No', remark_('The old one (' + had.v[6] + ') was cancelled, this will be scheduled as new. ' + note, had.v[8])]]);
  else if (had.v[7] !== 'Yes' && had.v[5] !== t.testId) sh.getRange(had.row, 6).setNumberFormat('@').setValue(t.testId); // the test link came later
}
function addLog_(sh, t, p, now, end) {
  var row = sh.getLastRow() + 1, to = sh.getRange(row, 1, 1, 9);
  if (row > 2) sh.getRange(row - 1, 1, 1, 9).copyTo(to, { formatOnly: true });
  to.setNumberFormat('@').setValues([[Utilities.formatDate(now, T.TZ, 'yyyy-MM-dd'), logDay_(p[1]), t.classId, p[2], p[5], t.testId].concat(end)]);
}
