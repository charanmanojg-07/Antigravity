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
 * Since version 1.10 it can be several centres: all or some zones, and in them all or some centres (owner, 30-Dec-2026). See wanted_.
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
  DAYS: 10,      // how many days the daily runs fill in
  FAR: 90,       // for later dates, chosen in the extension, the plan is filled up to this many days (FAR in decide.js)
  KEEP: 30,      // days that old Test Log rows and CSV tabs are kept
  FIRST_ROW: 6,
  SAMPLE: 'Sample Tests',
  CHANGES: 'V-Tools Changes', // what changed in V-Tools or in the test sheet, and what the owner answered
  BATCHES: 'Batch List', // classroom name, classroom ID: for exams that the test sheet gives to many centres at once (APTS)
  READ_ID: '',   // another test sheet; empty = the tests are in SHEET_ID too
  CENTRE: '',    // empty = every centre in the sheet
  PICK: null,    // { zones, centres }: lists of names, null = all; it counts instead of CENTRE
  BOOK: false    // true = the sheets came from the extension's set-up page
};
// Columns of the test sheet, found by their heading, in any column and in any of the first 20 rows (the sheet differs every year): [name in this file, heading for messages, accepted headings]. The first 8 must be there.
var COLUMNS = [['CENTRE', 'Center Name', 'centername|centrename|center|centre|centernames|centrenames|centers|centres|nameofcenter|nameofcentre|nameofthecenter|nameofthecentre|branchname|branch'], ['CLASS', 'Classroom Name', 'classroomname'], ['CLASS_ID', 'Classroom ID', 'classroomid'],
  ['CURR', 'Curriculum', 'curriculum'], ['NAME', 'Test Name', 'testname'], ['DATE', 'Test Date', 'testdate'], ['TIME', 'Time', 'time|testtime'], ['LINK', 'Test Link', 'testlink'],
  ['DAY', 'Day', 'day'], ['PHY', 'Physics', 'physics'], ['CHEM', 'Chemistry', 'chemistry'], ['MATH', 'Math', 'math|maths|mathematics'], ['BOT', 'Botany/Biology', 'botanybiology|botany|biology'], ['ZOO', 'Zoology', 'zoology'], ['ZONE', 'Zone', 'zone|zonename|zones|region']];
var C = {};
var HEAD = ['Status', 'Exam Date', 'Class', 'Listing ID', 'Classroom Ids*', 'Test Title*', 'Test Type*', 'Test Start Date Time',
  'Joining Grace Time(mins)*', 'Result Date Time', 'Subjects*', 'Syllabus Type*', 'Syllabus', 'Test Id', 'Test Cancelled?',
  'Number of Days Test is Valid', 'tags', 'Jumbling Allowed?', 'Notes', 'AI suggestion (check it yourself)', 'Centre'];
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
    RENAMED = renamed_(ss);
    var from = readBook_(ss), rows = buildRows_(from, today, addDays_(today, T.DAYS), chosen_(ss));
    var log = logStatus_(ss), asked = 0;
    var out = rows.map(function (r) {
      var done = log[r.classId + '|' + r.name.toLowerCase() + '|' + r.key];
      var status = r.fix.length ? 'Needs fixing' : 'Ready';
      if (done && HEX.test(done)) { r.csv[0] = done; status = 'Scheduled'; }
      return [status, r.key, r.cls].concat(r.csv, [r.fix.concat(r.notes).join('; '), r.timeBad && asked++ < 5 ? suggestTime_(r.timeRaw) : '', r.centre]);
    });
    out.sort(function (a, b) { return a[1] + a[2] + a[7] < b[1] + b[2] + b[7] ? -1 : 1; });
    if (sh.getMaxColumns() < HEAD.length) sh.insertColumnsAfter(sh.getMaxColumns(), HEAD.length - sh.getMaxColumns());
    sh.getRange(T.FIRST_ROW - 1, HEAD.length).setValue(HEAD[HEAD.length - 1]).setFontWeight('bold').setBackground('#fff2cc'); // plans made before version 1.10 do not have it
    room_(sh, T.FIRST_ROW + out.length);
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
    sh.getRange('C3').setValue(testingCheckRules(ss, from) + (gone ? '. ' + gone : ''));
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
function testingCheckRules(ss, from) {
  ss = ss || open_(T.SHEET_ID, 'work sheet');
  var same = 0, bad = [], tabs = [], rows = [];
  ss.getSheets().forEach(function (sh) {
    var m = sh.getName().match(/^VLC_Classroom_(\d\d)-(\d\d)-(\d{4})_to_(\d\d)-(\d\d)-(\d{4})_/);
    if (m && sh.getLastRow() >= 3) tabs.push({ sh: sh, from: m[3] + '-' + m[2] + '-' + m[1], to: m[6] + '-' + m[5] + '-' + m[4] });
  });
  if (tabs.length) rows = buildRows_(from || readBook_(ss), tabs.map(function (x) { return x.from; }).sort()[0], tabs.map(function (x) { return x.to; }).sort().pop(), chosen_(ss));
  tabs.forEach(function (x) {
    var mine = {}, sh = x.sh;
    rows.forEach(function (r) { if (r.key >= x.from && r.key <= x.to) mine[r.classId + '|' + r.csv[10]] = r.csv; });
    sh.getRange(3, 1, sh.getLastRow() - 2, 15).getDisplayValues().forEach(function (v) {
      if (!v[1]) return;
      var r = mine[v[1].trim() + '|' + v[10].trim()];
      if (!r) { bad.push(v[2] + ': not found in the planner'); return; }
      var diff = [];
      for (var i = 1; i < 15; i++) if (squash_(v[i]) !== squash_(r[i]) && !(i === 5 && /^(30|180)$/.test(v[i].trim()))) diff.push(HEAD[i + 3]); // the grace time can be chosen
      if (diff.length) bad.push(v[2] + ': ' + diff.join(', ')); else same++;
    });
  });
  var text = 'Rule check against the real upload tabs: ' + same + ' rows identical, ' + bad.length + ' different' + (bad.length ? ' (' + bad.slice(0, 20).join(' | ') + (bad.length > 20 ? ' and ' + (bad.length - 20) + ' more' : '') + ')' : '');
  Logger.log(text);
  return text;
}

/* ---------------------------------------------------------------- whose sheets */

/** b = { read, tab, centre, pick, work } from the extension's set-up page. Without it: the owner's own planner sheet, as above. Set-ups made before version 1.10 have no pick: one centre. */
function useBook_(b) {
  if (!b) return;
  var id = /^[\w-]{20,100}$/;
  if (!id.test(b.read) || !id.test(b.work) || !b.tab || !(b.centre || b.pick)) throw new Error('The set-up is not complete. Open Set up in the extension.');
  T.BOOK = true; T.READ_ID = b.read; T.SHEET_ID = b.work; T.DUMP = String(b.tab);
  choose_(b);
}
/** pick = { zones, centres }: lists of names, or null for all of them. */
function choose_(b) {
  var set = function (list) { if (!list) return null; var o = {}; list.forEach(function (n) { o[plain_(n)] = true; }); return o; };
  T.CENTRE = String(b.centre || '');
  T.PICK = b.pick ? { zones: set(b.pick.zones), centres: set(b.pick.centres) } : null;
}
function plain_(x) { return squash_(x).toLowerCase(); }
/** Is this row of a chosen centre? */
function wanted_(zone, centre) {
  if (!T.PICK) return !T.CENTRE || same_(centre, T.CENTRE);
  return (!T.PICK.zones || T.PICK.zones[plain_(zone)] === true) && (!T.PICK.centres || T.PICK.centres[plain_(centre)] === true);
}

function open_(id, what) {
  try { return SpreadsheetApp.openById(id); } catch (e) {
    throw new Error('The ' + what + ' cannot be opened. Check the link, and that your Google account may open it. If it is an Excel file (.xlsx), open it in Google Sheets first and choose File > Save as Google Sheets.');
  }
}
var OPENED = {}; // the test sheet is opened and read once in a run
function readBook_(ss) { return T.READ_ID && T.READ_ID !== T.SHEET_ID ? OPENED[T.READ_ID] = OPENED[T.READ_ID] || open_(T.READ_ID, 'test sheet') : ss; }
function tab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('The tab ' + name + ' was not found in ' + ss.getName() + '.' + (T.BOOK ? ' Open Set up in the extension and save again.' : ''));
  return sh;
}

/**
 * The tab "V-Tools Changes" (owner, 02-Jan-2027): one row for each change and its answer. The extension and this script read it at every run.
 * A row that is deleted is asked again. Made at the first change, never cleaned up.
 */
var CHANGES_HEAD = ['Date', 'What changed', 'Before', 'Now', 'Answer'];
function changesTab_(ss, make) {
  var sh = ss.getSheetByName(T.CHANGES);
  if (sh || !make) return sh;
  sh = ss.insertSheet(T.CHANGES, ss.getNumSheets());
  sh.getRange(1, 1, 1, 5).setValues([CHANGES_HEAD]).setFontWeight('bold').setBackground('#fff2cc').setNote('Made by the Test Scheduling Planner. Delete a row, and the planner asks that question again.');
  sh.setFrozenRows(1);
  [140, 260, 260, 300, 260].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  return sh;
}
/** All rows: [[what changed, before, now, answer]], the newest last. */
function changes_(ss) {
  var sh = changesTab_(ss, false), last = sh ? sh.getLastRow() : 0;
  if (last < 2) return [];
  if (!same_(sh.getRange(1, 2).getDisplayValue(), CHANGES_HEAD[1])) throw new Error('The tab ' + T.CHANGES + ' looks different. Rename it, then start again.');
  return sh.getRange(2, 2, last - 1, 4).getDisplayValues().map(function (r) { return r.map(function (c) { return c.trim(); }); }).filter(function (r) { return r[0]; });
}
/** Adds rows that are not there yet. An older answer to the same question is replaced. Returns all rows. */
function addChanges_(ss, add) {
  add = (add || []).slice(0, 50).map(function (r) { return [0, 1, 2, 3].map(function (i) { return String(r[i] === undefined || r[i] === null ? '' : r[i]).replace(/\s+/g, ' ').trim().slice(0, 300); }); }).filter(function (r) { return r[0]; });
  if (!add.length) return changes_(ss);
  changes_(ss); // a tab with another layout is left alone
  var sh = changesTab_(ss, true), now = Utilities.formatDate(new Date(), T.TZ, 'dd-MMM-yyyy HH:mm');
  add.forEach(function (r) {
    var had = changes_(ss), row = had.length + 2;
    if (had.some(function (x) { return x.join('|') === r.join('|'); })) return;
    row = Math.max(row, sh.getLastRow() + 1);
    room_(sh, row);
    sh.getRange(row, 1, 1, 5).setNumberFormat('@').setValues([[now].concat(r.map(function (c) { return /^[=+]/.test(c) ? "'" + c : c; }))]); // never a formula
  });
  SpreadsheetApp.flush();
  return changes_(ss);
}
/** Headings of the test sheet that the owner has named: { heading for messages: plain words of the new heading }. They count only when the usual heading is not there. */
var RENAMED = {}, SHEET_COLUMN = 'Sheet column';
function renamed_(ss) {
  var out = {};
  changes_(ss).forEach(function (r) { if (r[0] === SHEET_COLUMN && r[2]) out[r[1]] = plain_(r[2]); });
  return out;
}

function columns_(head) {
  var c = {}, names = head.map(function (h) { return String(h).toLowerCase().replace(/[^a-z]/g, ''); }), full = head.map(plain_);
  COLUMNS.forEach(function (x) { x[2].split('|').forEach(function (n) { if (c[x[0]] === undefined && names.indexOf(n) >= 0) c[x[0]] = names.indexOf(n); }); if (c[x[0]] === undefined && RENAMED[x[1]] && full.indexOf(RENAMED[x[1]]) >= 0) c[x[0]] = full.indexOf(RENAMED[x[1]]); });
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
function same_(a, b) { return plain_(a) === plain_(b); }

/** Which tabs of this sheet hold tests, newest first, and the centres in each, with their zone if the tab has such a column. Changes nothing. */
function connect_(b) {
  var ss = open_(b.read, 'test sheet'), tabs = [], near = null;
  ss.getSheets().forEach(function (sh) {
    var last = sh.getLastRow();
    if (last < 2 || sh.isSheetHidden()) return;
    var h = heading_(sh.getRange(1, 1, Math.min(last, 20), sh.getLastColumn()).getDisplayValues()), c = h.c, gone = h.gone, top = h.row + 2, n = last - top + 1, latest = 0, centres = [], had = {};
    if (n < 1) return;
    if (gone.length) { if (!near || gone.length < near.gone.length) near = { tab: sh.getName(), gone: gone }; return; }
    sh.getRange(top, c.DATE + 1, n, 1).getValues().forEach(function (v) { if (v[0] instanceof Date && +v[0] > latest) latest = +v[0]; });
    var zones = c.ZONE === undefined ? null : sh.getRange(top, c.ZONE + 1, n, 1).getDisplayValues();
    sh.getRange(top, c.CENTRE + 1, n, 1).getDisplayValues().forEach(function (v, i) {
      var name = squash_(v[0]), zone = zones ? squash_(zones[i][0]) : '', k = plain_(zone) + '|' + plain_(name);
      if (!name) return;
      if (had[k]) { had[k].tests++; return; }
      had[k] = { name: name, tests: 1 };
      if (zones) had[k].zone = zone;
      centres.push(had[k]);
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
  var must = [[T.PLAN, T.FIRST_ROW - 1, HEAD.slice(0, 20)], [T.LOG, 1, LOG_HEAD], [T.SAMPLE, 4, HEAD.slice(0, 19)]];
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
  T.READ_ID = b.read; T.DUMP = String(b.tab);
  choose_(b);
  var from = open_(b.read, 'test sheet'), s = source_(from), mine = s.date.filter(function (d, i) { return wanted_(s.zone[i], s.centre[i]) && String(s.name[i]).trim(); });
  if (!mine.length) throw new Error('No tests of ' + b.centre + ' were found in the tab ' + b.tab + '. Connect the test sheet again.');
  var fresh = !b.work, ss = fresh ? SpreadsheetApp.create('Test Scheduling Planner - ' + String(b.centre).slice(0, 80)) : open_(b.work, 'work sheet'), first = ss.getSheets()[0];
  useBook_({ read: b.read, tab: b.tab, centre: b.centre, pick: b.pick, work: ss.getId() });
  var had = already_(ss);
  planTab_(ss); logTab_(ss); sampleTab_(ss, from);
  if (fresh) ss.deleteSheet(first);
  if (!testingBuildPlan()) throw new Error('The sheet is busy. Please save again.');
  return { work: T.SHEET_ID, title: ss.getName(), control: !!ss.getSheetByName('Automation Control'), had: had,
    made: [T.PLAN, T.LOG, T.SAMPLE].filter(function (n) { return had.indexOf(n) < 0; }), built: String(ss.getSheetByName(T.PLAN).getRange('C2').getValue()),
    undated: mine.filter(function (d) { return !(d instanceof Date); }).length };
}

/* ---------------------------------------------------------------- the rules */

/**
 * The test sheet can have more than 20,000 rows. So only these columns are read in full, once in a run; whole rows only for the tests that are needed (rowsAt_).
 * { sh, c, top (first row below the headings), width, zone, centre, name, date, time (as shown) }
 */
var SOURCE = null;
/** Quarterly, half-yearly and pre-final exams (QT, HY, PF-1, PF-2) are never scheduled by the planner (owner, 30-Dec-2026). Their names are left out here, so no other part sees them;
 * off = these rows, only so that rule A does not put another exam of the class on the same morning. */
var IGNORED = /^\s*(QT|HY|PF)(?![a-z])|\bquarterly\b|\bhalf[\s-]*yearly\b|\bpre[\s-]*finals?\b/i;
function source_(ss) {
  if (SOURCE && SOURCE.ss === ss && SOURCE.tab === T.DUMP) return SOURCE;
  var sh = tab_(ss, T.DUMP), last = sh.getLastRow(), h = heading_(sh.getRange(1, 1, Math.max(1, Math.min(last, 20)), Math.max(1, sh.getLastColumn())).getDisplayValues()), c = h.c, top = h.row + 2, n = last - top + 1;
  if (h.gone.length) {
    var e = new Error('The tab ' + T.DUMP + ' has no column ' + h.gone.join(', ') + '.');
    if (h.gone.length < 4) { // the heading row is there, so a heading was changed: the extension asks the owner which one
      var used = Object.keys(c).map(function (k) { return c[k]; }), line = sh.getRange(h.row + 1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
      e.need = { tab: T.DUMP, name: h.gone[0], heads: line.filter(function (x, i) { return String(x).trim() && used.indexOf(i) < 0; }).map(squash_) };
    }
    throw e;
  }
  var col = function (name, shown) {
    if (n < 1 || c[name] === undefined) return [];
    var r = sh.getRange(top, c[name] + 1, n, 1);
    return (shown ? r.getDisplayValues() : r.getValues()).map(function (v) { return v[0]; });
  };
  SOURCE = { ss: ss, tab: T.DUMP, sh: sh, c: c, top: top, width: Math.max.apply(null, Object.keys(c).map(function (k) { return c[k]; })) + 1,
    zone: col('ZONE'), centre: col('CENTRE'), name: col('NAME'), date: col('DATE'), time: col('TIME', true) };
  SOURCE.off = SOURCE.name.map(function (x) { return IGNORED.test(x); });
  SOURCE.name = SOURCE.name.map(function (x, i) { return SOURCE.off[i] ? '' : x; });
  SOURCE.usual = usual_(SOURCE.time);
  return SOURCE;
}
/** Whole rows of the test sheet: { index: values }. Rows close together are read in one go. */
function rowsAt_(s, list) {
  var out = {}, from = 0;
  list.forEach(function (x, j) {
    if (j + 1 < list.length && list[j + 1] - x <= 100) return;
    s.sh.getRange(s.top + list[from], 1, x - list[from] + 1, s.width).getValues().forEach(function (v, i) { out[list[from] + i] = v; });
    from = j + 1;
  });
  return out;
}

/** times = the start times the owner chose, from chosen_(). They win over the time in the test sheet and over rules A and D. */
function buildRows_(ss, from, to, times) {
  var s = source_(ss), keys = {}, list = [];
  C = s.c;
  s.date.forEach(function (d, i) {
    if (!(d instanceof Date) || isNaN(d)) return;
    var key = new Date(+d + 198e5).toISOString().slice(0, 10); // the day in India (T.TZ)
    if (key < from || key > to || !s.off[i] && !String(s.name[i]).trim() || !wanted_(s.zone[i], s.centre[i])) return;
    keys[i] = key;
    list.push(i);
  });
  var v = rowsAt_(s, list), rows = [], nine = {}, taken = {};
  list.forEach(function (i) {
    if (s.off[i]) { var o = oneRow_(v[i], '', keys[i], String(s.time[i]).trim(), s.top + i, s.usual); if (o.mins === 540) nine[o.classId + '|' + o.key] = true; return; }
    ofBatches_(v[i]).forEach(function (row) { rows.push(oneRow_(row, String(row[C.NAME]).trim(), keys[i], String(s.time[i]).trim(), s.top + i, s.usual)); });
  });
  // Rule A: second 09:00 test of the same class on the same day moves to 14:00 (sheet order; a pre-final and such at 09:00 counts as the first)
  rows.forEach(function (r) {
    var k = r.classId + '|' + r.key;
    if (r.mins === 540) { if (nine[k]) { r.mins = 840; r.notes.push('Rule A: moved to 14:00'); } else nine[k] = true; }
    var pick = times && times[r.classId + '|' + name_(r.name) + '|' + r.key];
    var result = pick && pick.result;
    if (pick && pick.ruleB && r.mins === 1080) pick = pick.ruleB;
    if (pick && pick.sheet === hm_(r.mins)) { r.mins = Number(pick.time.slice(0, 2)) * 60 + Number(pick.time.slice(3)); r.notes.push(pick.text); } // the sheet's time has changed since: the choice is over
    if (result && resultOk_(r.name, stamp_(r.key, 0, r.mins), result)) { r.result = result; r.notes.push('Result chosen by the owner: ' + result); } // otherwise the usual rule
    if (taken[k + '|' + r.mins]) r.fix.push('two tests of this class at the same time'); else taken[k + '|' + r.mins] = true;
    r.csv = csv_(r);
  });
  return rows;
}

/** The batch list of the work sheet: [{ name, id }], every class once. The tab Batch List, or a tab the owner has with "batch" and "classroom id" in its name. */
var LIST = null;
function batches_() {
  if (LIST && LIST.of === T.SHEET_ID) return LIST.list;
  var ss = open_(T.SHEET_ID, 'work sheet'), seen = {}, list = [];
  var sh = ss.getSheetByName(T.BATCHES) || ss.getSheets().filter(function (x) { return /batch/i.test(x.getName()) && /classroom id/i.test(x.getName()); })[0];
  var v = sh && sh.getLastRow() > 1 ? sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues() : [];
  var c = { top: -1 };
  v.slice(0, 3).forEach(function (r, i) {
    var h = r.map(function (x) { return x.toLowerCase().replace(/[^a-z]/g, ''); }), at = function (names) { return names.reduce(function (n, x) { return n >= 0 ? n : h.indexOf(x); }, -1); };
    var name = at(['newyearbatches', 'classroomname', 'batchname', 'classname']), id = at(['classroomid', 'classroomids']);
    if (c.top < 0 && name >= 0 && id >= 0) c = { top: i, name: name, id: id };
  });
  if (c.top >= 0) v.slice(c.top + 1).forEach(function (r, i) {
    var name = squash_(r[c.name]), id = r[c.id].trim().toLowerCase();
    if (name && HEX.test(id) && !seen[id]) { seen[id] = true; list.push({ name: name, id: id, row: c.top + 2 + i }); }
  });
  LIST = { of: T.SHEET_ID, list: list, c: c };
  return list;
}
/**
 * An exam without a Classroom ID, given to a group like "Manthan&Sankal JEE Batches" (zone and centre APTS), becomes one row for each class of the batch list that belongs to the group.
 * The same rule as in the owner's CSV Generator: the group's name is in the class name, and the curriculum too. Nothing fits = the row stays as it is and needs fixing.
 */
function ofBatches_(row) {
  var group = String(row[C.CLASS]).toLowerCase(), curr = String(row[C.CURR]).toLowerCase().replace(/[^a-z0-9]/g, ''), words = [];
  if (clean_(row[C.CLASS_ID]) || !group.trim() || !curr) return [row];
  [['sankal', 'sankalp'], ['manthan', 'manthan'], ['dhristi', 'dhristi'], ['drishti', 'dhristi']].forEach(function (x) { if (group.indexOf(x[0]) >= 0) words.push(x[1]); });
  if (!words.length) words = group.split(/[^a-z0-9]+/).filter(function (x) { return x.length >= 4 && !/^(batch|batches|neet|eapcet|apts|adilabad)$/.test(x); });
  var fits = batches_().filter(function (b) {
    var name = b.name.toLowerCase();
    return words.some(function (w) { return name.indexOf(w) >= 0; }) && name.split(/[^a-z0-9]+/).indexOf(curr) >= 0;
  });
  var mine = batches_().filter(function (b) { return same_(b.name, row[C.CLASS]); }); // the row names one class, only its ID is empty
  if (mine.length) fits = mine;
  return !fits.length ? [row] : fits.map(function (b) { var copy = row.slice(); copy[C.CLASS] = b.name; copy[C.CLASS_ID] = b.id; copy.group = squash_(row[C.CLASS]); return copy; });
}
/**
 * A classroom list uploaded on the set-up page, [[classroom name, classroom ID]], goes into the tab Batch List at once (owner, 30-Dec-2026). It is added to the classrooms that are there:
 * the same classroom ID gets the new name, nothing is taken away. A list the owner made in another tab is copied in first and stays as it is.
 */
function batchTab_(ss, list) {
  var rows = (list || []).map(function (r) { return { name: squash_(r[0]), id: String(r[1] || '').trim().toLowerCase() }; });
  if (!rows.length || rows.length > 5000) throw new Error(rows.length ? 'The classroom list has more than 5,000 rows.' : 'The classroom list is empty.');
  if (rows.some(function (r) { return !r.name || !HEX.test(r.id); })) throw new Error('The classroom list has a row without a classroom name or without a correct classroom ID.');
  var have = {}, add = [], sh = ss.getSheetByName(T.BATCHES), old = batches_(), c = sh && LIST.c;
  if (sh && sh.getLastRow() && c.top < 0) throw new Error('The tab ' + T.BATCHES + ' has no headings Classroom Name and Classroom ID. Put them in its first row, or rename that tab. Nothing was added.');
  old.forEach(function (b) { have[b.id] = b; });
  var fresh = rows.filter(function (r) { return !have[r.id]; });
  if (!sh || !sh.getLastRow()) { // a new tab: the headings, and the owner's list from the other tab
    sh = sh || ss.insertSheet(T.BATCHES, ss.getNumSheets());
    c = { name: 0, id: 1 };
    sh.getRange(1, 1, 1, 2).setValues([['Classroom Name', 'Classroom ID']]).setFontWeight('bold').setBackground('#f4b400');
    var given = {}; rows.forEach(function (r) { given[r.id] = r.name; });
    add = old.map(function (b) { return { name: given[b.id] || b.name, id: b.id }; }).concat(fresh);
  } else {
    rows.forEach(function (r) { if (have[r.id] && have[r.id].name !== r.name) sh.getRange(have[r.id].row, c.name + 1).setValue(r.name); });
    add = fresh;
  }
  if (add.length) {
    var top = sh.getLastRow() + 1;
    room_(sh, top + add.length - 1);
    [['name', c.name], ['id', c.id]].forEach(function (x) { sh.getRange(top, x[1] + 1, add.length, 1).setNumberFormat('@').setValues(add.map(function (b) { return [b[x[0]]]; })); });
  }
  LIST = null;
  return { fresh: fresh.length, total: old.length + fresh.length };
}

function oneRow_(row, name, key, timeRaw, sheetRow, usual) {
  var r = { name: name, key: key, cls: String(row[C.CLASS]).trim(), classId: String(row[C.CLASS_ID]).trim(), centre: squash_(row[C.CENTRE]), timeRaw: timeRaw, notes: [], fix: [] };
  var curr = String(row[C.CURR]);
  var start = start_(timeRaw, usual);
  r.timeBad = start === null;
  r.mins = r.timeBad ? 540 : start;
  if (r.timeBad) r.fix.push('time in ' + letter_(C.TIME) + sheetRow + ' cannot be read, 09:00 assumed');
  else if (cleanTime_(timeRaw) === null) r.notes.push('time in ' + letter_(C.TIME) + sheetRow + ' read as ' + hm_(start) + ', like the other exams');
  if (/eklavya/i.test(name) && /neet/i.test(curr) && r.mins >= 720 && r.mins < 1020) { r.mins = 540; r.notes.push('Rule D: moved to 09:00'); }
  r.special = UT.test(name);
  r.sunday = /^sun/i.test(String(row[C.DAY]).trim()) || new Date(key + 'T00:00:00Z').getUTCDay() === 0;
  if (r.sunday && !JMMT.test(name)) r.fix.push('exam is on a Sunday'); // JMMT tests are held on Sundays too (owner, 30-Dec-2026)
  r.testId = testId_(row[C.LINK]);
  if (!HEX.test(r.testId)) r.fix.push('no valid test link in ' + letter_(C.LINK) + sheetRow); // Rule C
  if (!HEX.test(r.classId)) r.fix.push('no valid Classroom ID in ' + letter_(C.CLASS_ID) + sheetRow + (r.classId ? '' : ', and no class of the batch list fits'));
  if (row.group) r.notes.push('exam for ' + row.group + ', class from the batch list');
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

var UT = /^UT(-| |$)/i;
var CLEAN_TIME = /^(\d{1,2}):(\d{2})\s*(AM|PM)(?= - |$)/i;
/** "09:00 AM - 12:00 PM" -> 540, or null when it is written in another way */
function cleanTime_(raw) { var m = raw.match(CLEAN_TIME); return m ? (Number(m[1]) % 12 + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]) : null; }
/** How often each start time is clearly written in the test sheet: { 540: 256, 840: 32 } */
function usual_(times) {
  var n = {};
  times.forEach(function (x) { var t = cleanTime_(String(x).trim()); if (t !== null) n[t] = (n[t] || 0) + 1; });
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

/** JMMT tests, and only these, get the tag AITS and Exam Integrity Rules? = OFF, a 16th column of the V-Tools CSV (owner, 30-Dec-2026). */
var JMMT = /\bJMMT\b/i, INTEGRITY = ['Exam Integrity Rules?', 'OFF/STANDARD/AI_ASSISTED', 'OFF'];
/** The result: what the owner chose; a JMMT test the same day at 22:00 (owner, 30-Dec-2026), unless it is still running then; otherwise the usual rule. */
function csv_(r) {
  var result = r.result ? r.result + ':00' : JMMT.test(r.name) && r.mins <= 1140 ? stamp_(r.key, 0, 1320) : r.mins >= 1020 || r.sunday ? stamp_(r.key, 0, r.mins + 420) : stamp_(r.key, r.special ? 5 : 3, 1200);
  return ['', r.classId, r.name, 'REGULAR', stamp_(r.key, 0, r.mins), r.special ? '30' : '180', result, r.subjects, 'OPEN', r.syllabus,
    HEX.test(r.testId) ? r.testId : '', '', '', JMMT.test(r.name) ? 'AITS' : '', 'N'];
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
/** The result date and time the owner chose for one exam (owner, 30-Dec-2026), kept beside it in the same remarks: "Result chosen by the owner: 04/01/2027 18:00". Without it the result follows the rule in csv_. */
var RESULT = /Result chosen by the owner: (\d\d\/\d\d\/\d{4} \d\d:\d\d)/;
/** "04/01/2027 18:00" -> milliseconds, or NaN when there is no such day or time */
function when_(s) {
  var m = String(s).match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/), at = m ? Date.UTC(+m[3], m[2] - 1, +m[1], +m[4], +m[5]) : NaN;
  return m && stamp_(m[3] + '-' + m[2] + '-' + m[1], 0, m[4] * 60 + +m[5]).slice(0, 16) === m[0] ? at : NaN;
}
/** Not before the exam is over: 3 hours after the start, 1 hour for a UT. And at most 60 days later, so that a mistyped year does not count. */
function resultOk_(name, start, result) { var gap = (when_(result) - when_(start)) / 6e4; return gap >= (UT.test(name) ? 60 : 180) && gap <= 86400; }
/** The remark without what the owner chose */
function bare_(note) { return String(note).split('; ').filter(function (x) { return !CHOSEN.test(x) && !RESULT.test(x); }).join('; '); }
function name_(s) { return String(s).trim().toLowerCase(); }
function hm_(mins) { return ('0' + Math.floor(mins / 60)).slice(-2) + ':' + ('0' + mins % 60).slice(-2); }
function chosen_(ss) {
  var map = {};
  rowsOf_(tab_(ss, T.LOG), 2, 9).forEach(function (v) {
    var day = dayKey_(v[1]), m = v[8].match(CHOSEN);
    // Until version 1.10 every 18:00 exam was moved to 19:00 (rule B). Now the owner chooses the evening time (30-Dec-2026); what was scheduled or chosen before stays as it is.
    var was = m ? m[2] === '19:00' && m[1] : v[7] === 'Yes' && /start \d\d\/\d\d\/\d{4} 19:00:00/.test(v[8]) && '19:00', k = v[2] + '|' + name_(v[4]) + '|' + day;
    var chose = v[8].match(RESULT);
    if (day && m) map[k] = { time: m[1], sheet: m[2], text: m[0] };
    if (day && chose) (map[k] = map[k] || { time: '', sheet: '', text: '' }).result = chose[1];
    if (day && was) (map[k] = map[k] || { time: '', sheet: '', text: '' }).ruleB = { time: was, sheet: '18:00', text: 'Time chosen by the owner: ' + was + ' (sheet 18:00)' };
  });
  return map;
}
/** A new remark that keeps the chosen time and result of the old one. */
function remark_(note, old) { return [CHOSEN, RESULT].reduce(function (x, re) { var m = String(old || '').match(re); return m && !re.test(x) ? x + '; ' + m[0] : x; }, note); }
/** tests = [{ classId, testId, start, time, result }], start as in the Upload Plan now, time = 'HH:MM', result = 'dd/MM/yyyy HH:MM', '' for the usual one, or not there: it stays as it is. The sheet's own time takes the choice away. Returns the tests that are not in the plan. */
function testingTimes_(ss, tests) { return once_(function () { return times_(ss, tests); }); }
function times_(ss, tests) {
  var plan = rowsOf_(ss.getSheetByName(T.PLAN), T.FIRST_ROW, HEAD.length), now = new Date(), sh = tab_(ss, T.LOG);
  var jobs = tests.map(function (t) { return { t: t, p: plan.filter(function (r) { return r[4] === t.classId && r[13] === t.testId && r[7] === t.start; })[0] }; });
  var bad = jobs.filter(function (j) { return !j.p || !HEX.test(j.t.testId) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(j.t.time) || !!j.t.result && !resultOk_(j.p[5], j.t.start.slice(0, 11) + j.t.time, j.t.result); });
  if (bad.length) return bad.map(function (j) { return j.p ? j.p[5] : String(j.t.testId); });
  jobs.forEach(function (j) {
    var t = j.t, p = j.p, m = p[18].match(CHOSEN), sheet = m ? m[2] : t.start.slice(11, 16), had = logRow_(ss, t, p);
    var was = p[18].match(RESULT), result = t.result === undefined ? was ? was[1] : '' : t.result;
    var text = [t.time === sheet ? '' : 'Time chosen by the owner: ' + t.time + ' (sheet ' + sheet + ')', result && 'Result chosen by the owner: ' + result].filter(String).join('; ');
    if (had) {
      put_(sh, 2, had.row, 9, [[bare_(had.v[8]), text].filter(String).join('; ')]);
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
  rows = rows.sort(function (a, b) { return a.key < b.key ? 1 : -1; }).slice(0, 4).map(function (r) { return ['Ready', r.key, r.cls].concat(r.csv, [r.notes.join('; '), '', r.centre]); });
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
    T.DAYS = Math.min(T.FAR, Math.max(T.DAYS, Math.floor(Number(body.far)) || 0)); // only for this call
    if (body.do === 'build') return json_(testingBuildPlan() ? { ok: true } : { error: 'The sheet is busy. Please try again.' });
    if (body.do === 'classes') {
      var turn = LockService.getUserLock(), added;
      if (!turn.tryLock(30000)) return json_({ error: 'The sheet is busy. Please try again.' });
      try { added = batchTab_(open_(T.SHEET_ID, 'work sheet'), body.list); } finally { turn.releaseLock(); }
      added.built = testingBuildPlan(); // so that the APTS exams have their classes at once
      return json_(added);
    }
    if (body.do === 'changes') {
      var book = open_(T.SHEET_ID, 'work sheet'), one = LockService.getUserLock();
      if (!(body.add || []).length) return json_({ changes: changes_(book) });
      if (!one.tryLock(30000)) return json_({ error: 'The sheet is busy. Please try again.' });
      try { return json_({ changes: addChanges_(book, body.add) }); } finally { one.releaseLock(); }
    }
    if (!body.tests.length) return json_({ tests: [] }); // the extension only asks if writing works
    var lock = LockService.getUserLock(), out;
    if (!lock.tryLock(30000)) return json_({ error: 'The sheet is busy. Please try again.' });
    if (body.do === 'times') {
      try { out = testingTimes_(open_(T.SHEET_ID, 'work sheet'), body.tests); } finally { lock.releaseLock(); }
      if (out.length) return json_({ error: 'The upload plan has changed: ' + out.join(', ') + '. Please start again.' });
      return json_(testingBuildPlan() ? { ok: true } : { error: 'The sheet is busy. Please try again.' });
    }
    try { out = (body.do === 'csv' ? testingCsv_ : testingRecord_)(open_(T.SHEET_ID, 'work sheet'), body.tests, body.span); } finally { lock.releaseLock(); }
    if (body.do === 'csv') return json_({ tests: out });
    if (!body.more) testingBuildPlan(); // more = the next part of the same list is coming
    return json_({ tests: out });
  } catch (err) { return json_({ error: String(err.message || err), need: err.need }); }
}

/** One CSV row (15 cells): the Upload Plan's values, with the Listing ID and the Joining Grace Time (30 or 180) that the extension sends. Without a grace time the plan's own stays. */
function csvRow_(o) {
  var v = o.p.slice(3, 18);
  v[0] = o.t.id || '';
  if ([30, 180].indexOf(o.t.grace) >= 0) v[5] = String(o.t.grace);
  return v;
}

/**
 * With many centres there can be hundreds of tests. Inside once_ every tab is read once (rowsOf_), and put_ keeps in mind what it writes.
 * Without this each test would read all tabs again, and Google stops a script after 6 minutes.
 */
var MEMO = null;
function once_(f) { MEMO = {}; try { return f(); } finally { MEMO = null; } }
/** Writes cells of one row as text. first = the first row that rowsOf_ reads in this tab. */
function put_(sh, first, row, col, cells) {
  sh.getRange(row, col, 1, cells.length).setNumberFormat('@').setValues([cells]);
  var had = MEMO && MEMO[sh.getName() + '|' + first];
  if (!had) return;
  while (had.length <= row - first) had.push(['', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  cells.forEach(function (c, i) { had[row - first][col - 1 + i] = String(c).trim(); });
}
/** The first empty row below the rows of a tab. */
function next_(sh, first, cols) {
  if (!MEMO) return Math.max(sh.getLastRow() + 1, first);
  var row = first + rowsOf_(sh, first, cols).length, k = sh.getName() + '|max';
  if (!MEMO[k] || MEMO[k] < row) { room_(sh, row); MEMO[k] = sh.getMaxRows(); }
  return row;
}
/** Makes the tab longer when this row does not fit. */
function room_(sh, row) { var max = sh.getMaxRows(); if (max < row) sh.insertRowsAfter(max, row - max + 200); }
/** The VLC_Classroom_* tabs. */
function uploads_(ss) {
  if (MEMO && MEMO.uploads) return MEMO.uploads;
  var list = ss.getSheets().map(function (sh) { return { sh: sh, name: sh.getName() }; }).filter(function (x) { return /^VLC_Classroom_/.test(x.name); });
  if (MEMO) MEMO.uploads = list;
  return list;
}

/** tests = [{ classId, testId, start, id, grace }]. Only tests of the upload plan are accepted. Returns [{ title, ok, tab, why }]. span = [first, last] exam date of the whole run, for the name of a new tab. */
function testingRecord_(ss, tests, span) { return once_(function () { return record_(ss, tests, span); }); }
function record_(ss, tests, span) {
  var plan = rowsOf_(ss.getSheetByName(T.PLAN), T.FIRST_ROW, HEAD.length), now = new Date();
  var stamp = Utilities.formatDate(now, T.TZ, 'dd-MMM HH:mm'), fresh = [];
  var out = tests.map(function (t) {
    var p = plan.filter(function (r) { return r[4] === t.classId && r[13] === t.testId && r[7] === t.start; })[0];
    if (!p || !HEX.test(t.id) || !HEX.test(t.testId)) return { title: String(t.testId), ok: false, why: 'not in the upload plan' };
    var at = findUpload_(ss, t);
    if (at) put_(at.sheet, 3, at.row, 1, [t.id]); else fresh.push({ t: t, p: p });
    logId_(ss, t, p, stamp, now);
    return { title: p[5], t: t, p: p };
  });
  if (fresh.length) newUpload_(ss, fresh, now, span);
  SpreadsheetApp.flush();
  MEMO = {};
  return out.map(function (o) { // read back
    if (!o.t) return o;
    var at = findUpload_(ss, o.t), row = logRow_(ss, o.t, o.p), ok = !!at && at.id === o.t.id && !!row && row.v[6] === o.t.id && row.v[7] === 'Yes';
    return { title: o.title, ok: ok, tab: at ? at.sheet.getName() : '', why: ok ? '' : 'could not be read back' };
  });
}

function rowsOf_(sh, first, cols) {
  var k = MEMO && sh.getName() + '|' + first;
  if (MEMO && MEMO[k]) return MEMO[k];
  var n = sh.getLastRow() - first + 1, rows = n < 1 ? [] : sh.getRange(first, 1, n, cols).getDisplayValues().map(function (r) { return r.map(function (c) { return c.trim(); }); });
  if (MEMO) MEMO[k] = rows;
  return rows;
}

/** The row of this test in a VLC_Classroom_* tab: same Classroom ID, Test ID and start time. */
function findUpload_(ss, t) {
  var hit = null;
  uploads_(ss).forEach(function (x) {
    var sh = x.sh;
    if (hit) return;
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
function testingCsv_(ss, tests, span) { return once_(function () { return makeCsv_(ss, tests, span); }); }
function makeCsv_(ss, tests, span) {
  var plan = rowsOf_(ss.getSheetByName(T.PLAN), T.FIRST_ROW, HEAD.length), now = new Date(), fresh = [], moved = [];
  var equal = function (a, b) { return a.map(squash_).join('|') === b.map(squash_).join('|'); };
  var out = tests.map(function (t) {
    var p = plan.filter(function (r) { return r[4] === t.classId && r[13] === t.testId && r[7] === t.start; })[0], o = { t: t, p: p };
    if (!p || (t.id && !HEX.test(t.id)) || !HEX.test(t.testId)) return { title: String(t.testId), ok: false, why: 'not in the upload plan' };
    var at = findUpload_(ss, t), old = at ? null : findMoved_(ss, t, p, plan, now);
    if (old && old.fits) at = old; else if (old) moved.push(o);
    if (!at) fresh.push(o); else if (!equal(at.v, csvRow_(o)) || !ruled_(at)) putUpload_(at.sheet, at.row, csvRow_(o), p[2]);
    if (!t.done) logWait_(ss, t, p, now);
    return { title: p[5], t: t, p: p };
  });
  if (fresh.length) newUpload_(ss, fresh, now, span);
  moved.forEach(function (o) { var old = findUpload_(ss, o.t) && findMoved_(ss, o.t, o.p, plan, now); if (old) { old.sheet.deleteRow(old.row); MEMO = {}; } }); // only after the new row is there
  SpreadsheetApp.flush();
  MEMO = {};
  return out.map(function (o) { // read back
    if (!o.t) return o;
    var at = findUpload_(ss, o.t), ok = !!at && equal(at.v, csvRow_(o)) && ruled_(at);
    return { title: o.title, ok: ok, tab: at ? at.sheet.getName() : '', why: ok ? '' : 'could not be read back' };
  });
}

/** The same class and Test ID with another start time that the plan does not have any more, and that is not over: the exam was moved. fits = its tab covers the new day. */
function findMoved_(ss, t, p, plan, now) {
  var hit = null, today = Utilities.formatDate(now, T.TZ, 'yyyy-MM-dd'), key = function (s) { var d = s.match(/^(\d\d).(\d\d).(\d{4})/); return d ? d[3] + '-' + d[2] + '-' + d[1] : ''; };
  uploads_(ss).forEach(function (u) {
    var sh = u.sh, m = u.name.match(/^VLC_Classroom_(\d\d-\d\d-\d{4})_to_(\d\d-\d\d-\d{4})_/);
    if (hit || !m) return;
    rowsOf_(sh, 3, 15).forEach(function (r, i) {
      if (hit || r[1] !== t.classId || r[10] !== t.testId || r[4] === t.start || key(r[4]) < today) return;
      if (plan.some(function (x) { return x[4] === r[1] && x[13] === r[10] && x[7] === r[4]; })) return;
      hit = { sheet: sh, row: i + 3, id: r[0], v: r, fits: key(m[1]) <= p[1] && p[1] <= key(m[2]) };
    });
  });
  return hit;
}

/** false = a JMMT test in a CSV tab without its OFF in the 16th column */
function ruled_(at) { return !JMMT.test(at.v[2]) || at.sheet.getMaxColumns() > 15 && at.sheet.getRange(at.row, 16).getDisplayValue() === INTEGRITY[2]; }

function putUpload_(sh, row, v, cls) {
  put_(sh, 3, row, 1, v);
  if (JMMT.test(v[2])) {
    if (sh.getMaxColumns() < 16) sh.insertColumnAfter(15);
    sh.getRange(1, 15, 3, 1).copyTo(sh.getRange(1, 16, 3, 1), { formatOnly: true });
    [1, 2, row].forEach(function (r, i) { sh.getRange(r, 16).setValue(INTEGRITY[i]); });
  }
  sh.getRange(row, 6).setNumberFormat('0').setValue(Number(v[5]));
  sh.getRange(row, 2).setNote(cls);
}

/** No tab has these tests yet: make one from the newest VLC_Classroom_* tab, so it looks the same (SOP section 4). */
function newUpload_(ss, fresh, now, span) {
  var dmy = function (k) { return k.split('-').reverse().join('-'); }, days = fresh.map(function (x) { return x.p[1]; }).concat((span || []).filter(function (d) { return /^\d{4}-\d\d-\d\d$/.test(d); })).sort();
  var name = 'VLC_Classroom_' + dmy(days[0]) + '_to_' + dmy(days[days.length - 1]) + '_' + Utilities.formatDate(now, T.TZ, 'dd-MM-yyyy');
  var old = ss.getSheets().filter(function (x) { return /^VLC_Classroom_/.test(x.getName()); })[0], sh = ss.getSheetByName(name);
  if (!sh && !old) sh = firstUpload_(ss, name);
  if (!sh) {
    sh = old.copyTo(ss).setName(name);
    var had = sh.getLastRow() - 2;
    if (had > 0) sh.getRange(3, 1, had, 15).clearContent().clearNote();
    if (sh.getMaxColumns() > 15 && sh.getRange(1, 16).getDisplayValue()) sh.getRange(1, 16, had + 2, 1).clear(); // only a tab with JMMT tests has the 16th column
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(old.getIndex());
  }
  if (MEMO) MEMO.uploads = null; // there may be a new tab
  fresh.forEach(function (x) {
    var row = next_(sh, 3, 15), to = sh.getRange(row, 1, 1, 15);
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
  var day = logDay_(p[1]), all = [];
  rowsOf_(tab_(ss, T.LOG), 2, 9).forEach(function (v, i) { if (v[2] === t.classId) all.push({ row: i + 2, v: v }); });
  all = all.filter(function (x) { return ('0' + x.v[1]).slice(-11) === day; });
  return all.filter(function (x) { return x.v[5].toLowerCase() === t.testId; })[0] || all.filter(function (x) { return x.v[4].toLowerCase() === p[5].toLowerCase(); })[0];
}
function logId_(ss, t, p, stamp, now) {
  var sh = tab_(ss, T.LOG), had = logRow_(ss, t, p);
  if (had && had.v[6] === t.id && had.v[7] === 'Yes' && had.v[5] === t.testId) return; // already right: leave the remark alone
  var note = 'Scheduled; found in V-Tools by the Test Scheduling Planner ' + stamp + ' (Linked=Yes, Cancelled=No; start ' + t.start + ')' +
    (had && HEX.test(had.v[6]) && had.v[6] !== t.id ? '; replaces Listing ID ' + had.v[6] : '');
  if (had) { put_(sh, 2, had.row, 6, [t.testId, t.id, 'Yes', remark_(note, had.v[8])]); return; }
  addLog_(sh, t, p, now, [t.id, 'Yes', note]);
}
/**
 * A test that is in the CSV but not scheduled yet: the daily Listing ID check wants a Test Log row for it, so it gets one with No.
 * Yes with a Listing ID, while V-Tools has only a cancelled listing (t.id is ''), goes back to No. Otherwise that check would put the cancelled ID into the CSV again.
 */
function logWait_(ss, t, p, now) {
  var sh = tab_(ss, T.LOG), had = logRow_(ss, t, p), note = 'Not scheduled yet; CSV made by the Test Scheduling Planner ' + Utilities.formatDate(now, T.TZ, 'dd-MMM HH:mm');
  if (!had) addLog_(sh, t, p, now, ['', 'No', note]);
  else if (had.v[7] === 'Yes' && !t.id && HEX.test(had.v[6])) put_(sh, 2, had.row, 6, [t.testId, '', 'No', remark_('The old one (' + had.v[6] + ') was cancelled, this will be scheduled as new. ' + note, had.v[8])]);
  else if (had.v[7] !== 'Yes' && had.v[5] !== t.testId) put_(sh, 2, had.row, 6, [t.testId]); // the test link came later
}
function addLog_(sh, t, p, now, end) {
  var row = next_(sh, 2, 9);
  if (row > 2) sh.getRange(row - 1, 1, 1, 9).copyTo(sh.getRange(row, 1, 1, 9), { formatOnly: true });
  put_(sh, 2, row, 1, [Utilities.formatDate(now, T.TZ, 'yyyy-MM-dd'), logDay_(p[1]), t.classId, p[2], p[5], t.testId].concat(end));
}
