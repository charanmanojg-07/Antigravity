// node tests/run.js - checks the planner rules and the extension's decisions with tests already scheduled in December 2026.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
// The tests live on 22 December 2026, 18:20 in India, so that they give the same result on every day.
globalThis.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.parse('2026-12-22T18:20:00+05:30')); } static now() { return super.parse('2026-12-22T18:20:00+05:30'); } };
const { planTooShort, resultOf, setResult, resultText, resultError, readResult, forSheet, timeOf, examLine, chosenText, keepLeft, leftKey, leaveOut, LEFT, groups, timeForm, slotText, timeText, askable, picked, timeError, readTimes, GRACE, graceOr, withGrace, decide, code, readPlan, ist, toUpload, NEXT4, FAR, chosenDays, autoDue, autoAt, autoDays, nextRun, clock, inCsv, testKey, facts, tally, runReport, parts, inWindow, makeCsv, crossCheck, parseCsv, checkReview, botanyZoology, refused, readChoice, NOBODY } = require('../chrome-extension/decide.js');
const ctx = vm.createContext({ Utilities: { formatDate: d => new Date(+d + 198e5).toISOString().slice(0, 10) }, Date, console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Test_Scheduling_Planner.gs'), 'utf8'), ctx);

const A = '68ad51fb417c7b3f191ea457', D = '68ad51fbc4ea38216bf7ebe9', N = '68ad51fbc4ea38216bf7ebeb';
const row = (cls, curr, name, date, time, link, o = {}) => {
  const r = Array(28).fill(''); r[2] = 'Class'; r[3] = cls; r[4] = curr; r[7] = name; r[12] = time; r[27] = link;
  r[10] = vm.runInContext(`new Date('${date}T00:00:00+05:30')`, ctx); r[13] = o.day || 'Mon'; r[16] = 'P'; r[17] = 'C'; r[18] = 'M'; r[19] = 'B'; r[20] = o.zoo === undefined ? 'Z' : o.zoo; return r; };
const HEADS = 'Zone,Center Name,Classroom Name,Classroom ID,Curriculum,Grade Curriculum,Batch Type,Test Name,Test Pattern,Test Type,Test Date,Month,Time,Day,Test Category,Max Marks,Physics,Chemistry,Math,Botany/Biology,Zoology,English,SST,Subject,Standard Test Name,Test Mode,Set,Test Link'.split(',');
const gridOf = (v, more) => ({ getLastRow: () => v.length, getLastColumn: () => v[0].length, getRange: (r, c, h, w) => { assert.ok(r > 0 && h > 0 && w > 0 && r - 1 + h <= v.length); const x = () => v.slice(r - 1, r - 1 + h).map(q => q.slice(c - 1, c - 1 + w)); return { getValues: x, getDisplayValues: x }; }, ...more });
const build = rows => { const v = [HEADS].concat(rows);
  ctx.ss = { getSheetByName: () => gridOf(v) };
  return vm.runInContext("buildRows_(ss, '2026-12-01', '2027-01-31')", ctx); };
const L = 'https://www.vedantu.com/test/';
let n = 0; const t = (name, f) => { f(); n++; console.log('ok   ' + name); };
const is = (r, start, grace, result) => assert.deepEqual([r.csv[4], r.csv[5], r.csv[6]], [start, grace, result]);

t('two 09:00 tests: second moves to 14:00 (24-Dec)', () => { const r = build([row(A, 'JEE', 'Eklavya-JEE-Rev-9', '2026-12-24', '9:00 AM - 12:00 PM', L + '6b268bdf42336d03458a97d7?x=1#y'), row(A, 'JEE', 'EAPCET-Part Test-09', '2026-12-24', '9:00 AM - 12:00 PM', L + '6b28fc4c908e3972b6d4b661/')]);
  is(r[0], '24/12/2026 09:00:00', '180', '27/12/2026 20:00:00'); is(r[1], '24/12/2026 14:00:00', '180', '27/12/2026 20:00:00');
  assert.equal(r[0].csv[10], '6b268bdf42336d03458a97d7'); assert.equal(r[1].csv[10], '6b28fc4c908e3972b6d4b661'); assert.equal(r[0].fix.length, 0); });
t('18:00 test keeps the time of the sheet, the owner chooses the evening time; result next day 01:00', () => is(build([row(D, 'JEE', 'RT-10(A)', '2026-12-21', '6:00 PM - 9:00 PM', L + '6b2389ff18ffae227a0b1d9b')])[0], '21/12/2026 18:00:00', '180', '22/12/2026 01:00:00'));
t('Eklavya NEET afternoon moves to 09:00 (21-Dec)', () => { const r = build([row(N, 'NEET', 'Eklavya-NEET-2027-Revision Test-06', '2026-12-21', '2:00 PM - 5:00 PM', L + '6b2619cf908e3972b69ea0f3')])[0];
  is(r, '21/12/2026 09:00:00', '180', '24/12/2026 20:00:00'); assert.equal(r.csv[7], 'Chemistry,Physics,Biology'); assert.equal(r.csv[9], 'C; \nP; \nB,Z'); });
const listed = (rows, tabs) => { const v = [HEADS].concat(rows), g = (name, x) => gridOf(x, { getName: () => name }), all = Object.entries(tabs).map(([k, x]) => g(k, x)), was = ctx.SpreadsheetApp;
  ctx.ss = { getSheetByName: x => x === 'Test DUMP 2026' ? gridOf(v) : all.find(s => s.getName() === x) || null, getSheets: () => all }; ctx.SpreadsheetApp = { openById: () => ctx.ss };
  try { return vm.runInContext("LIST = null; buildRows_(ss, '2026-12-01', '2027-01-31')", ctx); } finally { ctx.SpreadsheetApp = was; vm.runInContext('LIST = null', ctx); } };
const id24 = x => String(x).padStart(24, '0'), LH = ['Center', 'New Year Batches', 'Subject', 'Batch ID', 'Classroom ID'], LISTTAB = "Batch  wise Batch id's and Classroom Id";
const LIST4 = [LH, ['X', 'Sankalp-JEE-X-A', 'Physics', id24(11), A], ['X', 'Sankalp-JEE-X-A', 'Mathematics ', id24(12), A], ['X', 'Sankalp-JEE-X-B', 'Mathematics', id24(13), D], ['X', 'Sankalp-NEET-X-A', 'Biology', id24(14), N], ['X', 'Sankalp-NEET-X-A', 'sanskrit', id24(15), N]];
const exam = (cls, id, curr, name, topics = {}, day = '2026-12-28') => { const r = row(id, curr, name, day, '9:00 AM', L + 'a'.repeat(24)); r[0] = 'TS'; r[2] = cls; for (let i = 16; i <= 22; i++) r[i] = topics[i] || ''; return r; };
t('APTS exam of a group becomes one row for each class of the batch list that fits; nothing fits = it needs fixing', () => {
  const got = listed([exam('Manthan&Sankal JEE Batches', '', 'JEE', 'Eklavya-JEE-1', { 16: 'P' })], { [LISTTAB]: LIST4 }); assert.deepEqual(got.map(r => [r.cls, r.classId]), [['Sankalp-JEE-X-A', A], ['Sankalp-JEE-X-B', D]]); assert.equal(got[0].fix.length, 0);
  assert.match(listed([exam('Dhristi JEE Batches', '', 'JEE', 'RT-1')], { [LISTTAB]: LIST4 })[0].fix.join(), /no class of the batch list fits/); assert.match(listed([exam('Manthan&Sankal JEE Batches', '', 'JEE', 'RT-1')], {})[0].fix.join(), /no valid Classroom ID/);
  assert.deepEqual(listed([exam('Sankalp-JEE-X-A', '', 'JEE', 'RT-1')], { 'Batch List': LIST4 }).map(r => r.classId), [A]); });
t('classroom list of the set-up page: pasted from a sheet or from a CSV file, only the name and the classroom ID, every class once', () => {
  const { batchList } = require('../chrome-extension/decide.js');
  assert.deepEqual(batchList('Center\tNew Year Batches\tSubject\tBatch ID\tClassroom ID\r\nX\tK-A\tPhysics \t' + id24(1) + '\t' + id24(2) + '\r\nX\tK-A\tMath\t\t' + id24(2) + '\r\n'), { rows: [['K-A', id24(2)]], bad: [] });
  assert.deepEqual(batchList('"K, A",' + id24(2) + '\n').rows, [['K, A', id24(2)]]); assert.deepEqual(batchList(' \n'), { rows: [], bad: [] });
  assert.deepEqual(batchList('Classroom Name,Classroom ID\nK,12\n,' + id24(3)).bad, ['Row 2 (K): no correct classroom ID', 'Row 3: no classroom name']); });
t('an uploaded classroom list is added to the tab Batch List at once: new ones below, the same ID renamed, everything else in the tab stays, wrong rows refused', () => {
  const was = ctx.SpreadsheetApp, live = (name, v) => { const s = { getName: () => name, getLastRow: () => v.length, getLastColumn: () => Math.max(0, ...v.map(r => r.length)), getMaxRows: () => 1000, getRange: (r, c, h = 1, w = 1) => { const o = { getDisplayValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => String(v[r - 1 + i]?.[c - 1 + j] ?? ''))), setValues: x => { x.forEach((q, i) => q.forEach((y, j) => { (v[r - 1 + i] ??= [])[c - 1 + j] = y; })); return o; }, setValue: x => o.setValues([[x]]), setFontWeight: () => o, setBackground: () => o, setNumberFormat: () => o }; return o; } }; return s; };
  const add = (tabs, list) => { const all = Object.entries(tabs).map(([k, v]) => live(k, v)); ctx.ss = { getSheets: () => all, getSheetByName: x => all.find(s => s.getName() === x) || null, getNumSheets: () => all.length, insertSheet: x => { const s = live(x, tabs[x] = []); all.push(s); return s; } }; ctx.SpreadsheetApp = { openById: () => ctx.ss }; ctx.list = list; return { ...vm.runInContext('LIST = null; batchTab_(ss, list)', ctx) }; };
  try {
    const own = { [LISTTAB]: LIST4.map(r => r.slice()) }; assert.deepEqual(add(own, [['K-A', id24(2)], ['New name', A.toUpperCase()]]), { fresh: 1, total: 4 });
    assert.deepEqual(JSON.parse(JSON.stringify(own['Batch List'])), [['Classroom Name', 'Classroom ID'], ['New name', A], ['Sankalp-JEE-X-B', D], ['Sankalp-NEET-X-A', N], ['K-A', id24(2)]]); assert.deepEqual(own[LISTTAB], LIST4);
    const kept = { 'Batch List': [['Note', 'Classroom ID', 'Classroom Name'], ['mine', A, 'Old'], ['keep me', '', 'no ID yet']] }; assert.deepEqual(add(kept, [['Newer', A], ['K-B', id24(3)]]), { fresh: 1, total: 2 });
    assert.deepEqual(JSON.parse(JSON.stringify(kept['Batch List'])), [['Note', 'Classroom ID', 'Classroom Name'], ['mine', A, 'Newer'], ['keep me', '', 'no ID yet'], [null, id24(3), 'K-B']]);
    const odd = { 'Batch List': [['something else']] }; assert.throws(() => add(odd, [['K', id24(3)]]), /no headings/); assert.deepEqual(odd['Batch List'], [['something else']]);
    assert.throws(() => add(own, [['K-A', '12']]), /classroom ID/); assert.throws(() => add(own, []), /empty/);
  } finally { ctx.SpreadsheetApp = was; vm.runInContext('LIST = null', ctx); } });
t('Save on the set-up page: the test sheet is opened for the own planner sheet too, and one sheet can be the test sheet and the work sheet', () => {
  const was = ctx.SpreadsheetApp, own = vm.runInContext('T.SHEET_ID', ctx), other = 'x'.repeat(44), work = 'w'.repeat(44), parts = 'already_ planTab_ logTab_ sampleTab_ testingBuildPlan'.split(' '), had = parts.map(k => ctx[k]), T = vm.runInContext('JSON.stringify(T)', ctx);
  const v = [HEADS, exam('Sankalp-JEE-X-A', A, 'JEE', 'RT-1')], book = id => ({ getId: () => id, getName: () => id, getSheets: () => [], getSheetByName: x => x === 'Test DUMP 2026' ? id === work ? null : gridOf(v) : x === 'Upload Plan' ? { getRange: () => ({ getValue: () => 'built' }) } : null });
  v[1][1] = 'Adilabad'; parts.forEach(k => { ctx[k] = () => k === 'already_' ? [] : true; }); // these only write to the work sheet
  try {
    for (const [read, to] of [[own, own], [own, work], [other, other], [other, work]]) {
      const opened = []; ctx.SpreadsheetApp = { openById: id => { opened.push(id); return book(id); } }; vm.runInContext('T = ' + T + '; SOURCE = null; OPENED = {}', ctx);
      ctx.b = { read, tab: 'Test DUMP 2026', centre: 'All centres', pick: { zones: ['TS'], centres: null }, work: to };
      assert.equal(vm.runInContext('setup_(b)', ctx).work, to); assert.deepEqual(opened, [read, to]); }
  } finally { ctx.SpreadsheetApp = was; parts.forEach((k, i) => { ctx[k] = had[i]; }); vm.runInContext('T = ' + T + '; SOURCE = null; OPENED = {}', ctx); } });
t('quarterly, half-yearly and pre-final exams never enter the plan, all others do', () => {
  const link = L + '6b2389ff18ffae227a0b1d9b', out = ['QT', 'QT-IPE-Physics', 'HY-IPE-Maths 1A', 'HY', 'PF-1', 'PF-2', 'pf 1', 'Pre-final 1', 'Pre Final-2', 'PREFINAL 2', 'Quarterly exam', 'Half yearly', 'Half-Yearly-Chemistry'], stay = ['RT-11', 'CT-10', 'PT-3', 'UT-4', 'Prelims-2', 'Semi prelims-1', 'FLT-5', 'Eklavya-JEE-Rev-11', 'EAPCET-Part Test-11', 'Final Cumulative Objective', 'Half Portion Test'];
  const r = build(out.concat(stay).map((x, i) => row(id24(i + 1), 'JEE', x, '2026-12-28', '9:00 AM - 12:00 PM', link)));
  assert.deepEqual(Array.from(r, x => x.name), stay);
  // the morning of a pre-final is taken, in any order of the rows; at another time or for another class it is not
  const day = (pf, cls = A) => build([row(A, 'JEE', 'RT-11', '2026-12-28', '9:00 AM - 12:00 PM', link), row(cls, 'JEE', 'PF-1', '2026-12-28', pf, '')]).map(x => x.name + x.csv[4].slice(10, 16)).join();
  assert.deepEqual([day('9:00 AM - 12:00 PM'), day('2:00 PM - 5:00 PM'), day('9:00 AM - 12:00 PM', D)], ['RT-11 14:00', 'RT-11 09:00', 'RT-11 09:00']); });
t('an evening exam scheduled or chosen at another time under the old 19:00 rule stays there', () => {
  const e = (log, time = '6:00 PM - 9:00 PM') => { const v = [HEADS, row(A, 'JEE', 'RT-11(A)', '2026-12-28', time, L + '6b2389ff18ffae227a0b1d9b')], g = [Array(9).fill('h')].concat(log ? [['2026-12-24', '28-Dec-2026', A, 'K', 'RT-11(A)', '6b2389ff18ffae227a0b1d9b', id24(9), ...log]] : []);
    ctx.ss = { getSheetByName: x => gridOf(x === 'Test Log' ? g : v) }; const r = vm.runInContext("buildRows_(ss, '2026-12-01', '2027-01-31', chosen_(ss))", ctx)[0]; return r.csv[4].slice(11, 16) + ' ' + r.notes.join(); };
  const yes = start => ['Yes', 'Scheduled; found in V-Tools by the Test Scheduling Planner x (Linked=Yes, Cancelled=No; start 28/12/2026 ' + start + ':00)'];
  assert.equal(e(), '18:00 '); assert.equal(e(yes('19:00')), '19:00 Time chosen by the owner: 19:00 (sheet 18:00)'); assert.equal(e(['No', yes('19:00')[1]]), '18:00 '); assert.equal(e(yes('18:00')), '18:00 ');
  assert.equal(e(['Yes', 'x; Time chosen by the owner: 18:30 (sheet 19:00)']), '18:30 Time chosen by the owner: 18:30 (sheet 18:00)'); assert.equal(e(['No', 'Time chosen by the owner: 19:30 (sheet 18:00)']), '19:30 Time chosen by the owner: 19:30 (sheet 18:00)');
  assert.equal(e(yes('19:00'), '7:00 PM - 10:00 PM'), '19:00 '); });
t('the sample of the classroom list has the two columns, and is refused when it is uploaded unchanged', () => {
  const { batchList } = require('../chrome-extension/decide.js'), src = fs.readFileSync(path.join(__dirname, '../chrome-extension/setup.js'), 'utf8'), rows = vm.runInNewContext(src.match(/const SAMPLE = (\[\[.*\]\]);/)[1]);
  assert.deepEqual([...rows[0]], ['Classroom Name', 'Classroom ID']); const got = batchList(rows.map(r => r.join(',')).join('\r\n')); assert.equal(got.rows.length, 0); assert.equal(got.bad.length, 2); assert.match(batchList('PK\u0003\u0004').bad[0], /Excel file/); });
t('UT: 30 minutes and +5 days, over the month end', () => is(build([row(A, 'JEE', 'UT-05', '2026-12-28', '9:00 AM - 10:00 AM', L + '6b2619cf908e3972b69ea0f3')])[0], '28/12/2026 09:00:00', '30', '02/01/2027 20:00:00'));
t('Sunday: a JMMT test is scheduled like the others, with the JMMT result time; any other exam still needs fixing; without a link JMMT needs only that', () => {
  const r = build([row(A, 'JEE', 'Eklavya-JEE-2026-JMMT-03', '2027-01-03', '09:00 AM - 12:00 PM', L + 'a'.repeat(24), { day: 'Sun' }), row(D, 'JEE', 'RT-11', '2027-01-03', '09:00 AM - 12:00 PM', L + 'b'.repeat(24), { day: 'Sun' }), row(A, 'JEE', 'Eklavya-JEE-2026-JMMT-10', '2027-01-10', '09:00 AM - 12:00 PM', 'JMMT', { day: 'Sun' })]);
  assert.deepEqual([...r[0].fix], []); assert.deepEqual([r[0].csv[4], r[0].csv[6], r[0].csv[13]], ['03/01/2027 09:00:00', '03/01/2027 22:00:00', 'AITS']); assert.match(r[1].fix.join(), /Sunday/); assert.equal(r[2].fix.length, 1); assert.match(r[2].fix[0], /no valid test link/); });
t('JMMT: the result is the same day at 10 PM, on the sheet and in the extension alike; other exams keep their rule', () => {
  const at10 = (name, time, day) => { const r = build([row(A, 'JEE', name, day, time, L + 'a'.repeat(24))])[0], [d, mo, y] = r.csv[6].split(' ')[0].split('/'); const t = { title: name, date: day, own: r.csv[4].slice(11, 16), at: '', slot: '', res: '', had: '' }; assert.equal(resultOf({ slots: [], tests: [t] }, t), y + '-' + mo + '-' + d + 'T' + r.csv[6].slice(11, 16), name + time); return r.csv[6].slice(0, 16); };
  assert.deepEqual([['Eklavya-JEE-2026-JMMT-01', '9:00 AM', '2027-01-01'], ['Eklavya-JEE-2026-JMMT-03', '9:00 AM', '2027-01-03'], ['JMMT-05', '2:00 PM', '2027-01-05'], ['JMMT-05', '7:00 PM', '2027-01-05'], ['JMMT-05', '7:30 PM', '2027-01-05'], ['RT-11', '9:00 AM', '2027-01-05'], ['RT-11', '6:00 PM', '2027-01-05'], ['UT-01', '9:00 AM', '2027-01-05']].map(x => at10(...x)),
    ['01/01/2027 22:00', '03/01/2027 22:00', '05/01/2027 22:00', '05/01/2027 22:00', '06/01/2027 02:30', '08/01/2027 20:00', '06/01/2027 01:00', '10/01/2027 20:00']); });
t('missing link, unreadable time and Sunday all need fixing', () => { const r = build([row(A, 'JEE', 'RT-1', '2026-12-28', 'morning', 'soon'), row(A, 'JEE', 'RT-2', '2026-12-27', '9:00 AM', L + '6b2619cf908e3972b69ea0f3')]);
  assert.equal(r[0].fix.length, 2); assert.equal(r[0].csv[10], ''); assert.match(r[1].fix.join(), /Sunday/); });
// A mistyped time is compared with the clearly written exams of the sheet, nothing is guessed (owner, 23-Dec-2026: 9 to 12 PM is the 9 AM exam, the same for 2 and 6 o'clock)
const usual = ['09:00 AM - 12:00 PM', '09:00 AM - 11:00 AM', '02:00 PM - 5:00 PM', '06:00 PM - 9:00 PM'].map((x, i) => row(N, 'JEE', 'CT-' + i, '2026-07-0' + (i + 1), x, ''));
const timed = (time, others = usual) => build(others.concat([row(A, 'NEET', 'RT-11', '2026-12-28', time, L + 'a'.repeat(24))]))[0];
const startOf = (time, others) => { const r = timed(time, others); return r.fix.length ? r.fix.join() : r.csv[4].slice(11, 16); };
t('mistyped times: the start is the one the other exams of the sheet have', () => {
  for (const x of ['9:00 :1200 PM', "9 o'clock to 12:30 p.m.", '9 a.m. to 12:30 p.m.', '9.00-12.30', '9 to 12', '0900 - 1200', '09:00 AM - 12:00 PM', '9:00 AM']) assert.equal(startOf(x), '09:00', x);
  for (const x of ['2:00 :500 PM', '2 p.m. to 5', '2 to 5', "2 o'clock", '02:00 PM - 5:00 PM', '14:00 - 17:00']) assert.equal(startOf(x), '14:00', x);
  for (const x of ['6:00 :900 PM', "6 o'clock to 9", '6-9', '06:00 PM - 09:00 PM']) assert.equal(startOf(x), '18:00', x); });
t('mistyped times: no exam like it, or no time at all, still needs fixing; AM, PM and clean times count as written', () => {
  for (const x of ['', 'morning', '25:00', '9:75', '13 PM', '10:30 :100', '7 to 10', '9:15 to 12']) assert.match(startOf(x), /time in M6 cannot be read/, x);
  assert.match(startOf('9:00 :1200 PM', []), /cannot be read/); assert.equal(startOf('12:00 PM - 3:00 PM'), '12:00'); assert.equal(startOf('10:30am-1pm'), '10:30'); assert.equal(startOf('9:00 PM - 11:00 PM'), '21:00');
  const late = row(N, 'JEE', 'CT-9', '2026-07-09', '09:00 PM - 11:00 PM', ''); assert.equal(startOf('9 to 12', usual.concat([late])), '09:00'); assert.match(startOf('9 to 12', [usual[0], late]), /cannot be read/); });
t('a mistyped time is named in the notes, a clean one is not', () => {
  assert.deepEqual([...timed('9:00 :1200 PM').notes], ['time in M6 read as 09:00, like the other exams']); assert.equal(timed('9:00 :1200 PM').timeBad, false); assert.equal(timed('09:00 AM - 12:00 PM').notes.length, 0); });
t('the centre column is found by its heading, in another column and another row, and only that centre is taken', () => {
  const mixed = [2, 27, 10, 1, 12, 3, 4, 7, 13, 16, 17, 18, 19, 20], mix = r => mixed.map(i => r[i]);
  const one = (centre, name) => { const r = row(A, 'JEE', name, '2026-12-28', '9:00 AM', 'soon'); r[1] = centre; return mix(r); };
  const v = [['Test planner 2027'], [], mix(HEADS).map(h => h === 'Center Name' ? 'CENTRE NAME ' : h), one('Adilabad', 'RT-1'), one(' adilabad ', 'RT-2'), one('Warangal', 'RT-3')].map(r => mixed.map((_, i) => r[i] ?? ''));
  const sh = gridOf(v, { getName: () => 'Tests 2027', isSheetHidden: () => false });
  ctx.SpreadsheetApp = { openById: () => ({ getName: () => 'My tests', getSheets: () => [sh] }) };
  const got = JSON.parse(JSON.stringify(vm.runInContext("connect_({ read: 'x' })", ctx)));
  assert.deepEqual([got.tabs[0].tab, got.tabs[0].column, got.tabs[0].row, got.tabs[0].centres], ['Tests 2027', 'D', 3, [{ name: 'Adilabad', tests: 2 }, { name: 'Warangal', tests: 1 }]]);
  ctx.ss = { getSheetByName: () => sh };
  const names = centre => { ctx.centre = centre; const r = vm.runInContext("T.CENTRE = centre; buildRows_(ss, '2026-12-01', '2027-01-31')", ctx); vm.runInContext("T.CENTRE = ''", ctx); return r; };
  assert.equal(names('Adilabad').map(r => r.name).join(), 'RT-1,RT-2'); const w = names('Warangal'); assert.equal(w[0].name, 'RT-3'); assert.match(w[0].fix.join(), /AB|link in B6/); assert.equal(names('').length, 3);
  v[2][3] = 'Zone'; assert.throws(() => vm.runInContext("connect_({ read: 'x' })", ctx), /has no column Center Name/); });
// Zones and centres (owner, 30-Dec-2026)
const placed = (zone, centre, name, date = '2026-12-28') => { const r = row(A, 'JEE', name, date, '9:00 AM', 'soon'); r[0] = zone; r[1] = centre; return r; };
const many = () => [HEADS, placed('TS', 'Adilabad', 'RT-1'), placed('TS', 'Warangal', 'RT-2'), placed('APTS', 'APTS', 'RT-3'), placed('AP', 'Nellore', 'RT-4'), placed(' ts ', 'ADILABAD ', 'RT-5'), placed('', 'Pune', 'RT-6')];
t('zones and centres: all or some zones, and in them all or some centres', () => {
  const v = many(), took = b => { ctx.b = b; ctx.ss = { getSheetByName: () => gridOf(v) }; try { return vm.runInContext("choose_(b); buildRows_(ss, '2026-12-01', '2027-01-31')", ctx).map(r => r.name.slice(3) + r.centre[0]).join(' '); } finally { vm.runInContext("choose_({})", ctx); } };
  assert.equal(took({ pick: { zones: null, centres: null } }), '1A 2W 3A 4N 5A 6P'); assert.equal(took({ pick: { zones: ['TS'], centres: null } }), '1A 2W 5A'); assert.equal(took({ pick: { zones: ['TS', 'APTS'], centres: ['Adilabad', 'APTS'] } }), '1A 3A 5A');
  assert.equal(took({ pick: { zones: null, centres: ['Nellore'] } }), '4N'); assert.equal(took({ pick: { zones: ['AP'], centres: ['Adilabad'] } }), ''); assert.equal(took({ centre: 'Adilabad' }), '1A 5A'); assert.equal(took({}), '1A 2W 3A 4N 5A 6P');
  assert.equal(took({ pick: { zones: ['constructor'], centres: ['toString'] } }), ''); });
t('connect: every centre comes with its zone and its number of tests', () => {
  const sh = gridOf(many(), { getName: () => 'Testwise details', isSheetHidden: () => false }); ctx.SpreadsheetApp = { openById: () => ({ getName: () => 'Big', getSheets: () => [sh] }) };
  assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext("connect_({ read: 'x' })", ctx))).tabs[0].centres, [{ name: 'APTS', tests: 1, zone: 'APTS' }, { name: 'Adilabad', tests: 2, zone: 'TS' }, { name: 'Nellore', tests: 1, zone: 'AP' }, { name: 'Pune', tests: 1, zone: '' }, { name: 'Warangal', tests: 1, zone: 'TS' }]); });
t('Test Sample tab: every row is as wide as the headings and ends with the centre', () => {
  const v = many().map((r, i) => { r = r.slice(); if (i) { r[10] = new Date('2026-12-10T00:00:00+05:30'); r[27] = 'https://x.vedantu.com/v/' + '5'.repeat(24); } return r; }), wrote = [], cell = (r, c, h, w) => { const x = new Proxy({}, { get: (t, k) => k === 'getValue' ? () => 'SAMPLE ONLY - made by Set up. For the button Test sample in V-Tools. Nothing in this tab is ever uploaded.' : k === 'setValues' ? y => { assert.ok(y.length === h && y.every(q => q.length === w), 'the size of the values'); wrote.push(y); return x; } : () => x }); return x; };
  ctx.big = { getSheetByName: () => gridOf(v) }; ctx.ss = { getSheetByName: () => ({ getRange: cell, setRowHeightsForced: () => {} }) }; vm.runInContext('sampleTab_(ss, big)', ctx);
  assert.equal(wrote.length, 2, 'the headings and the rows'); assert.equal(wrote[0][0].at(-1), 'Centre'); assert.ok(wrote[1].length > 0 && wrote[1].every(r => ['Adilabad', 'Warangal', 'APTS', 'Nellore', 'Pune'].includes(r.at(-1)))); });
t('a set-up without zones and centres is refused, an old one with one centre still works', () => {
  const use = b => { ctx.b = { read: 'r'.repeat(30), work: 'w'.repeat(30), tab: 'Tests', ...b }; const keep = vm.runInContext('JSON.stringify(T)', ctx); try { return vm.runInContext('useBook_(b); JSON.stringify([T.CENTRE, T.PICK])', ctx); } finally { ctx.keep = keep; vm.runInContext('T = JSON.parse(keep)', ctx); } };
  assert.throws(() => use({}), /not complete/); assert.equal(use({ centre: 'Adilabad' }), '["Adilabad",null]'); assert.equal(use({ centre: 'Zone TS', pick: { zones: ['TS'], centres: null } }), '["Zone TS",{"zones":{"ts":true},"centres":null}]'); });
t('a sheet with 24,000 rows: only the needed rows are read whole, and the sheet row in the notes is right', () => {
  const v = [['title'], HEADS]; for (let i = 0; i < 24000; i++) v.push(placed(i % 9 ? 'TN' : 'TS', i % 9 ? 'Salem' : 'Adilabad', 'RT-' + i, i % 3000 < 50 ? '2026-12-28' : '2026-05-01'));
  v[0] = v[1].map((h, i) => i ? '' : h && 'title'); let cells = 0; const g = gridOf(v), get = g.getRange; g.getRange = (r, c, h, w) => { cells += h * w; return get(r, c, h, w); };
  ctx.b = { pick: { zones: ['TS'], centres: null } }; ctx.ss = { getSheetByName: () => g }; const r = vm.runInContext("choose_(b); buildRows_(ss, '2026-12-28', '2026-12-28')", ctx);
  assert.equal(r.length, v.filter(x => x[0] === 'TS' && +x[10] === +v[2][10]).length); assert.ok(r.every(x => x.centre === 'Adilabad' && x.fix[0] === 'no valid test link in AB' + (Number(x.name.slice(3)) + 3))); assert.ok(cells < 24000 * 6);
  const n0 = cells; vm.runInContext("buildRows_(ss, '2026-12-01', '2026-12-31')", ctx); assert.ok(cells - n0 < 24000); vm.runInContext('choose_({})', ctx); });
t('no dangling comma when Zoology is none', () => assert.equal(build([row(N, 'NEET', 'RT-3', '2026-12-28', '9:00 AM', L + 'a'.repeat(24), { zoo: 'None' })])[0].csv[9], 'C; \nP; \nB'));

const plan = o => ({ status: 'Ready', classId: D, title: 'RT-11', start: ist('04/01/2027 09:00:00'), grace: 180, result: ist('07/01/2027 20:00:00'), testId: 'a'.repeat(24), listingId: '', notes: '', ...o });
const live = o => ({ id: 'x1', testTitle: 'RT-11', testId: 'a'.repeat(24), testStartTime: ist('04/01/2027 09:00:00'), joiningGraceTime: ist('04/01/2027 12:00:00'), resultDateTime: ist('07/01/2027 20:00:00'), isTestCancelled: false, entityState: 'ACTIVE', ...o });
const empty = { testId: '' };
t('same test already live', () => assert.equal(decide(plan(), [live()]).act, 'Already scheduled'));
t('live with a wrong time', () => assert.equal(decide(plan(), [live({ resultDateTime: 1e12 })]).act, 'Would correct the listing'));
// Joining Grace Time 30 or 180, chosen in the extension (owner, 23-Dec-2026)
const mins = (n, o) => live({ joiningGraceTime: ist('04/01/2027 09:00:00') + n * 6e4, ...o });
t('grace time: a scheduled test keeps 30 or 180, whatever is chosen; any other number is corrected', () => {
  for (const chosen of GRACE) for (const has of GRACE) { const d = decide(plan({ grace: chosen }), [mins(has)]); assert.deepEqual([d.act, d.grace], ['Already scheduled', has]); }
  const d = decide(plan({ grace: 30 }), [mins(10)]); assert.equal(d.act, 'Would correct the listing'); assert.match(d.why, /late joining until 04\/01 09:10 should be 04\/01 09:30/); });
t('grace time: a test that still needs scheduling gets the chosen one; after the upload it must be exactly that', () => {
  assert.match(decide(plan({ grace: 30 }), [mins(180, empty)]).why, /should be 04\/01 09:30/); assert.match(decide(plan({ grace: 30 }), [mins(180, { resultDateTime: 1e12 })]).why, /should be 04\/01 09:30/);
  assert.equal(decide(plan({ grace: 30 }), [mins(180)], [], Date.now(), true).act, 'Would correct the listing'); assert.equal(decide(plan({ grace: 30 }), [mins(30)], [], Date.now(), true).act, 'Already scheduled'); });
t('cancelled listing does not count', () => assert.equal(decide(plan(), [live({ isTestCancelled: true })]).act, 'Would add a new listing'));
t('one empty listing is reused, (A) is not mixed up', () => { assert.equal(decide(plan(), [live(empty)]).act, 'Would use the empty listing'); assert.equal(decide(plan(), [live({ ...empty, testTitle: 'RT-11(A)' })]).act, 'Similar listing: ask you'); });
t('RT-11 takes its own empty listing when RT-11(A) has one too', () => { const both = [live({ ...empty, id: 'main' }), live({ ...empty, id: 'adv', testTitle: 'RT-11(A)', testStartTime: ist('04/01/2027 18:00:00') })];
  assert.equal(decide(plan(), both).id, 'main'); assert.equal(decide(plan({ title: 'RT-11(A)' }), both).id, 'adv'); });
t('two live copies stop', () => assert.equal(decide(plan(), [live(), live({ id: 'x2' })]).act, 'Duplicate: ask you'));
t('log says scheduled but V-Tools has nothing', () => assert.equal(decide(plan({ status: 'Scheduled' }), []).act, 'Check: missing in V-Tools'));
t('cancelled in V-Tools although the Test Log says scheduled -> new one; its new listing is then right', () => {
  const p = plan({ status: 'Scheduled', listingId: 'old' }), old = live({ id: 'old', isTestCancelled: true }), d = decide(p, [old]);
  assert.deepEqual([d.act, d.id], ['Would add a new listing', undefined]); assert.match(d.why, /cancelled/);
  assert.deepEqual([decide(p, [old, live({ id: 'new' })]).act, decide(p, [old, live({ id: 'new' })]).id, decide(p, [live({ id: 'new' })]).act], ['Already scheduled', 'new', 'Check the Test Log']); });
t('Test ID missing: same listing, also when the date or time is wrong', () => {
  const a = decide(plan(), [live(empty)]), b = decide(plan(), [live({ ...empty, testStartTime: ist('03/01/2027 10:00:00') })]);
  assert.deepEqual([a.act, a.id, b.act, b.id], ['Would use the empty listing', 'x1', 'Would use the empty listing', 'x1']); assert.match(b.why, /start 03\/01 10:00 should be 04\/01 09:00/); });
t('test names are matched across spellings', () => { assert.equal(code('Eklavya-JEE-2027-Revision Test-09-MAIN').base, code('Eklavya-JEE-Rev-9').base); assert.equal(code('13-CT-09-NEET').base, 'CT-9'); assert.ok(code('11JEE RT-10 Advance TS').adv && code('RT-10(A)').adv && !code('RT-10').adv);
  for (const x of ['11-RT-11-JEE-Adv', '12-RT-01-Adv', '11-RT-09-JEE-ADv-TS', 'TL-RT-10-Advance-TS']) assert.ok(code(x).adv, x); assert.ok(!code('11-RT-11-JEE-Mains').adv); });
t('wrong tab is refused', () => assert.throws(() => readPlan('"Test Name","x"\n"a","b"')));
// SOP section 2 table, the CSV and the cross-check, seen from 2 January 2027 (two days before the exam)
const NOW = ist('02/01/2027 10:00:00'), T1 = 'a'.repeat(24), T2 = 'b'.repeat(24), ID = 'c'.repeat(24);
const full = (o = {}) => { const v = { status: 'Ready', cls: 'Class', list: '', id: D, title: 'RT-11', start: '04/01/2027 09:00:00', result: '07/01/2027 20:00:00', test: T1, ...o };
  const q = c => '"' + String(c).replace(/"/g, '""') + '"', day = v.start.slice(0, 10).split('/').reverse().join('-');
  return [v.status, day, v.cls, v.list, v.id, v.title, 'REGULAR', v.start, '180', v.result, 'Chemistry,Mathematics,Physics', 'OPEN', 'A, "b"; \nC; \nD', v.test, '', '', '', 'N', '', ''].map(q).join(','); };
const head = ['Status', ...Array(12).fill('x'), 'Test Id'].join(',');
const planOf = (...r) => readPlan([head, ...r].join('\n'));
t('grace time: the chosen number is in the CSV and must be on the review page; nothing else changes', () => {
  for (const g of GRACE) { const base = planOf(full()), p = withGrace(base, g), jobs = [{ p: p[0], d: decide(p[0], [], p, NOW) }], csv = makeCsv(jobs), r = parseCsv(csv)[2];
    assert.equal(r[5], String(g)); assert.deepEqual(r.filter((c, i) => i !== 5), parseCsv(makeCsv([{ p: base[0], d: {} }]))[2].filter((c, i) => i !== 5));
    assert.deepEqual(crossCheck(csv, p, {}, NOW, [0, 10]), []); assert.equal(base[0].raw[8], '180');
    const wrong = csv.replace(',' + g + ',', ',' + (210 - g) + ','); assert.equal(crossCheck(wrong, p, {}, NOW, [0, 10]).length, 1);
    const said = n => [{ cls: D, title: 'RT-11', lines: [`Test ${T1} is added`, 'Test Start Time added is: 2027-01-04 09:00:00', 'Joining grace time added is: ' + n, 'Subjects added are: Chemistry,Mathematics,Physics', 'Syllabus type added is: OPEN'] }];
    assert.deepEqual(checkReview(said(g), jobs).bad, []); assert.ok(checkReview(said(210 - g), jobs).bad.length); }
  assert.deepEqual([graceOr(30), graceOr(180), graceOr(undefined), graceOr(45)], [30, 180, 180, 180]); assert.equal(withGrace(planOf(full()), undefined)[0].grace, 180); });
const act = (l, o) => { const p = planOf(full(o)); return decide(p[0], l, p, NOW); };
t('SOP: cancelled listing -> new one, Listing ID blank', () => { const d = act([live({ id: ID, isTestCancelled: true })]); assert.equal(d.act, 'Would add a new listing'); assert.equal(d.id, undefined); assert.match(d.why, /cancelled/); assert.equal(d.seen.length, 1); });
t('SOP: live but wrong Test ID on the same day -> same listing', () => { const d = act([live({ id: ID, testId: T2 })]); assert.equal(d.act, 'Would correct the listing'); assert.equal(d.id, ID); assert.match(d.why, /Test ID/); });
t('wrong Test ID on another day -> ask', () => assert.match(act([live({ testId: T2, testStartTime: ist('30/12/2026 09:00:00') })]).act, /ask you/));
t('SOP: cancelled one plus live one -> use the live one', () => assert.equal(act([live({ id: 'old', isTestCancelled: true }), live({ ...empty, id: ID })]).id, ID));
t('linked listing plus a leftover empty one -> duplicate', () => assert.equal(act([live(), live({ ...empty, id: 'x2' })]).act, 'Duplicate: ask you'));
t('the same test name planned on two dates is not a duplicate', () => { const p = planOf(full(), full({ test: T2, start: '08/01/2027 09:00:00', result: '11/01/2027 20:00:00' }));
  assert.equal(decide(p[0], [live(), live({ id: 'x2', testId: T2, testStartTime: ist('08/01/2027 09:00:00') })], p, NOW).act, 'Already scheduled'); });
t('a started exam is never changed', () => assert.equal(decide(planOf(full())[0], [live({ resultDateTime: 1 })], [], ist('04/01/2027 09:30:00')).act, 'Already started: ask you'));
t('a test without a Test ID is left out, the other tests of that day still go up', () => {
  const p = planOf(full(), full({ title: 'RT-12', test: '', id: 'e'.repeat(24), status: 'Needs fixing' })), d = p.map(x => decide(x, [], p, NOW));
  assert.deepEqual(d.map(x => x.act), ['Would add a new listing', 'Fix the planner first']);
  assert.deepEqual(crossCheck(makeCsv([{ p: p[0], d: d[0] }]), p, {}, NOW), []); });
t('the automatic run at a chosen time, for the chosen number of days', () => {
  const at = (time, s) => autoDue({ on: true, from: 1, to: 6, at: time }, ist(s));
  assert.deepEqual(['21/12/2026 09:29:59', '21/12/2026 09:30:00', '21/12/2026 10:29:59', '21/12/2026 10:30:00', '21/12/2026 18:00:00'].map(s => at('09:30', s)), [false, true, true, false, false]);
  assert.deepEqual(['21/12/2026 23:45:00', '22/12/2026 00:05:00'].map(s => at('23:30', s)), [true, false]);
  assert.equal(at('99:99', '21/12/2026 18:00:00'), true);
  assert.deepEqual([autoAt(null), autoAt({ at: '07:05' }), clock('00:05'), clock('12:00'), clock('18:00')], ['18:00', '07:05', '12:05 AM', '12:00 PM', '6:00 PM']);
  assert.deepEqual([autoDays(null), autoDays({ days: 2 }), autoDays({ days: 5 }), autoDays({ days: 9 })], [[0, 3], [0, 2], [0, 5], [0, 3]]); });
t('the automatic run: chosen weekdays only, 18:00 to 19:00, once a day, never Sunday', () => {
  const a = { on: true, from: 1, to: 2 }, at = (s, x = a) => autoDue(x, ist(s)); // 21-Dec-2026 is a Monday
  assert.deepEqual(['21/12/2026 17:59:59', '21/12/2026 18:00:00', '22/12/2026 18:59:00', '22/12/2026 19:00:00', '23/12/2026 18:10:00'].map(s => at(s)), [false, true, true, false, false]);
  assert.equal(at('27/12/2026 18:10:00', { on: true, from: 0, to: 7 }), false);
  assert.equal(at('21/12/2026 18:10:00', { ...a, last: '2026-12-21' }), false);
  assert.equal(at('21/12/2026 18:10:00', { ...a, on: false }), false);
  assert.equal(at('21/12/2026 18:10:00', null), false); });
t('only exams 1-2 days ahead go into the CSV', () => { const [p] = planOf(full()); const at = d => inWindow(p, ist(d + ' 10:00:00')); assert.deepEqual([at('01/01/2027'), at('02/01/2027'), at('03/01/2027'), at('04/01/2027')], [false, true, true, false]); });
t('Test schedule: the chosen dates, today to 90 days ahead, as far as the plan goes', () => {
  const now = ist('30/12/2026 23:30:00'), at = (a, b) => chosenDays(a, b, now);
  assert.deepEqual([at('2026-12-30', '2026-12-30'), at('2026-12-30', '2027-01-09'), at('2027-01-02', '2027-01-04')], [[0, 0], [0, 10], [3, 5]]);
  assert.match(at('2026-12-29', '2026-12-30'), /today or later/); assert.match(at('2027-01-04', '2027-01-02'), /not be before/); assert.match(at('2026-12-30', '2027-03-31'), /at most 90 days/); assert.match(at('', '2027-01-02'), /both dates/);
  assert.deepEqual([at('2027-03-15', '2027-03-15'), at('2027-01-29', '2027-02-15')], [[75, 75], [30, 47]]); assert.equal(vm.runInContext('T.FAR', ctx), FAR);
  const line = to => 'Built 30-Dec-2026 23:29 for 2026-12-30 to ' + to + ': 4 scheduled, 20 ready\n2 rows same'; assert.equal(planTooShort(line('2027-01-09'), 10, now), ''); assert.match(planTooShort(line('2027-01-09'), 47, now), /only goes up to 09-01-2027/); assert.equal(planTooShort(line('2027-02-15'), 47, now), ''); });
t('Test schedule takes exams from today up to 4 days ahead, and the cross-check agrees', () => {
  const [p] = planOf(full()), at = d => inWindow(p, ist(d + ' 07:00:00'), NEXT4);
  assert.deepEqual([at('30/12/2026'), at('31/12/2026'), at('03/01/2027'), at('04/01/2027'), at('05/01/2027')], [false, true, true, true, false]);
  const now = ist('31/12/2026 10:00:00'), d = decide(p, [], [p], now), csv = makeCsv([{ p, d }]);
  assert.deepEqual(crossCheck(csv, [p], {}, now, NEXT4), []);
  assert.match(crossCheck(csv, [p], {}, now)[0], /V-Tools now says/); });

t('four tests, two without a Test ID: tried again every day until all are scheduled, then only the next exam', () => { // owner's example, 22-Dec-2026
  const ids = [A, D, N, 'c'.repeat(24)], hex = i => String(i + 1).repeat(24), vtools = {};
  const mk = (classId, i, start, ready) => plan({ classId, start: ist(start), date: start.slice(6, 10) + '-' + start.slice(3, 5) + '-' + start.slice(0, 2), testId: ready ? hex(i) : '', status: ready ? 'Ready' : 'Needs fixing', notes: 'no Test ID', title: 'RT-1' + i });
  const day = (now, plans) => { const todo = plans.filter(p => toUpload(p, decide(p, vtools[p.classId] || [], plans, ist(now)), ist(now), autoDays({ days: 3 })));
    todo.forEach(p => (vtools[p.classId] ??= []).push(live({ id: 'id' + p.title, testTitle: p.title, testId: p.testId, testStartTime: p.start, joiningGraceTime: p.start + p.grace * 6e4, resultDateTime: p.result }))); return todo.map(p => p.title); };
  const first = ready => ids.map((c, i) => mk(c, i, '07/01/2027 09:00:00', ready || i < 2)), next = ids.map((c, i) => mk(c, i + 4, '11/01/2027 09:00:00', true));
  assert.deepEqual(day('01/01/2027 11:00:00', first(false)), []); // more than 3 days away
  assert.deepEqual(day('04/01/2027 11:00:00', first(false)), ['RT-10', 'RT-11']);
  assert.deepEqual(day('05/01/2027 11:00:00', first(false)), []); // still no Test ID: nothing twice
  assert.deepEqual(day('06/01/2027 11:00:00', first(true)), ['RT-12', 'RT-13']);
  assert.deepEqual(day('07/01/2027 08:00:00', first(true)), []);
  assert.deepEqual(day('08/01/2027 11:00:00', [...first(true), ...next]), ['RT-14', 'RT-15', 'RT-16', 'RT-17']); });
t('the next automatic run: next chosen weekday, never Sunday', () => {
  const at = (a, s) => { const r = nextRun({ on: true, from: 1, to: 6, at: '18:00', ...a }, ist(s)); return r && new Date(r + 198e5).toISOString().slice(0, 16); };
  assert.deepEqual([at({}, '26/12/2026 18:05:00'), at({}, '22/12/2026 18:05:00'), at({ from: 2, to: 2, at: '07:30' }, '22/12/2026 08:00:00'), at({ on: false }, '22/12/2026 18:05:00')], ['2026-12-28T18:00', '2026-12-23T18:00', '2026-12-29T07:30', null]); });
t('the Telegram report: already scheduled, scheduled now, not scheduled with what is missing, next attempt', () => {
  const now = ist('26/12/2026 18:00:00'), mk = (o, l = []) => { const [p] = planOf(full(o)); return { p, d: decide(p, l, [p], now) }; };
  const done = mk({ title: 'CT-1' }, [live({ testTitle: 'CT-1' })]), up = mk({ title: 'CT-2', test: T2 }), late = mk({ title: 'CT-3', test: '', status: 'Needs fixing', start: '28/12/2026 09:00:00' }), wait = mk({ title: 'CT-4', test: '', status: 'Needs fixing', start: '29/12/2026 09:00:00' });
  const next = nextRun({ on: true, from: 1, to: 6, at: '18:00' }, now), r = { jobs: [done, up, late, wait], up: [testKey(up.p)], confirmed: true }, text = runReport('Run', r, next), part = n => text.split('\n\n').find(x => x.startsWith(n));
  assert.equal(tally(r), '1 already scheduled, 1 scheduled now, 2 not scheduled');
  assert.match(part('ALREADY'), /\(1\)\n- CT-1, Class, 04\/01 09:00, joining grace time 180 minutes$/); assert.match(part('SCHEDULED NOW'), /CT-2/);
  const [, a, b] = part('NOT SCHEDULED').split('\n- ');
  assert.match(a, /CT-3[^]*Missing in the sheet: test link[^]*In the sheet: classroom ID, date, time[^]*Missing in V-Tools: Listing ID[^]*No next attempt before the exam/); assert.match(b, /CT-4/); assert.doesNotMatch(b, /No next attempt/);
  assert.match(text, /Next attempt: Monday 28-12-2026, 6:00 PM$/);
  const stopped = runReport('Run', { jobs: [up], stop: 'You did not approve the upload.' }, next); assert.match(stopped, /NOT SCHEDULED \(1\)/); assert.match(stopped, /The run stopped: You did not/); assert.doesNotMatch(stopped, /Confirm was pressed/);
  assert.match(runReport('Run', { jobs: [up], confirmed: true }, next), /could not check the result/); });
t('what goes into the CSV tab: scheduled tests and those to schedule, not the ones a person must look at', () => {
  assert.deepEqual(['Already scheduled', 'Would add a new listing', 'Would correct the listing', 'Check the Test Log', 'Fix the planner first', 'Duplicate: ask you', 'Similar listing: ask you', 'Already started: ask you', 'Check: missing in V-Tools'].map(act => inCsv({ act })), [true, true, true, true, false, false, false, false, false]);
  const p = plan({ notes: 'time in M295 cannot be read, 09:00 assumed; no valid test link in AB295', testId: '', status: 'Needs fixing' }); assert.equal(facts(p, decide(p, [])).missing, 'test link, time');
  const x = facts(p, decide(p, [live(empty)])); assert.deepEqual([x.toolsPresent, x.toolsMissing], ['Listing ID (not cancelled), date and time', 'Test ID']);
  assert.match(facts(p, decide(p, [live({ ...empty, testStartTime: ist('03/01/2027 10:00:00') })])).toolsMissing, /Test ID, the right date and time \(it has 03\/01 10:00\)/); assert.match(facts(p, decide(p, [live({ isTestCancelled: true })])).toolsMissing, /cancelled/); });
t('a long message is cut between lines, nothing is lost', () => { const text = Array.from({ length: 300 }, (_, i) => 'line ' + i + ' ' + 'x'.repeat(40)).join('\n'), got = parts(text); assert.ok(got.length > 3 && got.every(x => x.length <= 3900)); assert.equal(got.join('\n'), text); assert.deepEqual(parts('a\n\nb'), ['a\n\nb']); });
const plan2 = planOf(full(), full({ id: A, title: 'CT-15', test: T2 })), v = { [D]: [live({ ...empty, id: ID })], [A]: [] };
const csvOf = () => makeCsv(plan2.map(p => ({ p, d: decide(p, v[p.classId], plan2, NOW) })));
t('CSV: existing Listing ID in column A, blank for a new one', () => { const r = parseCsv(csvOf()); assert.deepEqual([r.length, r[2][0], r[3][0], r[2].length, r[2][9]], [4, ID, '', 15, 'A, "b"; \nC; \nD']); assert.doesNotMatch(csvOf(), /^"/); });
t('cross-check passes a good file', () => assert.deepEqual(crossCheck(csvOf(), plan2, v, NOW), []));
const caught = (name, csv, found = v, re = /./) => t('cross-check catches ' + name, () => { const b = crossCheck(csv, plan2, found, NOW); assert.ok(b.length); assert.match(b.join(), re); });
caught('a missing Listing ID', csvOf().replace('\n' + ID, '\n'), v, /Listing ID should be/);
caught('a wrong Listing ID', csvOf().replace(ID, 'd'.repeat(24)), v, /not a live listing/);
caught('a changed time', csvOf().replace('07/01/2027 20:00:00', '08/01/2027 20:00:00'), v, /differs/);
caught('a wrong Test ID', csvOf().replace(T1, 'soon'), v, /does not match/);
caught('a listing cancelled in the meantime', csvOf(), { ...v, [D]: [live({ ...empty, id: ID, isTestCancelled: true })] }, /should be blank/);
caught('a test somebody else scheduled in the meantime', csvOf(), { ...v, [A]: [live({ testId: T2, testTitle: 'CT-15' })] }, /Already scheduled/);
caught('a row that is in twice', csvOf() + csvOf().split('\n').slice(2).join('\n'), v, /twice/);
// The review page, with V-Tools' real wording from 22-Dec-2026
const p3 = planOf(full({ title: 'CT-15', id: A, test: T2 }))[0], job = [{ p: p3, d: {} }];
const warn = 'Warning: Exam Integrity Rules? is empty, but this is a ranked test (start time and joining grace time set), so it will be stored as STANDARD';
const lines = [`Test ${T2} is added`, 'Test Some V-Tools Name is added', 'Test Start Time added is: 2027-01-04 09:00:00', 'Joining grace time added is: 180', 'Subjects added are: Chemistry,Mathematics,Physics', 'Syllabus type added is: OPEN', warn];
const rev = (o = {}) => checkReview([{ cls: A, title: 'CT-15', lines, ...o }], job);
t('review page: exactly our new test passes', () => assert.deepEqual(rev(), { bad: [], look: [] }));
t('review page: wrong time stops', () => assert.ok(rev({ lines: lines.map(x => x.replace('09:00:00', '14:00:00')) }).bad.length));
t('review page: missing Test ID stops', () => assert.ok(rev({ lines: lines.slice(1) }).bad.length));
t('review page: any unknown line stops', () => assert.match(rev({ lines: lines.concat('Test is cancelled') }).bad.join(), /unexpected/));
t('review page: another class or an extra row stops', () => { assert.ok(rev({ cls: D }).bad.length); assert.ok(checkReview([{ cls: A, title: 'CT-15', lines }, { cls: A, title: 'x', lines }], job).bad.length); });
// JMMT tests (owner, 30-Dec-2026): tag AITS and Exam Integrity Rules? = OFF, for them only
const jm = (o = {}) => full({ title: 'Eklavya-JEE-2026-JMMT-04', id: A, test: T2, ...o }), tagged = l => l.map(p => ({ ...p, raw: p.raw.map((c, i) => i === 16 && /JMMT/.test(p.title) ? 'AITS' : c) }));
t('JMMT: the CSV has the tag and a 16th column with OFF; a file without JMMT tests is as before', () => {
  const p = tagged(planOf(full(), jm())), both = p.map(x => ({ p: x, d: {} })), r = parseCsv(makeCsv(both)), plain = parseCsv(makeCsv([both[0]]));
  assert.deepEqual(r.map(x => x.length), [16, 16, 16, 16]); assert.deepEqual([r[0][15], r[1][15]], ['Exam Integrity Rules?', 'OFF/STANDARD/AI_ASSISTED']); assert.deepEqual([r[2][13], r[2][15], r[3][13], r[3][14], r[3][15]], ['', '', 'AITS', 'N', 'OFF']);
  assert.deepEqual(plain.map(x => x.length), [15, 15, 15]); assert.deepEqual(plain[2], r[2].slice(0, 15));
  const plan = p, none = { [D]: [], [A]: [] }, check = csv => crossCheck(csv, plan, none, NOW).join(); const days = [0, 400]; const ok = crossCheck(makeCsv(both), plan, none, NOW, days); assert.deepEqual(ok, []);
  assert.match(check(makeCsv(both).replace(/OFF\n$/, '\n')), /JMMT test needs/); assert.match(check(makeCsv(both).replace('AITS', '')), /JMMT test needs|differs/); });
t('JMMT: what V-Tools says about the tag and the integrity rules goes to the owner and does not stop the upload; other tests still stop at an unknown line', () => {
  const p = tagged(planOf(jm()))[0], says = 'Warning: Exam Integrity Rules? is OFF, but this is a ranked test (start time and joining grace time set), so it will be stored as STANDARD';
  const r = checkReview([{ cls: A, title: p.title, lines: lines.map(x => x === warn ? says : x).concat('Tags added are: AITS') }], [{ p, d: {} }]); assert.deepEqual(r.bad, []); assert.equal(r.look.length, 1); assert.match(r.look[0], /V-Tools says: .*stored as STANDARD; Tags added are: AITS/);
  assert.match(rev({ lines: lines.concat('Tags added are: AITS') }).bad.join(), /unexpected/); });
t('review page: a changed existing listing is left to the owner', () => { const r = checkReview([{ cls: A, title: 'CT-15', lines: ['syllabus is added /syllabus is changed'] }], [{ p: p3, d: { id: ID } }]); assert.equal(r.bad.length, 0); assert.match(r.look[0], /Listing c+/); });
// Biology and Botany + Zoology are one subject (owner, 23-Dec-2026). V-Tools' real answers of that day: its error page has the right class and title, but a wrong row number and Listing ID.
const DIFF = 'Test subject and Upload subject are different';
const bio = planOf(full({ title: 'RT-11', id: A, test: T2 })).concat(planOf(full({ title: 'RT-11', id: D, test: T1 }))).map(p => ({ ...p, raw: p.raw.map((c, i) => i === 10 ? 'Chemistry,Physics,Biology' : c) }));
const bioJobs = bio.map(p => ({ p, d: {} })), bioCsv = makeCsv(bioJobs), said2 = (cls, ...errors) => [{ cls, title: 'RT-11', errors }];
t('Biology: only the refused test goes again, with Botany and Zoology, all else the same', () => {
  const a = parseCsv(bioCsv), b = parseCsv(botanyZoology(bioCsv, said2(A, DIFF))); assert.equal(b[2][7], 'Chemistry,Physics,Botany,Zoology'); assert.equal(b[3][7], 'Chemistry,Physics,Biology');
  b[2][7] = a[2][7]; assert.deepEqual(b, a); });
t('Biology: any other error stops, also next to this one, and so does a second refusal', () => {
  assert.equal(botanyZoology(bioCsv, said2(A, 'Invalid Test Id')), null); assert.equal(botanyZoology(bioCsv, said2(A, DIFF, 'Invalid Test Id')), null);
  assert.equal(botanyZoology(bioCsv, said2(A, DIFF).concat(said2(D, 'Invalid Test Id'))), null); assert.equal(botanyZoology(bioCsv, said2('0'.repeat(24), DIFF)), null); assert.equal(botanyZoology(bioCsv, []), null); assert.equal(botanyZoology(bioCsv, said2(A)), null);
  assert.equal(botanyZoology(botanyZoology(bioCsv, said2(A, DIFF)), said2(A, DIFF)), null); });
t('Biology: a JEE test with different subjects stops', () => assert.equal(botanyZoology(makeCsv(job), [{ cls: A, title: 'CT-15', errors: [DIFF] }]), null));
t('Biology: the review page may say Botany,Zoology for Biology, but no other subject', () => {
  const r = subjects => checkReview([{ cls: A, title: 'RT-11', lines: lines.map(x => /^Subjects/.test(x) ? 'Subjects added are: ' + subjects : x) }], [bioJobs[0]]).bad.length;
  assert.equal(r('Chemistry,Physics,Biology'), 0); assert.equal(r('Chemistry,Physics,Botany,Zoology'), 0); assert.ok(r('Chemistry,Mathematics,Physics')); assert.ok(r('Chemistry,Physics')); assert.ok(r('Chemistry,Physics,Botany')); });
t('a refused file names the test', () => assert.match(refused(said2(A, 'Invalid Test Id'), bioJobs), /nothing was changed.*RT-11, .+: Invalid Test Id/));
t('the uploader choice is read only from the right tab', () => { assert.equal(readChoice('"Adilabad",""\n"Who uploads tests to V-Tools?","Antigravity"'), 'Antigravity'); assert.equal(readChoice('"Adilabad","Dhristi"\n"Adilabad","x"'), ''); assert.equal(NOBODY, 'Cloud only (no upload)'); });
t("only upload.js presses V-Tools buttons: Upload, Confirm, Back and the next page of the review table, once each", () => { const src = f => fs.readFileSync(path.join(__dirname, "../chrome-extension", f), "utf8");
  for (const f of ["panel.js", "background.js", "decide.js"]) assert.doesNotMatch(src(f), /bulkUpload|\.click\(/); assert.deepEqual(src("upload.js").match(/\w+\.click\(/g), ["up.click(", "next.click(", "b.click(", "back.click("]); assert.doesNotMatch(src("changes.js"), /document|\.click\(/);
  assert.equal(src("panel.js").match(/pressConfirm/g).length, 1); assert.doesNotMatch(src("panel.js").split("async function practice()")[1], /pressConfirm|finish\(|review\(/);
  const checkOnly = src("panel.js").split("async function examine(")[1].split("// Automation (owner")[0]; assert.match(checkOnly, /async function check\(/); assert.doesNotMatch(checkOnly, /pressConfirm|sendToReview|review\(|schedule\(/); });
t('sample: an older test that matches V-Tools is recognised, its cancelled twin is not used', () => { const old = { ...p3, title: 'CT-09', start: ist('21/12/2026 09:00:00'), result: ist('24/12/2026 20:00:00'), grace: 180, status: 'Scheduled', listingId: ID };
  const l = o => ({ id: ID, testTitle: '13-CT-09-NEET', testId: old.testId, testStartTime: old.start, joiningGraceTime: old.start + 108e5, resultDateTime: old.result, isTestCancelled: false, entityState: 'ACTIVE', ...o });
  const d = decide(old, [l({ id: 'e'.repeat(24), testTitle: 'CT-09', testId: '', testStartTime: old.start - 2 * 864e5, isTestCancelled: true }), l(), l({ id: 'f'.repeat(24), testTitle: 'RT-11', testId: '' })], [old], Date.parse('2027-03-01'));
  assert.equal(d.act, 'Already scheduled'); assert.equal(d.id, ID); assert.equal(d.seen.length, 2); });
t('sample: a missing tab is named', () => assert.throws(() => readPlan('"x","y"', 'Sample Tests'), /Sample Tests was not found/));

// Ready for changes in V-Tools (owner, 02-Jan-2027)
Object.assign(globalThis, require('../chrome-extension/decide.js'));
const CH = require('../chrome-extension/changes.js'), { matchTemplate, fillTemplate, choose, COLS } = CH;
const q = c => /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c, templ = (f = x => x) => { const cols = f(COLS.map(c => c.slice())); return [cols.map(c => q(c[0])).join(','), cols.map(c => q(c[1])).join(',')].join('\r\n') + '\r\n'; };
const ownCsv = makeCsv(planOf(full()).map(p => ({ p, d: {} }))), jmCsv = makeCsv(tagged(planOf(full(), jm())).map(p => ({ p, d: {} }))), match = (text, csv = ownCsv, memory = []) => matchTemplate(text, parseCsv(csv), memory);
const filled = (text, csv, memory) => { const m = match(text, csv, memory); assert.ok(m.cols, JSON.stringify(m)); return { ...m, rows: parseCsv(fillTemplate(csv, m.cols)) }; };
const answer = (text, csv, pick, memory = []) => { const m = match(text, csv, memory); assert.ok(m.ask, JSON.stringify(m)); const c = typeof pick === 'string' ? { row: m.ask.typed(pick) } : m.ask.choices.find(x => pick.test(x.text)); assert.ok(c, m.ask.choices.map(x => x.text).join()); return memory.concat([c.row]); };
t('template: unchanged -> nothing is asked, V-Tools gets its own headings and our values, OFF only for JMMT', () => {
  const a = parseCsv(ownCsv), m = filled(templ(), ownCsv); assert.deepEqual(m.learn, []); assert.deepEqual(m.rows[0], COLS.map(c => c[0])); assert.deepEqual(m.rows[2], a[2].concat(''));
  const j = filled(templ(), jmCsv).rows; assert.deepEqual([j[2][15], j[3][13], j[3][15]], ['', 'AITS', 'OFF']); });
t('template: another order of the columns goes on by itself, every value stays under its heading', () => {
  const m = filled(templ(c => c.slice().reverse()), jmCsv), own = parseCsv(jmCsv), head = m.rows[0]; assert.deepEqual(m.learn, []);
  for (const i of [2, 3]) COLS.forEach(([h], k) => assert.equal(m.rows[i][head.indexOf(h)], own[i][k] ?? '', h)); });
t('template: a renamed heading is asked once, then the answer is used; an exam value never goes into a wrong column', () => {
  const text = templ(c => { c[2][0] = 'Name of the Test*'; return c; }), m = match(text); assert.match(m.ask.text, /"Name of the Test\*"[^]*No longer there: Test Title\*/); assert.equal(m.ask.choices[0].text, 'It is the old column Test Title*'); assert.equal(m.ask.choices.some(x => /empty/i.test(x.text)), false);
  const memory = answer(text, ownCsv, /old column Test Title/); assert.equal(filled(text, ownCsv, memory).rows[2][2], parseCsv(ownCsv)[2][2]); assert.ok(match(text, ownCsv, []).ask, 'a deleted row is asked again'); });
t('template: a new column: empty, one of the allowed values, or typed; with a * it must be filled in', () => {
  const plus = (h, note) => templ(c => c.concat([[h, note]])), last = r => r.rows[2].at(-1);
  const mode = plus('Exam Mode', 'ONLINE/OFFLINE'); assert.deepEqual(match(mode).ask.choices.map(x => x.text), ['Leave it empty', 'ONLINE', 'OFFLINE']); assert.equal(match(mode).ask.type, false);
  assert.equal(last(filled(mode, ownCsv, answer(mode, ownCsv, /empty/))), ''); assert.equal(last(filled(mode, ownCsv, answer(mode, ownCsv, /^OFFLINE$/))), 'OFFLINE');
  const star = plus('Centre Code*', 'code of the centre'); assert.deepEqual(match(star).ask.choices, []); assert.equal(match(star).ask.type, true); assert.match(match(star).ask.text, /must be filled in/); assert.equal(last(filled(star, ownCsv, answer(star, ownCsv, 'ADB, 1'))), 'ADB, 1'); });
t('template: a column that is gone: empty for us = goes on and remembers it; needed = stop', () => {
  const less = h => templ(c => c.filter(x => x[0] !== h)), m = match(less('tags')); assert.equal(m.learn.length, 1); assert.match(CH.changeText(m.learn[0]), /"tags" -> gone/); assert.deepEqual(match(less('tags'), ownCsv, m.learn).learn, []);
  assert.match(match(less('tags'), jmCsv).stop, /tags/); assert.match(match(less('Test Id')).stop, /Test Id/); assert.match(match(less('Exam Integrity Rules?'), jmCsv).stop, /Integrity/); });
t('template: a changed note is asked with both notes and our value; still allowed values need no question', () => {
  const note = (i, x) => templ(c => { c[i][1] = x; return c; }), date = note(4, 'format: yyyy-mm-dd HH24:MM'), m = match(date); assert.match(m.ask.text, /Before: format: dd\/mm\/yy[^]*Now: format: yyyy-mm-dd[^]*04\/01\/2027 09:00:00/); assert.deepEqual(m.ask.choices.map(x => x.text), ['The same values as before']);
  assert.ok(match(date, ownCsv, answer(date, ownCsv, /same values/)).cols); const type = parseCsv(ownCsv)[2][3] || 'REGULAR'; assert.ok(match(note(3, `NEW/${type}/OTHER`)).cols); assert.ok(match(note(3, 'NEW/OTHER')).ask); });
t('template: an optional column that must now be filled in is asked; unreadable or strange files stop', () => {
  const star = templ(c => { c[12][0] = 'Number of Days Test is Valid*'; return c; }), m = match(star); assert.match(m.ask.text, /must now be filled in/); const r = filled(star, ownCsv, answer(star, ownCsv, '7')); assert.equal(r.rows[2][12], '7');
  for (const x of ['', '<!doctype html><html><body>Sign in</body></html>', 'a,b\n1,2', templ(c => c.concat([c[1].slice()]))]) assert.ok(match(x).stop, x.slice(0, 30)); });
t('page: a part is found by its words in any writing; by its place only when it is the only one and sounds harmless', () => {
  assert.deepEqual(choose('upload', ['Remove', 'UPLOAD ']), { i: 1 }); assert.deepEqual(choose('upload', ['Submit file']), { i: 0, fresh: true }); assert.deepEqual(choose('upload', ['Submit file', 'Remove']), { i: 0, fresh: true }); assert.deepEqual(choose('upload', ['Submit file', 'Preview']), {});
  for (const x of ['Upload and confirm', 'Schedule now', 'Delete file', 'Clear', 'Save']) assert.deepEqual(choose('upload', [x]), {}, x);
  assert.deepEqual(choose('confirm', ['Back', 'Approve']), {}); assert.deepEqual(choose('confirm', ['Approve']), {}); assert.deepEqual(choose('confirm', ['Confirm changes', 'Confirm changes']), { many: 2 }); assert.deepEqual(choose('confirm', []), {});
  const memory = [[CH.nameOfPart('confirm'), 'Confirm changes', 'Approve', 'This is it']]; assert.deepEqual(choose('confirm', ['Back', 'Approve'], memory), { i: 1 }); assert.deepEqual(choose('classId', ['Batch ID', 'Test ID', 'Listing ID']), {});
  assert.equal(CH.nearest(['Test ID', 'Listing ID', 'Batch ID of the classroom'], 'Classroom ID')[0][0], 'Batch ID of the classroom'); });
t('review page: new words for our own values go to the owner, another value always stops', () => {
  const other = lines.map(x => x.replace('Test Start Time added is: 2027-01-04 09:00:00', 'The test begins on 04/01/2027 09:00')); let r = rev({ lines: other }); assert.deepEqual(r.bad, []); assert.match(r.look[0], /words I do not know: The test begins on/);
  assert.ok(rev({ lines: other.map(x => x.replace('04/01/2027 09:00', '04/01/2027 10:00')) }).bad.length); assert.match(rev({ lines: lines.concat('Result Date Time added is: 2027-01-09 20:00:00') }).bad.join(), /unexpected/);
  assert.ok(rev({ lines: lines.map(x => x.replace('added is: 180', 'added is: 30')) }).bad.length); r = rev({ lines: lines.concat('Proctoring mode is STANDARD') }); assert.deepEqual(r.bad, []); assert.equal(r.look.length, 1); });
t('review page: a listing that is changed, with the real words of 02-Jan-2027; another value than ours stops', () => {
  const d = { id: ID, seen: [{ id: ID, testTitle: 'CT 15 old ' }] }, is = (title, ...l) => checkReview([{ cls: A, title, lines: l }], [{ p: p3, d }]);
  const real = ['TestId ' + T2 + ' is added', 'Test Title is changed from CT 15 old to CT-15', 'syllabus is added /syllabus is changed', 'Proctoring mode changed from OFF to STANDARD', warn, 'Test Start Time is changed from 03/01/2027 18:00 to 04/01/2027 09:00', 'Result Date Time is changed from 06/01/2027 20:00 to 07/01/2027 20:00'];
  assert.deepEqual(is('CT-15', ...real).bad, []); assert.deepEqual(is('CT 15 old', ...real).bad, []); assert.equal(is('CT-15', ...real).look.length, 1); assert.ok(is('CT-16', ...real).bad.length);
  for (const x of ['Test Start Time is changed from 04/01/2027 09:00 to 04/01/2027 20:00', 'Result Date Time is changed from 07/01/2027 20:00 to 08/01/2027 20:00', 'TestId ' + T1 + ' is added', 'Test is cancelled']) assert.equal(is('CT-15', x).bad.length, 1, x); });

// V-Tools gives a listing the name of the linked test paper. These are its real lines: 23-Dec-2026 (approved and scheduled right) and 02-Jan-2027 (1.12.0 stopped here by mistake).
const realRow = (title, testId, from, to, start, result, o = {}) => { const p = { ...p3, title, testId, grace: o.grace || 180, start: ist(start + ':00'), result: ist(result + ':00') }, d = { id: ID, seen: [{ id: ID, testTitle: from }] };
  return checkReview([{ cls: p.classId, title, lines: [`TestId ${testId} is added`, `Test Title is changed from ${from} to ${to}`, ...(o.lines || []), 'syllabus is added /syllabus is changed', 'Proctoring mode changed from OFF to STANDARD', warn] }], [{ p, d }]); };
t('review page: the name of the test paper is normal, with the real lines of 23-Dec-2026 and 02-Jan-2027', () => {
  const rows = [
    realRow('RT-11', '6b2aace1e0fadf50824c8560', 'RT-11', '11-RT-11-NEET', '28/12/2026 10:00', '31/12/2026 20:00', { grace: 30, lines: ['Joining Grace Time is changed from 180 minutes to 30 minutes', 'Test Start Time is changed from 28/12/2026 14:00 to 28/12/2026 10:00'] }),
    realRow('RT-11', '6b2b7cff60ab35239dc4ec24', 'RT-11', '13-RT-11-NEET', '28/12/2026 10:00', '31/12/2026 20:00', { grace: 30, lines: ['Joining Grace Time is changed from 180 minutes to 30 minutes', 'Test Start Time is changed from 26/12/2026 09:00 to 28/12/2026 10:00', 'Subjects is/are changed from Biology,Chemistry,Physics to Botany,Chemistry,Physics,Zoology', 'Result Date Time 31/12/2026 20:00 is added'] }),
    realRow('RT-11', '6b35ee2c8406df1d183e8e7b', 'RT-11', '11-RT-11-JEE-Mains', '04/01/2027 09:00', '07/01/2027 20:00'),
    realRow('RT-11(A)', '6b34c55dc084795a80985a79', 'RT-11(A)', '11-RT-11-JEE-Adv', '04/01/2027 20:00', '05/01/2027 03:00', { lines: ['Test Start Time is changed from 04/01/2027 18:00 to 04/01/2027 20:00', 'Result Date Time is changed from 05/01/2027 01:00 to 05/01/2027 03:00'] })];
  for (const r of rows) { assert.deepEqual(r.bad, []); assert.equal(r.look.length, 1); assert.doesNotMatch(r.look[0], /another exam/); assert.match(r.look[0], /Test Title is changed from/); } });
t('review page: a test paper of another exam does not stop, the owner is told first', () => {
  const is = (title, to) => realRow(title, T2, title, to, '04/01/2027 09:00', '07/01/2027 20:00');
  for (const [title, to] of [['RT-11', '11-RT-10-JEE-Mains'], ['RT-11', '11-CT-11-JEE-Mains'], ['RT-11', '11-RT-11-JEE-Adv'], ['RT-11(A)', '11-RT-11-JEE-Mains'], ['Eklavya-JEE-2026-JMMT-04', 'Eklavya-JEE-2027-JAN-JMMT-05']]) {
    const r = is(title, to); assert.deepEqual(r.bad, [], to); assert.match(r.look[0], /V-Tools says: the linked test paper is ".*another exam/, to); assert.equal(r.look.filter(x => /another exam/.test(x)).length, 1); }
  for (const [title, to] of [['Eklavya-JEE-2026-JMMT-04', 'Eklavya-JEE-2027-JAN-JMMT-04'], ['Eklavya-JEE-Rev-10', 'Eklavya-JEE-2027-Revision Test-10-MAIN'], ['EAPCET-Part Test-10', 'EAPCET-Part Test-10'], ['UT-02', '11-IPE-UT02'], ['BLT', '11 JEE – Base Line Test'], ['Anything', 'Some new name 7']]) assert.doesNotMatch(is(title, to).look.join(), /another exam/, to);
  const n = rev({ lines: lines.map(x => /^Test (?![0-9a-f]{24} ).* is added$/.test(x) ? 'Test 13-CT-09-NEET is added' : x).concat(lines.some(x => /^Test (?![0-9a-f]{24} ).* is added$/.test(x)) ? [] : ['Test 13-CT-09-NEET is added']) }); assert.deepEqual(n.bad, []); assert.match(n.look[0], /"13-CT-09-NEET".*another exam/); });

// Start times for morning and afternoon (owner, 23-Dec-2026)
const at = (day, time, o = {}) => ({ ...plan(), date: '2027-01-' + day, cls: 'Class', title: 'RT-' + day, start: ist(day + '/01/2027 ' + time + ':00'), result: time >= '17' ? ist(day + '/01/2027 ' + time + ':00') + 7 * 36e5 : ist(day + '/01/2027 20:00:00') + 3 * 864e5, raw: Array(20).fill('').map((c, i) => i === 7 ? day + '/01/2027 ' + time + ':00' : c), ...o });
const jobOf = (p, act = 'Would add a new listing') => ({ p, d: { act, why: '', seen: [] } });
const jobs4 = [jobOf(at('04', '09:00')), jobOf(at('05', '09:00', { classId: A })), jobOf(at('04', '14:00', { classId: N })), jobOf(at('04', '09:00', { classId: N, title: 'Old' }), 'Already scheduled'), jobOf(at('05', '14:00', { title: 'No link' }), 'Fix the planner first')];
const form4 = () => timeForm(jobs4, jobs4.slice(0, 3), 'Exams', 180), early = ist('02/01/2027 10:00:00');
const pick4 = (o, f = form4()) => ({ ...f, slots: f.slots.map(s => ({ ...s, time: o[s.name] ?? s.time })) });
t('start times: morning and afternoon are counted, scheduled exams are named but not asked about', () => {
  const f = form4(); assert.deepEqual(f.slots.map(slotText), ['Morning: 3 exams (2 to schedule, 1 already scheduled)', 'Afternoon: 2 exams (1 to schedule, 1 cannot be scheduled yet)']);
  assert.deepEqual(askable(f).map(timeText), ['9:00 AM', '2:00 PM']); assert.equal(f.tests.some(x => x.title === 'Old'), false);
  assert.deepEqual(picked(pick4({ Morning: '10:30' })).map(x => x.time), ['10:30', '10:30', '14:00']);
  const g = timeForm([jobs4[0], jobOf(at('05', '10:00'))], [jobs4[0], jobOf(at('05', '10:00'))], '', 30); assert.equal(g.slots[0].time, ''); assert.deepEqual(picked(g).map(x => x.time), ['09:00', '10:00']);
  const late = jobOf(at('04', '19:00')); assert.deepEqual(timeForm([late], [late], '', 30).slots.map(s => s.name), ['Evening']); });
t('start times: a time that has passed and two tests of one class at the same time are refused', () => {
  assert.equal(timeError(form4(), early), ''); assert.match(timeError(form4(), ist('04/01/2027 09:00:00')), /RT-04 on 04\/01: 9:00 AM has already passed/); assert.match(timeError(pick4({ Morning: '25:00' }), early), /choose a time/);
  assert.match(timeError(pick4({ Afternoon: '09:00' }), early), /Old and RT-04 on 04\/01 are for the same class/); });
t('start times: typed messages are understood, or not taken at all', () => {
  const r = (text, f = form4()) => { const x = readTimes(text, f); return x && [...askable(x).map(s => s.time), x.grace].join(' '); };
  for (const [text, want] of [['9:30 AM, 2 PM', '09:30 14:00 180'], ['morning 9.30 afternoon 2', '09:30 14:00 180'], ['10', '10:00 14:00 180'], ['3:15', '09:00 15:15 180'], ['14:45', '09:00 14:45 180'], ['Morning: 8:00 a.m. grace 30', '08:00 14:00 30'], ['30', '09:00 14:00 30'], ['grace time 180 minutes', '09:00 14:00 180'],
    ['afternoon 11 am', '09:00 11:00 180'], ['hello', null], ['9:75', null], ['10 am 11 am', null], ['9 am morning, 2 pm afternoon', null], ['28/12 9:00', null], ['grace 45', null], ['evening 7', null]]) assert.equal(r(text), want, text);
  const one = timeForm([jobs4[0]], [jobs4[0]], '', 180); assert.equal(r('1 pm', one), '13:00 180'); assert.equal(form4().slots[0].time, '09:00'); });

// Which exams are scheduled, and a time for one exam only (owner, 30-Dec-2026)
t('exams: an ignored one is not picked, is not checked for its time and is remembered for the next time', () => {
  const f = form4(); f.tests[0].skip = true; assert.deepEqual(picked(f).map(x => x.classId), [A, N]); assert.equal(chosenText(f), 'Chosen: 2 of 3 exams');
  const left = keepLeft(f, { old: '2026-12-01', other: '2027-01-08' }); assert.deepEqual(left, { other: '2027-01-08', [leftKey(jobs4[0].p)]: '2027-01-04' });
  const again = timeForm(jobs4, jobs4.slice(0, 3), 'Exams', 180, left); assert.deepEqual(again.tests.map(x => x.skip), [true, false, false]); again.tests[0].skip = false; assert.deepEqual(keepLeft(again, left), { other: '2027-01-08' });
  f.tests.forEach(x => { x.skip = true; }); assert.equal(timeError(f, ist('10/01/2027 10:00:00')), ''); assert.equal(picked(f).length, 0); });
t('exams: a time for one exam only wins, the others follow morning and afternoon', () => {
  const f = pick4({ Morning: '10:00' }); f.tests[1].own = '11:15'; assert.deepEqual(picked(f).map(x => x.time), ['10:00', '11:15', '14:00']); assert.match(examLine(f, f.tests[1]), /^RT-05, Class, 05\/01, 11:15 AM, result 08\/01 8:00 PM$/);
  f.tests[2].own = '09:00'; assert.match(timeError(f, early), /Old and RT-04 on 04\/01 are for the same class/); f.tests[2].skip = true; assert.equal(timeError(f, early), ''); });
t('results: every exam has its own date and time; unchanged it follows the usual rule, also when the start changes', () => {
  const f = form4(), [a, b, c] = f.tests, all = () => f.tests.map(t => resultOf(f, t)).join(' '); assert.equal(all(), '2027-01-07T20:00 2027-01-08T20:00 2027-01-07T20:00');
  c.own = '18:00'; assert.equal(resultOf(f, c), '2027-01-05T01:00'); c.own = ''; // evening: 7 hours after the start
  setResult(f, a, '2027-01-04T18:00'); setResult(f, b, '2027-01-07T22:00'); assert.equal(all(), '2027-01-04T18:00 2027-01-07T22:00 2027-01-07T20:00'); assert.equal(timeError(f, early), '');
  assert.deepEqual(picked(f).map(t => forSheet(t.res)), ['04/01/2027 18:00', '07/01/2027 22:00', '']); assert.equal(resultText(resultOf(f, a)), '04/01 6:00 PM');
  setResult(f, b, '2027-01-08T20:00'); assert.equal(b.res, ''); setResult(f, a, ''); assert.equal(resultOf(f, a), '2027-01-07T20:00');
  setResult(f, a, '2027-01-04T11:59'); assert.match(timeError(f, early), /RT-04 on 04\/01: the result must not come before the exam is over. Choose 04\/01 12:00 PM or later/); a.skip = true; assert.equal(timeError(f, early), ''); a.skip = false;
  for (const bad of ['2028-01-07T20:00', '0002-01-07T20:00', '20270-01-07T20:00']) { setResult(f, a, bad); assert.notEqual(resultError(f, a), '', bad); }
  const ut = at('04', '09:00', { title: 'UT-05' }), sun = at('03', '09:00', { title: 'JMMT-03' }), g = timeForm([jobOf(ut), jobOf(sun)], [jobOf(ut), jobOf(sun)], '', 180); g.tests.forEach(t => { t.own = '10:00'; }); assert.deepEqual(g.tests.map(t => resultOf(g, t)), ['2027-01-09T20:00', '2027-01-03T22:00']);
  setResult(g, g.tests[0], '2027-01-04T11:00'); assert.equal(resultError(g, g.tests[0]), ''); });
t('results: the choice of the last time is shown again and can be taken back', () => {
  const p = at('04', '09:00', { notes: 'syllabus blank; Result chosen by the owner: 04/01/2027 18:00', result: ist('04/01/2027 18:00:00') }), f = timeForm([jobOf(p)], [jobOf(p)], '', 180), x = f.tests[0];
  assert.equal(x.res, '2027-01-04T18:00'); assert.equal(x.res, x.had); setResult(f, x, ''); assert.equal(resultOf(f, x), '2027-01-07T20:00'); assert.notEqual(x.res, x.had); });
t('results: typed messages are understood, or not taken at all', () => {
  const f = form4(), r = (text, day) => readResult(text, f, f.tests[0], day);
  for (const [text, want, day] of [['same day 6 PM', '2027-01-04T18:00'], ['2 days 10 PM', '2027-01-06T22:00'], ['after 3 days, 8:30 p.m.', '2027-01-07T20:30'], ['next day 9 am', '2027-01-05T09:00'], ['05/01 8 PM', '2027-01-05T20:00'], ['6-1-2027 20:15', '2027-01-06T20:15'], ['1 day', '2027-01-05T20:00'], ['9 pm', '2027-01-07T21:00'], ['9 pm', '2027-01-05T21:00', '2027-01-05'],
    ['6', null], ['hello', null], ['31/02 6 PM', null], ['6 PM 7 PM', null], ['2 days 3 days', null], ['25:00', null], ['13 PM', null]]) assert.equal(r(text, day), want, text); });
t('exams: an ignored exam is never uploaded, is not in the CSV, and the report names it', () => {
  const p = planOf(full(), full({ title: 'RT-12', test: T2, id: A })), left = new Set([leftKey(p[1])]), jobs = p.map(x => ({ p: x, d: leaveOut(x, decide(x, [], p, NOW), left) }));
  assert.deepEqual(jobs.map(j => j.d.act), ['Would add a new listing', LEFT]); assert.equal(toUpload(jobs[1].p, jobs[1].d, NOW, [0, 10]), false); assert.equal(inCsv(jobs[1].d), false);
  const r = { jobs, up: [testKey(p[0])], confirmed: true }; assert.equal(tally(r), '0 already scheduled, 1 scheduled now, 0 not scheduled, 1 left out by you'); const text = runReport('Run', r, NOW); assert.match(text, /LEFT OUT BY YOU \(1\)\n- RT-12/); assert.doesNotMatch(text, /NOT SCHEDULED/);
  const has = [live()], d = decide(p[0], has, p, NOW); assert.equal(leaveOut(p[0], d, new Set([leftKey(p[0])])).act, 'Already scheduled'); });
t('several centres: every test is shown with its centre; with one centre nothing changes', () => {
  const at = (centre, o) => full(o) + ',"' + centre + '"', two = planOf(at('Adilabad', { cls: 'Sankalp-JEE-WD-Adilabad-(26-27)-A' }), at('Warangal', { cls: 'Sankalp-JEE-WD-Warangal-(26-27)-A', id: A, test: T2 }));
  assert.deepEqual(two.map(p => p.place), ['Adilabad', 'Warangal']); const f = timeForm(two.map(p => jobOf(p)), two.map(p => jobOf(p)), '', 180); assert.deepEqual(f.tests.map(x => x.name), ['RT-11, Sankalp-JEE-A (Adilabad), 04/01 09:00', 'RT-11, Sankalp-JEE-A (Warangal), 04/01 09:00']);
  assert.deepEqual(planOf(at('Adilabad'), at('Adilabad', { id: A })).map(p => p.place), ['', '']); assert.equal(planOf(full())[0].place, ''); });
t('an exam that another centre scheduled with other values is marked as a correction', () => { const p = plan({ date: '2027-01-04', cls: 'Class', raw: Array(20).fill('') }), d = decide(p, [live({ testStartTime: ist('04/01/2027 10:00:00') })]);
  assert.match(examLine(timeForm([{ p, d }], [{ p, d }], '', 180), timeForm([{ p, d }], [{ p, d }], '', 180).tests[0]), /already in V-Tools with other values, will be corrected/); });

// Listing IDs into the sheet, on an imitated spreadsheet
function fakeBook(tabs) {
  const make = (name, v) => { const sh = { name, v, notes: {}, max: 1000, wide: 15, reads: 0, getMaxColumns: () => sh.wide, insertColumnAfter: at => { assert.equal(at, sh.wide); sh.wide++; }, getDataRange: () => sh.getRange(1, 1, Math.max(1, v.length), Math.max(1, ...v.map(r => r.length))), getMaxRows: () => sh.max, insertRowsAfter: (at, n) => { assert.equal(at, sh.max); sh.max += n; }, deleteRow: n => { v.splice(n - 1, 1); }, getName: () => sh.name, setName: x => (sh.name = x, sh), getLastRow: () => { let n = v.length; while (n && !v[n - 1].some(c => c !== '' && c !== undefined)) n--; return n; }, getIndex: () => book.list.indexOf(sh) + 1,
    copyTo: b => { const c = make('Copy of ' + sh.name, v.map(r => r.slice())); c.wide = sh.wide; b.list.push(c); return c; },
    getRange: (r, c, h = 1, w = 1) => { assert.ok(r - 1 + h <= sh.max, 'below the end of the tab'); if (/^VLC|^Copy/.test(sh.name)) assert.ok(c - 1 + w <= sh.wide, 'right of the end of the tab'); const each = g => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) g(i, j, v[r - 1 + i] ??= []); return range; };
      const range = { getDisplayValue: () => range.getDisplayValues()[0][0], clear: () => range.clearContent(), getDisplayValues: () => { sh.reads++; const out = []; each((i, j, row) => (out[i] ??= []).push(String(row[c - 1 + j] ?? ''))); return out; },
        setValues: x => { assert.equal(x.length, h); assert.equal(x[0].length, w); return each((i, j, row) => { row[c - 1 + j] = x[i][j]; }); }, setValue: x => range.setValues([[x]]),
        clearContent: () => each((i, j, row) => { row[c - 1 + j] = ''; }), clearNote: () => range, setNote: x => { sh.notes[r] = x; return range; }, setNumberFormat: () => range, copyTo: () => range };
      for (const look of ['setFontWeight', 'setBackground', 'setFontColor', 'setFontStyle', 'setFontSize', 'setWrap']) range[look] = () => range; return range; }, setFrozenRows: () => {}, setColumnWidth: () => {} }; return sh; };
  const book = { list: [], active: null, getNumSheets: () => book.list.length, insertSheet: (name, i) => { const c = make(name, []); book.list.splice(i, 0, c); return c; }, deleteSheet: x => { book.list.splice(book.list.indexOf(x), 1); }, getSheets: () => book.list, getSheetByName: n => book.list.find(x => x.name === n) || null, setActiveSheet: x => { book.active = x; }, moveActiveSheet: i => { book.list.splice(book.list.indexOf(book.active), 1); book.list.splice(i - 1, 0, book.active); } };
  for (const [n2, v] of Object.entries(tabs)) book.list.push(make(n2, v));
  return book; }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
ctx.Utilities.formatDate = (d, z, p) => { const [y, m, day] = new Date(+d + 198e5).toISOString().slice(0, 10).split('-'); return p.replace('yyyy', y).replace('MMM', MON[m - 1]).replace('MM', m).replace('dd', day).replace('HH:mm', '18:20'); };
ctx.SpreadsheetApp = { flush: () => {} };
const plannedRow = (title, cls, test, day) => { const [y, m, d] = day.split('-'); return ['Ready', day, 'Name of ' + cls.slice(-1), '', cls, title, 'REGULAR', `${d}/${m}/${y} 09:00:00`, '180', 'res', 'subj', 'OPEN', 'syl', test, '', '', '', 'N', '', '']; };
const sent = (r, id) => ({ classId: r[4], testId: r[13], start: r[7], id });
const P1 = plannedRow('Rev-10', A, T1, '2026-12-28'), P2 = plannedRow('RT-11', D, T2, '2026-12-28');
const upload = (r, id = '') => [id, ...r.slice(4, 18)];
const bookOf = (uploads, log) => fakeBook({ 'Test DUMP 2026': [['x']], ...uploads, 'Test Log': [['h'], ...log], 'Upload Plan': [['a'], ['a'], ['a'], [], ['h'], P1.slice(), P2.slice()] });
const write = (b, ...x) => JSON.parse(JSON.stringify(ctx.testingRecord_(b, x)));
const logged = (b, i) => b.getSheetByName('Test Log').v[i].slice(0, 8);
t('Listing ID goes into column A of the existing upload tab and into the waiting Test Log row', () => {
  const b = bookOf({ VLC_Classroom_1: [['h'], ['h'], upload(P2), upload(P1)] }, [['2026-12-26', '28-Dec-2026', A, 'Name', 'Rev-10', '', '', 'No', 'waiting']]);
  assert.deepEqual(write(b, sent(P1, ID)), [{ title: 'Rev-10', ok: true, tab: 'VLC_Classroom_1', why: '' }]);
  assert.deepEqual(b.list[1].v.slice(2).map(r => r[0]), ['', ID]); assert.equal(b.list.length, 4);
  assert.deepEqual(logged(b, 1), ['2026-12-26', '28-Dec-2026', A, 'Name', 'Rev-10', T1, ID, 'Yes']); assert.equal(b.getSheetByName('Test Log').v.length, 2); });
t('no upload tab yet: one is made with the layout of the newest one, beside it, and the Test Log gets new rows', () => {
  const b = bookOf({ VLC_Classroom_old: [['h1'], ['h2'], upload(plannedRow('Old', A, 'd'.repeat(24), '2026-12-24'), 'x')] }, []), r = write(b, sent(P1, ID), sent(P2, 'f'.repeat(24)));
  assert.ok(r.every(x => x.ok)); const n2 = b.list[1]; assert.match(n2.name, /^VLC_Classroom_28-12-2026_to_28-12-2026_\d\d-\d\d-\d{4}$/); assert.equal(b.list[2].name, 'VLC_Classroom_old'); assert.equal(b.list[2].v[2][0], 'x');
  assert.deepEqual(n2.v.slice(0, 2), [['h1'], ['h2']]); assert.deepEqual(n2.v[2], [ID, ...P1.slice(4, 8), 180, ...P1.slice(9, 18)]); assert.equal(n2.v[3][0], 'f'.repeat(24)); assert.equal(n2.notes[3], P1[2]);
  assert.deepEqual(logged(b, 2).slice(1), ['28-Dec-2026', D, P2[2], 'RT-11', T2, 'f'.repeat(24), 'Yes']); });
// The CSV tab before the upload (owner, 23-Dec-2026)
t('JMMT in the CSV tab: tag AITS, OFF in a new 16th column; a missing OFF is put back; the next tab without JMMT does not have the column', () => {
  assert.deepEqual(build([row(A, 'JEE', 'Eklavya-JEE-2026-JMMT-04', '2027-01-04', '9:00 AM - 12:00 PM', L + T1), row(D, 'JEE', 'RT-11', '2027-01-04', '9:00 AM - 12:00 PM', L + T2)]).map(r => r.csv[13]).join('|'), 'AITS|');
  const J = plannedRow('Eklavya-JEE-2026-JMMT-04', A, T1, '2026-12-28'); J[16] = 'AITS'; const b = fakeBook({ 'Test DUMP 2026': [['x']], VLC_Classroom_old: [['h1'], ['h2'], upload(plannedRow('Old', A, 'd'.repeat(24), '2026-12-24'), 'x')], 'Test Log': [['h']], 'Upload Plan': [['a'], ['a'], ['a'], [], ['h'], J, P2.slice()] });
  const put = (...x) => JSON.parse(JSON.stringify(ctx.testingCsv_(b, x))), tab = b.list[1]; assert.ok(put(sent(J, ''), sent(P2, '')).every(x => x.ok)); const made = b.list.find(x => /28-12-2026_to/.test(x.name));
  assert.deepEqual([made.v[0][15], made.v[1][15], made.v[2][13], made.v[2][15], made.v[3][13], made.v[3][15] ?? ''], ['Exam Integrity Rules?', 'OFF/STANDARD/AI_ASSISTED', 'AITS', 'OFF', '', '']);
  made.v[2][15] = ''; assert.ok(put(sent(J, '')).every(x => x.ok)); assert.equal(made.v[2][15], 'OFF');
  const P9 = plannedRow('RT-12', D, 'e'.repeat(24), '2026-12-30'); b.getSheetByName('Upload Plan').v.push(P9); assert.ok(put(sent(P9, '')).every(x => x.ok)); const next = b.list.find(x => /30-12-2026_to/.test(x.name)); assert.equal(next.v.map(r => r[15] || '').join(''), ''); assert.equal(made.v[2][15], 'OFF'); });
const csvTab = (b, ...x) => JSON.parse(JSON.stringify(ctx.testingCsv_(b, x))), inSheet = (r, id = '') => [id, ...r.slice(4, 8), 180, ...r.slice(9, 18)].map(String);
const TAB = 'VLC_Classroom_28-12-2026_to_28-12-2026_22-12-2026', rowsIn = (b, name) => b.getSheetByName(name).v.slice(2).filter(r => r.join("")).map(r => r.map(String));
t('CSV tab: made with blank Listing IDs, a second check changes nothing, the Listing ID comes later into the same row', () => {
  const b = bookOf({}, []), r = csvTab(b, sent(P1, ''), sent(P2, ID)); assert.ok(r.every(x => x.ok)); const name = r[0].tab; assert.match(name, /^VLC_Classroom_28-12-2026_to_28-12-2026_/);
  assert.deepEqual(rowsIn(b, name), [inSheet(P1), inSheet(P2, ID)]); assert.deepEqual([logged(b, 1).slice(1), logged(b, 2).slice(5)], [['28-Dec-2026', A, P1[2], 'Rev-10', T1, '', 'No'], [T2, '', 'No']]);
  const before = JSON.stringify(b.list.map(x => x.v)), n0 = b.list.length; assert.ok(csvTab(b, sent(P1, ''), sent(P2, ID)).every(x => x.ok)); assert.equal(JSON.stringify(b.list.map(x => x.v)), before);
  assert.equal(write(b, sent(P1, 'f'.repeat(24)))[0].tab, name); assert.equal(rowsIn(b, name)[0][0], 'f'.repeat(24)); assert.equal(b.list.length, n0); });
t('CSV tab: the chosen grace time is written as a number, changed later, and any other number is ignored', () => {
  const b = bookOf({}, []), as = g => rowsIn(b, csvTab(b, { ...sent(P1, ''), grace: g })[0].tab)[0], want = n => inSheet(P1).map((c, i) => i === 5 ? String(n) : c);
  assert.deepEqual(as(30), want(30)); const tab = b.list.find(x => /^VLC_/.test(x.name)); assert.strictEqual(tab.v[2][5], 30);
  assert.deepEqual(as(180), want(180)); assert.deepEqual(as(30), want(30)); assert.deepEqual(as(45), want(180)); assert.deepEqual(as(undefined), want(180)); assert.equal(rowsIn(b, tab.name).length, 1); });
t('hundreds of tests: every tab is read a few times only, a full tab is made longer, and all tests are in one CSV tab', () => {
  const hex = i => i.toString(16).padStart(24, '0'), rows = Array.from({ length: 1100 }, (_, i) => plannedRow('RT-' + i, hex(i + 1), hex(i + 5000), i < 600 ? '2026-12-28' : '2026-12-30')), b = bookOf({}, []);
  b.getSheetByName('Upload Plan').max = 3000; b.getSheetByName('Upload Plan').v.splice(5, 2, ...rows); const send = (from, to) => JSON.parse(JSON.stringify(ctx.testingCsv_(b, rows.slice(from, to).map(r => sent(r, '')), ['2026-12-28', '2026-12-30'])));
  const got = send(0, 600).concat(send(600, 1100)); assert.ok(got.every(x => x.ok)); assert.deepEqual([...new Set(got.map(x => x.tab))], ['VLC_Classroom_28-12-2026_to_30-12-2026_22-12-2026']);
  const log = b.getSheetByName('Test Log'); assert.equal(log.v.length, 1101); assert.ok(log.max > 1100); assert.equal(rowsIn(b, got[0].tab).length, 1100); assert.ok(b.list.every(x => x.reads < 12), b.list.map(x => x.reads).join());
  const done = JSON.parse(JSON.stringify(ctx.testingRecord_(b, rows.slice(0, 300).map((r, i) => sent(r, hex(i + 9000)))))); assert.ok(done.every(x => x.ok)); assert.equal(log.v.filter(r => r[7] === 'Yes').length, 300); assert.equal(log.v.length, 1101); assert.ok(b.list.every(x => x.reads < 18)); });
t('CSV tab: a cancelled listing is taken out of column A, a wrong value is corrected from the plan', () => {
  const wrong = upload(P1, ID); wrong[6] = 'other result'; const b = bookOf({ [TAB]: [['h'], ['h'], wrong] }, []);
  assert.ok(csvTab(b, sent(P1, ''))[0].ok); assert.deepEqual(rowsIn(b, TAB), [inSheet(P1)]); });
t('CSV tab and Test Log: a cancelled one goes back to No, a scheduled one is not touched, and the new Listing ID uses the same row', () => {
  const row = ['2026-12-26', '28-Dec-2026', A, 'Name', 'Rev-10', T1, ID, 'Yes', 'done'], fresh = o => { const b = bookOf({}, [row.slice()]); csvTab(b, { ...sent(P1, ''), ...o }); return b; };
  const b = fresh({}); assert.deepEqual(logged(b, 1).slice(5), [T1, '', 'No']); assert.match(b.getSheetByName('Test Log').v[1][8], new RegExp('The old one .' + ID + '. was cancelled, this will be scheduled as new'));
  write(b, sent(P1, 'f'.repeat(24))); assert.deepEqual(logged(b, 1).slice(5), [T1, 'f'.repeat(24), 'Yes']); assert.equal(b.getSheetByName('Test Log').v.length, 2);
  assert.deepEqual(fresh({ id: ID, done: true }).getSheetByName('Test Log').v[1], row); assert.deepEqual(fresh({ id: ID }).getSheetByName('Test Log').v[1], row);
  const w = bookOf({}, [['2026-12-26', '28-Dec-2026', A, 'Name', 'Rev-10', '', '', 'No', 'waiting for the link']]); csvTab(w, sent(P1, '')); assert.deepEqual(w.getSheetByName('Test Log').v.slice(1), [['2026-12-26', '28-Dec-2026', A, 'Name', 'Rev-10', T1, '', 'No', 'waiting for the link']]);
  const c = bookOf({}, []); csvTab(c, { ...sent(P1, ID), done: true }); assert.equal(c.getSheetByName('Test Log').v.length, 1); });
t('chosen time: kept in the Test Log, wins in the plan with the right result time, ends when the sheet changes', () => {
  const b = bookOf({}, [['2026-12-26', '28-Dec-2026', D, 'Name', 'RT-11', T2, ID, 'Yes', 'done']]), set = (r, time) => ctx.testingTimes_(b, [{ ...sent(r, ''), time }]), notes = () => b.getSheetByName('Test Log').v.slice(1).map(r => r[8]);
  assert.equal(set(P1, '10:30').length, 0); assert.equal(set(P2, '18:00').length, 0); assert.deepEqual(notes(), ['done; Time chosen by the owner: 18:00 (sheet 09:00)', 'Time chosen by the owner: 10:30 (sheet 09:00)']);
  assert.deepEqual(logged(b, 2).slice(4), ['Rev-10', T1, '', 'No']); assert.equal(logged(b, 1)[7], 'Yes');
  ctx.b = b; const made = time => { ctx.v = [HEADS, row(A, 'JEE', 'Rev-10', '2026-12-28', time, L + T1), row(D, 'JEE', 'RT-11', '2026-12-28', '9:00 AM', L + T2)]; ctx.ss = { getSheetByName: () => gridOf(ctx.v) };
    return vm.runInContext("buildRows_(ss, '2026-12-01', '2027-01-31', chosen_(b))", ctx).map(r => [r.csv[4], r.csv[6], r.notes.join()].join('|')); };
  assert.deepEqual(made('9:00 AM'), ['28/12/2026 10:30:00|31/12/2026 20:00:00|Time chosen by the owner: 10:30 (sheet 09:00)', '28/12/2026 18:00:00|29/12/2026 01:00:00|Time chosen by the owner: 18:00 (sheet 09:00)']);
  assert.match(made('11:00 AM')[0], /^28\/12\/2026 11:00:00\|31\/12\/2026 20:00:00\|$/);
  // the plan now has the chosen time: change it again, then go back to the sheet's time
  const now = b.getSheetByName('Upload Plan').v[5]; now[7] = '28/12/2026 10:30:00'; now[18] = 'Time chosen by the owner: 10:30 (sheet 09:00)';
  assert.equal(set(now, '11:15').length, 0); assert.equal(notes()[1], 'Time chosen by the owner: 11:15 (sheet 09:00)');
  write(b, sent(now, ID)); assert.match(notes()[1], /Scheduled; found in V-Tools .*; Time chosen by the owner: 11:15 \(sheet 09:00\)$/); assert.equal(logged(b, 2)[7], 'Yes');
  csvTab(b, sent(now, '')); assert.match(notes()[1], /was cancelled.*; Time chosen by the owner: 11:15/);
  assert.equal(set(now, '09:00').length, 0); assert.doesNotMatch(notes()[1], /chosen/);
  const before = JSON.stringify(notes()); assert.equal(set(P1, '10:00')[0], T1); assert.equal(set(now, '=1')[0], 'Rev-10'); assert.equal(JSON.stringify(notes()), before); });
t('chosen result: kept in the Test Log beside the time, in the plan and the CSV; an empty one brings the usual result back', () => {
  const b = bookOf({}, [['2026-12-26', '28-Dec-2026', D, 'Name', 'RT-11', T2, ID, 'Yes', 'done; ok']]), set = (r, time, result) => ctx.testingTimes_(b, [{ ...sent(r, ''), time, result }]).length, notes = () => b.getSheetByName('Test Log').v.slice(1).map(r => r[8]);
  ctx.b = b; const made = (day = '2026-12-28') => { ctx.v = [HEADS, row(A, 'JEE', 'Rev-10', day, '9:00 AM', L + T1), row(D, 'JEE', 'RT-11', '2026-12-28', '9:00 AM', L + T2)]; ctx.ss = { getSheetByName: () => gridOf(ctx.v) }; return vm.runInContext("buildRows_(ss, '2026-12-01', '2027-01-31', chosen_(b))", ctx).map(r => [r.csv[4], r.csv[6], r.notes.join()].join('|')); };
  // the same day at 6 PM for one class, two days later at 10 PM and another start for the other
  assert.equal(set(P1, '09:00', '28/12/2026 18:00'), 0); assert.equal(set(P2, '10:00', '30/12/2026 22:00'), 0);
  assert.deepEqual(notes(), ['done; ok; Time chosen by the owner: 10:00 (sheet 09:00); Result chosen by the owner: 30/12/2026 22:00', 'Result chosen by the owner: 28/12/2026 18:00']);
  assert.deepEqual(made(), ['28/12/2026 09:00:00|28/12/2026 18:00:00|Result chosen by the owner: 28/12/2026 18:00', '28/12/2026 10:00:00|30/12/2026 22:00:00|Time chosen by the owner: 10:00 (sheet 09:00),Result chosen by the owner: 30/12/2026 22:00']);
  assert.match(made('2026-12-29')[0], /^29\/12\/2026 09:00:00\|01\/01\/2027 20:00:00\|$/); // the exam moved: the choice is over
  const now = b.getSheetByName('Upload Plan').v[5]; now[18] = 'Result chosen by the owner: 28/12/2026 18:00';
  write(b, sent(now, ID)); assert.match(notes()[1], /Scheduled; found in V-Tools .*; Result chosen by the owner: 28\/12\/2026 18:00$/); // it stays after the upload
  assert.equal(set(now, '09:30'), 0); assert.match(notes()[1], /\(sheet 09:00\); Result chosen by the owner: 28\/12\/2026 18:00$/); // an extension that does not know results leaves it
  const before = JSON.stringify(notes()); for (const bad of ['28/12/2026 11:59', '27/12/2026 20:00', '28/12/2027 18:00', '31/02/2027 18:00', '28/12/2026', '=1']) assert.equal(set(now, '09:00', bad), 1, bad); assert.equal(JSON.stringify(notes()), before);
  assert.equal(set(now, '09:00', ''), 0); assert.doesNotMatch(notes()[1], /chosen/); assert.match(made()[0], /\|31\/12\/2026 20:00:00\|$/); });
t('chosen result: what the extension sends is what the plan has afterwards, for the usual and the chosen ones', () => {
  const b = bookOf({}, []), p = [[A, 'Rev-10', T1, P1], [D, 'RT-11', T2, P2]].map(([classId, title, testId, raw]) => ({ ...plan(), classId, title, testId, cls: 'Class', date: '2026-12-28', start: ist(raw[7]), result: ist('31/12/2026 20:00:00'), notes: '', raw }));
  const f = timeForm(p.map(x => jobOf(x)), p.map(x => jobOf(x)), '', 180); f.tests[0].own = '18:00'; setResult(f, f.tests[1], '2026-12-28T18:00');
  assert.equal(ctx.testingTimes_(b, picked(f).map(t => ({ classId: t.classId, testId: t.testId, start: t.start, time: t.time, result: forSheet(t.res) }))).length, 0);
  ctx.b = b; const v = [HEADS, row(A, 'JEE', 'Rev-10', '2026-12-28', '9:00 AM', L + T1), row(D, 'JEE', 'RT-11', '2026-12-28', '9:00 AM', L + T2)]; ctx.ss = { getSheetByName: () => gridOf(v) };
  assert.deepEqual(vm.runInContext("buildRows_(ss, '2026-12-01', '2027-01-31', chosen_(b))", ctx).map(r => ist(r.csv[6])), picked(f).map(t => Date.parse(t.resultAt + ':00+05:30'))); });
t('CSV tab: a moved exam is not in twice; an exam that is over and another planned date stay', () => {
  const was = (start, id) => { const v = upload(P1, id); v[4] = start; return v; };
  let b = bookOf({ [TAB]: [['h'], ['h'], was('28/12/2026 14:00:00', ID)] }, []); assert.equal(csvTab(b, sent(P1, ID))[0].tab, TAB); assert.deepEqual(rowsIn(b, TAB), [inSheet(P1, ID)]);
  const far = 'VLC_Classroom_24-12-2099_to_24-12-2099_20-12-2026';
  b = bookOf({ [far]: [['h'], ['h'], was('24/12/2099 09:00:00', ID), upload(P2, 'x')] }, []); const r = csvTab(b, sent(P1, ID))[0]; assert.ok(r.ok); assert.notEqual(r.tab, far); assert.deepEqual(rowsIn(b, far).map(x => x[0]), ['x']); assert.deepEqual(rowsIn(b, r.tab), [inSheet(P1, ID)]);
  const past = 'VLC_Classroom_01-12-2020_to_01-12-2020_30-11-2020'; b = bookOf({ [past]: [['h'], ['h'], was('01/12/2020 09:00:00', ID)] }, []); csvTab(b, sent(P1, '')); assert.equal(rowsIn(b, past).length, 1); });
t('CSV tab: a test that is not in the plan is refused, nothing is written', () => { const b = bookOf({}, []), before = JSON.stringify(b.list.map(x => x.v)); for (const bad of [{ ...sent(P1, ''), testId: T2 }, sent(P1, '=1+1')]) assert.equal(csvTab(b, bad)[0].ok, false); assert.equal(JSON.stringify(b.list.map(x => x.v)), before); });
t('set-up: sheets that already exist are named and used; one with another layout stops it', () => {
  const head = vm.runInContext('HEAD', ctx), logHead = vm.runInContext('LOG_HEAD', ctx), pad = n => Array.from({ length: n }, () => ['x']);
  const look = tabs => { ctx.ss = fakeBook(tabs); return JSON.parse(JSON.stringify(vm.runInContext('already_(ss)', ctx))); };
  assert.deepEqual(look({ Sheet1: [['x']] }), []);
  assert.deepEqual(look({ 'Upload Plan': [...pad(4), head.slice()], 'Test Log': [logHead.slice()], VLC_Classroom_1: [['h']] }), ['Upload Plan', 'Test Log', 'VLC_Classroom_1']);
  assert.throws(() => look({ 'Test Log': [['Date', 'My notes']] }), /already has a tab Test Log, but it looks different/); });
t('30-day clean-up: only old Test Log rows and old CSV tabs go, everything else stays', () => {
  const h = vm.runInContext('LOG_HEAD', ctx), row = (d, n) => ['2026-12-01', d, A, 'Name', n, T1, ID, 'Yes', ''], run = (tabs, day = '2026-12-31') => { const b = fakeBook(tabs); return [vm.runInContext('cleanUp_', ctx)(b, day), b]; };
  const tabs = () => ({ 'Test DUMP 2026': [['old', '01-Jan-2020']], 'Test Log': [h.slice(), row('30-Nov-2026', 'day 31'), row('01-Dec-2026', 'day 30'), row('30-11-2026', 'unreadable'), row('5-Oct-2026', 'older'), row('02-Jan-2027', 'next')],
    'VLC_Classroom_30-11-2026_to_30-11-2026_28-11-2026': [['h']], 'VLC_Classroom_28-11-2026_to_01-12-2026_27-11-2026': [['h']], 'VLC_Classroom_30-11-2026_to_30-11-2026_28-11-2026 copy': [['h']], 'My notes 2020': [['x']] });
  const [text, b] = run(tabs());
  assert.equal(text, 'Older than 30 days, deleted: 2 Test Log rows, 1 CSV tabs');
  assert.deepEqual(b.getSheetByName('Test Log').v.slice(1).map(r => r[4]), ['day 30', 'unreadable', 'next']);
  assert.deepEqual(b.list.map(x => x.name), ['Test DUMP 2026', 'Test Log', 'VLC_Classroom_28-11-2026_to_01-12-2026_27-11-2026', 'VLC_Classroom_30-11-2026_to_30-11-2026_28-11-2026 copy', 'My notes 2020']);
  assert.equal(b.getSheetByName('Test DUMP 2026').v.length, 1);
  assert.equal(run(tabs(), '2026-10-20')[0], '');
  const other = run({ 'Test Log': [['Date', 'Exam Date'], row('5-Oct-2026', 'x')] }); assert.equal(other[0], ''); assert.equal(other[1].list[0].v.length, 2); });
t('writing the same ID again changes nothing, and a remark is kept', () => {
  const row9 = ['2026-12-22', '28-Dec-2026', A, 'Name', 'Rev-10', T1, ID, 'Yes', 'my remark'], b = bookOf({ VLC_Classroom_1: [['h'], ['h'], upload(P1, ID)] }, [row9.slice()]), before = JSON.stringify(b.list.map(x => x.v));
  assert.ok(write(b, sent(P1, ID))[0].ok); assert.equal(JSON.stringify(b.list.map(x => x.v)), before); });
t('anything that is not in the plan or is no Listing ID is refused and nothing is written', () => {
  const b = bookOf({ VLC_Classroom_1: [['h'], ['h'], upload(P1)] }, []), before = JSON.stringify(b.list.map(x => x.v));
  for (const bad of [{ ...sent(P1, ID), testId: T2 }, sent(P1, 'hello'), { ...sent(P1, ID), start: '28/12/2026 10:00:00' }, sent(P1, '=1+1')]) assert.equal(write(b, bad)[0].ok, false);
  assert.equal(JSON.stringify(b.list.map(x => x.v)), before); });
t('the web app wants its one-time key', () => {
  const kept = {}; ctx.CacheService = { getUserCache: () => ({ get: k => kept[k] || null, put: (k, v) => { kept[k] = v; }, remove: k => { delete kept[k]; } }) }; ctx.Utilities.getUuid = () => 'k1';
  ctx.ContentService = { MimeType: {}, createTextOutput: x => ({ setMimeType: () => JSON.parse(x) }) }; ctx.LockService = { getUserLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
  const b = bookOf({ VLC_Classroom_1: [['h'], ['h'], upload(P1)] }, []); ctx.SpreadsheetApp.openById = () => b; ctx.testingBuildPlan = () => true;
  const post = key => ctx.doPost({ postData: { contents: JSON.stringify({ key, tests: [sent(P1, ID)] }) } });
  assert.match(post('k1').error, /not valid/); ctx.doGet(); assert.deepEqual(JSON.parse(JSON.stringify(ctx.doPost({ postData: { contents: '{"key":"k1","tests":[]}' } }))), { tests: [] }); assert.equal(ctx.doGet().key, 'k1'); assert.equal(post('k1').tests[0].ok, true); assert.match(post('k1').error, /not valid/); });

t('a later date fills the plan further, only for that call, never beyond 90 days', () => {
  const run = more => { vm.runInContext('T.DAYS = 10', ctx); let days; ctx.testingBuildPlan = () => { days = vm.runInContext('T.DAYS', ctx); return true; }; ctx.doGet(); assert.equal(ctx.doPost({ postData: { contents: JSON.stringify({ key: 'k1', do: 'build', ...more }) } }).ok, true); return days; };
  assert.deepEqual([{}, { far: 3 }, { far: 47 }, { far: 5000 }, { far: 'x' }, { far: -5 }, { far: null }].map(run), [10, 10, 47, 90, 10, 10, 10]); vm.runInContext('T.DAYS = 10', ctx); });

t('the tab V-Tools Changes: made at the first change, every answer once, an empty one is asked again, another layout is left alone', () => {
  const b = bookOf({}, []); ctx.SpreadsheetApp.openById = () => b; const post = o => { ctx.doGet(); return JSON.parse(JSON.stringify(ctx.doPost({ postData: { contents: JSON.stringify({ key: 'k1', do: 'changes', ...o }) } }))); };
  assert.deepEqual(post({}), { changes: [] }); assert.equal(b.getSheetByName('V-Tools Changes'), null);
  const row = ['Page: Upload button', 'Upload', 'Submit  file', 'Found by its place']; assert.deepEqual(post({ add: [row, row, ['', 'x']] }).changes, [['Page: Upload button', 'Upload', 'Submit file', 'Found by its place']]); post({ add: [row, ['Template column', '', '=1+1', 'Leave it empty']] });
  const sh = b.getSheetByName('V-Tools Changes'); assert.equal(sh.v.length, 3); assert.deepEqual([...sh.v[0]], ['Date', 'What changed', 'Before', 'Now', 'Answer']); assert.equal(sh.v[2][3], "'=1+1"); sh.deleteRow(2); assert.equal(post({}).changes.length, 1);
  const odd = fakeBook({ 'V-Tools Changes': [['mine', 'x'], ['a', 'b']] }); ctx.SpreadsheetApp.openById = () => odd; assert.match(post({ add: [row] }).error, /looks different/); assert.deepEqual(odd.list[0].v, [['mine', 'x'], ['a', 'b']]); });
t('the test sheet: a renamed heading is named with the headings that are there, and the answer brings the column back', () => {
  const head = HEADS.map(h => h === 'Test Name' ? 'Name of Paper' : h), v = [head, row(A, 'JEE', 'RT-1', '2026-12-28', '9:00 AM', 'soon')]; ctx.ss = { getSheetByName: () => gridOf(v) };
  const plan_ = () => vm.runInContext("SOURCE = null; buildRows_(ss, '2026-12-01', '2027-01-31')", ctx); let e; try { plan_(); } catch (x) { e = x; }
  assert.match(e.message, /no column Test Name/); assert.equal(e.need.name, 'Test Name'); assert.ok(e.need.heads.includes('Name of Paper')); assert.equal(e.need.heads.includes('Test Date'), false);
  ctx.b = fakeBook({ 'V-Tools Changes': [['Date', 'What changed', 'Before', 'Now', 'Answer'], ['d', 'Sheet column', 'Test Name', 'name of  paper', 'The same column']] }); vm.runInContext('RENAMED = renamed_(b)', ctx); assert.equal(plan_()[0].name, 'RT-1');
  v[0] = HEADS.map(h => h === 'Month' ? 'Name of Paper' : h); assert.equal(plan_()[0].name, 'RT-1', 'the usual heading wins'); vm.runInContext('RENAMED = {}; SOURCE = null', ctx); });

// Telegram, imitated: nothing is sent
const TOKEN = '1234567890:' + 'x'.repeat(35), store = {}, calls = []; let updates = [], hook = '';
globalThis.chrome = { storage: { local: { get: async k => ({ [k]: store[k] }), set: async o => { Object.assign(store, o); } } } };
globalThis.fetch = async (url, o) => {
  const [, token, method] = url.match(/^https:\/\/api\.telegram\.org\/bot([^/]+)\/(\w+)$/), body = JSON.parse(o.body);
  calls.push([method, body]);
  if (token !== TOKEN) return { status: 401, json: async () => ({ ok: false }) };
  const now = updates.filter(u => u.update_id >= (body.offset || 0));
  return { status: 200, json: async () => ({ ok: true, result: { getMe: { username: 'test_bot' }, getWebhookInfo: { url: hook }, getUpdates: now, sendMessage: { message_id: 77 } }[method] ?? true }) };
};
Object.assign(globalThis, require('../chrome-extension/decide.js'));
const { tgCheck, tgPair, tgAsk, tgChoice, tgForm, tgWait, tgEnd, tgSay } = require('../chrome-extension/telegram.js');
const press = (id, data, from = 5, message_id = 77) => ({ update_id: id, callback_query: { id: 'c' + id, data, from: { id: from }, message: { message_id } } });
const said = () => calls.filter(c => c[0] === 'answerCallbackQuery').at(-1)[1].text;
(async () => {
  const ta = async (name, f) => { await f(); n++; console.log('ok   ' + name); };
  await ta('telegram: not connected -> nothing is sent', async () => { assert.equal((await tgAsk('x')).off, true); assert.equal(calls.length, 0); });
  await ta('telegram: a wrong token and a bot that is already in use are refused, without showing the token', async () => {
    await assert.rejects(tgCheck('hello'), /does not look like/); await assert.rejects(tgCheck(TOKEN + 'y'), e => /not accept/.test(e.message) && !e.message.includes('x'.repeat(35)));
    hook = 'https://example.test'; await assert.rejects(tgCheck(TOKEN), /another automation/); hook = ''; assert.equal(await tgCheck(TOKEN), 'test_bot');
    assert.ok(!calls.some(c => /setWebhook|deleteWebhook/.test(c[0]))); });
  await ta('telegram: only the person with the code, in a private chat, becomes the owner', async () => {
    const m = (id, text, from, type = 'private') => ({ update_id: id, message: { text, chat: { type }, from: { id: from, first_name: 'N' + from } } }), at = {};
    updates = [m(1, '111111', 9), m(2, '123456', 8, 'group')]; assert.equal(await tgPair(TOKEN, '123456', at), null);
    updates.push(m(3, '123456', 5)); assert.deepEqual(await tgPair(TOKEN, '123456', at), { owner: 5, name: 'N5', offset: 4 });
    store.tg = { token: TOKEN, owner: 5, offset: 4 }; });
  await ta('telegram: strangers, old buttons and other messages do not count; the owner does, once', async () => {
    const a = await tgAsk('ready?'); assert.match(a.key, /^\w{16}$/); assert.equal(calls.at(-1)[1].chat_id, 5);
    updates = [press(4, 'ok:' + a.key, 9)]; assert.equal((await tgWait(a)).answer, null); assert.match(said(), /Not authorized/);
    updates = [press(5, 'ok:' + 'z'.repeat(16))]; assert.equal((await tgWait(a)).answer, null); assert.match(said(), /over/);
    updates = [press(6, 'ok:' + a.key, 5, 78)]; assert.equal((await tgWait(a)).answer, null);
    updates = [press(7, 'no:' + a.key), press(8, 'ok:' + a.key)]; assert.equal((await tgWait(a)).answer, 'no'); assert.match(said(), /over/); assert.equal(store.tg.offset, 9);
    const b = await tgAsk('again?'); updates = [press(9, 'ok:' + a.key), press(10, 'ok:' + b.key)];
    const both = await Promise.all([tgWait(b), tgWait(a)]); assert.deepEqual(both.map(x => x.answer), ['ok', 'no']);
    await tgEnd({ ...b, text: 'Done' }); assert.deepEqual(calls.at(-1), ['editMessageText', { chat_id: 5, message_id: 77, text: 'Done' }]);
    const c = await tgAsk('third?'); await tgEnd({ ...c, text: 'No' }); updates = [press(11, 'ok:' + c.key)];
    const d = await tgAsk('fourth?'); assert.equal((await tgWait(d)).answer, null); assert.match(said(), /over/); });
  await ta('telegram: the question for the times: list, up and down, typing, grace time, confirm', async () => {
    const f = await tgForm(form4()), sentOne = calls.at(-1)[1], K = f.key, keys = body => body.reply_markup.inline_keyboard, lastEdit = () => calls.filter(c => c[0] === 'editMessageText').at(-1)[1]; let id = 20;
    assert.match(sentOne.text, /Morning: 3 exams[^]*Afternoon: 2 exams[^]*Joining Grace Time: 180 minutes/); assert.deepEqual(keys(sentOne).map(r => r.map(b => b.text).join('|')), ['🕘 Morning: 9:00 AM', '🕘 Afternoon: 2:00 PM', '📋 Exams: 3 of 3', 'Grace 30 min|✅ Grace 180 min', '✅ Confirm|❌ Stop']);
    for (const r of keys(sentOne)) for (const b of r) assert.ok(b.callback_data.length <= 64);
    const go = async (...u) => { updates = u; const got = await tgWait({ ...f, form: f.form }); return got; }, tap = (op, from) => press(id++, `t:${K}:${op}`, from);
    await go(tap('o0.8')); assert.deepEqual(keys(lastEdit()).map(r => r[0].text), ['▲ Earlier', '8:00 AM', '✅ 9:00 AM', '10:00 AM', '11:00 AM', '▼ Later', '↩ Back']);
    let got = await go(tap('s0.0930')); assert.equal(got.form.slots[0].time, '09:30'); assert.equal(got.answer, null); assert.match(lastEdit().text, /Morning: 9:30 AM\nAfternoon: 2:00 PM/);
    got = await go(tap('s0.1000', 9), tap('s7.1000'), tap('s0.2561'), tap('g45')); assert.equal(got.form.slots[0].time, '09:30'); assert.equal(got.form.grace, 180);
    got = await go(tap('g30')); assert.equal(got.form.grace, 30);
    const msg = (text, from = 5, type = 'private', date = 2e9) => ({ update_id: id++, message: { text, date, chat: { type }, from: { id: from } } });
    got = await go(msg('8 AM', 9), msg('8 AM', 5, 'group')); assert.equal(got.form.slots[0].time, '09:30');
    got = await go(msg('10:15, 3 PM')); assert.deepEqual(got.form.slots.map(s => s.time), ['10:15', '15:00']); assert.equal(got.form.grace, 30); assert.deepEqual(calls.at(-1), ['deleteMessage', { chat_id: 5, message_id: 77 }]);
    await go(msg('what?')); assert.match(calls.at(-1)[1].text, /could not read/);
    got = await go(tap('s1.0900')); got = await go(tap('ok')); assert.equal(got.answer, null); assert.match(said(), /same class/); assert.equal(calls.at(-1)[1].show_alert, true);
    await go(tap('s1.1430')); got = await go(tap('ok'), tap('s0.0700')); assert.match(said(), /over/); assert.equal(got.answer, 'ok'); assert.deepEqual(got.form.slots.map(s => s.time), ['10:15', '14:30']);
    await tgEnd({ ...f, text: 'Done' }); assert.equal(lastEdit().text, 'Done');
    const g = await tgForm(form4()); updates = [press(id++, `t:${g.key}:no`)]; assert.equal((await tgWait(g)).answer, 'no'); });
  await ta('telegram: exams are chosen by a press, one by one, by centre or all; one exam gets its own time', async () => {
    const jobs = Array.from({ length: 20 }, (_, i) => jobOf(at('04', i % 2 ? '14:00' : '09:00', { classId: String(i).padStart(24, '0'), title: 'CT-' + i, testId: String(i + 500).padStart(24, '0'), place: i < 11 ? 'Adilabad' : 'Warangal' })));
    const f = await tgForm(timeForm([...jobs, jobOf(at('04', '09:00', { classId: A, title: 'Done-1' }), 'Already scheduled')], jobs, 'Exams', 180)), K = f.key, keys = b => b.reply_markup.inline_keyboard, edit = () => calls.filter(c => c[0] === 'editMessageText').at(-1)[1]; let id = 200;
    const go = async (...u) => { updates = u; return tgWait({ ...f, form: f.form }); }, tap = (op, from) => press(id++, 't:' + K + ':' + op, from), names = () => keys(edit()).map(r => r.map(b => b.text).join('|'));
    const first = calls.at(-1)[1]; assert.match(first.text, /ALREADY SCHEDULED IN V-TOOLS, will not be changed \(1\)\n☑️ Done-1/); assert.ok(first.text.length <= 4000); assert.ok(names.length === 0 && keys(first).some(r => r.map(b => b.text).join('|') === '📋 Exams: 20 of 20|🏫 Centres'));
    await go(tap('l0')); assert.equal(names()[0], '✅ 1. CT-0|🕘 9:00 AM|📅 07/01 8:00 PM'); assert.deepEqual(names().slice(8), ['Next ▶', '✅ All|⬜ None', '🏫 Centres|↩ Back']); assert.match(edit().text, /1\. ✅ CT-0, Class \(Adilabad\), 04\/01, 9:00 AM/);
    await go(tap('l2')); assert.equal(names().length, 7); let got = await go(tap('x1'), tap('x99'), tap('x2', 9)); assert.deepEqual(got.form.tests.map(t => t.skip).filter(Boolean).length, 1); assert.equal(got.form.tests[1].skip, true); assert.match(names()[1], /^⬜ 2\./);
    await go(tap('e8.8')); assert.match(edit().text, /this exam only/); assert.equal(names()[1], '8:00 AM|8:15 AM|8:30 AM|8:45 AM'); got = await go(tap('w8.1015')); assert.equal(got.form.tests[8].own, '10:15'); assert.match(names()[0], /9\. CT-8\|🕘 10:15 AM/);
    got = await go(tap('e8.9'), { update_id: id++, message: { text: '9:20', date: 2e9, chat: { type: 'private' }, from: { id: 5 } } }); assert.equal(got.form.tests[8].own, '09:20'); assert.equal(got.form.slots[0].time, '09:00');
    await go(tap('e8.8')); assert.ok(names().includes('Same time as the morning')); got = await go(tap('d8')); assert.equal(got.form.tests[8].own, '');
    await go(tap('c0')); assert.deepEqual(names().slice(0, 2), ['➖ Adilabad: 10 of 11 exams', '✅ Warangal: 9 of 9 exams']); got = await go(tap('y1')); assert.equal(got.form.tests.filter(t => !t.skip).length, 10);
    got = await go(tap('a1')); assert.equal(picked(got.form).length, 20); got = await go(tap('a0'), tap('x3')); assert.equal(picked(got.form).length, 1);
    for (const c of calls.filter(x => x[1].reply_markup)) { assert.ok(c[1].text.length <= 4000); for (const r of keys(c[1])) for (const b of r) assert.ok(b.callback_data.length <= 64 && b.text); }
    got = await go(tap('ok')); assert.equal(got.answer, 'ok'); assert.deepEqual(picked(got.form).map(t => t.title), ['CT-3']); await tgEnd({ ...f, text: 'Done' }); });
  await ta('telegram: the evening has its own time like the morning and the afternoon, by button, by typing, and for one exam only', async () => {
    const jobs = ['09:00', '14:00', '18:00', '18:00'].map((x, i) => jobOf(at('04', x, { classId: String(i).padStart(24, '0'), title: 'RT-' + i, testId: String(i + 700).padStart(24, '0') })));
    const f = await tgForm(timeForm(jobs, jobs, 'Exams', 180)), K = f.key, first = calls.at(-1)[1], edit = () => calls.filter(c => c[0] === 'editMessageText').at(-1)[1], tops = b => b.reply_markup.inline_keyboard.slice(0, 3).map(r => r[0].text); let id = 400;
    const go = async (...u) => { updates = u; return tgWait({ ...f, form: f.form }); }, tap = op => press(id++, 't:' + K + ':' + op), slots = g => g.form.slots.map(s => s.time).join();
    assert.deepEqual(tops(first), ['🕘 Morning: 9:00 AM', '🕘 Afternoon: 2:00 PM', '🕘 Evening: 6:00 PM']); assert.match(first.text, /Evening: 2 exams \(2 to schedule\)/);
    await go(tap('o2.17')); assert.match(edit().text, /for the evening/); let got = await go(tap('s2.1900')); assert.equal(slots(got), '09:00,14:00,19:00'); assert.equal(tops(edit())[2], '🕘 Evening: 7:00 PM');
    got = await go(tap('w3.1830'), tap('x2')); assert.deepEqual(picked(got.form).map(t => t.title + ' ' + t.time), ['RT-0 09:00', 'RT-1 14:00', 'RT-3 18:30']);
    const say = text => ({ update_id: id++, message: { text, date: 2e9, chat: { type: 'private' }, from: { id: 5 } } });
    await go(tap('m')); assert.equal(slots(await go(say('evening 7:15'))), '09:00,14:00,19:15'); assert.equal(slots(await go(say('9:30 AM, 2:30 PM, 6:30 PM'))), '09:30,14:30,18:30');
    got = await go(tap('ok')); assert.equal(got.answer, 'ok'); await tgEnd({ ...f, text: 'Done' }); });
  await ta('telegram: the result date and time of one exam, by buttons and by typing', async () => {
    const jobs = ['09:00', '18:00'].map((x, i) => jobOf(at('04', x, { classId: String(i).padStart(24, '0'), title: 'RT-' + i, testId: String(i + 800).padStart(24, '0'), result: ist(i ? '05/01/2027 01:00:00' : '07/01/2027 20:00:00') })));
    const f = await tgForm(timeForm(jobs, jobs, 'Exams', 180)), K = f.key, keys = b => b.reply_markup.inline_keyboard, edit = () => calls.filter(c => c[0] === 'editMessageText').at(-1)[1], names = () => keys(edit()).map(r => r.map(b => b.text).join('|')); let id = 600;
    const go = async (...u) => { updates = u; return tgWait({ ...f, form: f.form }); }, tap = (op, from) => press(id++, 't:' + K + ':' + op, from), say = text => ({ update_id: id++, message: { text, date: 2e9, chat: { type: 'private' }, from: { id: 5 } } }), res = g => g.form.tests.map(t => resultText(resultOf(g.form, t))).join(' | ');
    await go(tap('l0')); assert.deepEqual(names().slice(0, 2), ['✅ 1. RT-0|🕘 9:00 AM|📅 07/01 8:00 PM', '✅ 2. RT-1|🕘 6:00 PM|📅 05/01 1:00 AM']);
    await go(tap('r0')); assert.deepEqual(names(), ['Same day (04/01)|1 day later (05/01)', '2 days later (06/01)|✅ 3 days later (07/01)', '4 days later (08/01)|5 days later (09/01)', '6 days later (10/01)|7 days later (11/01)', '↩ Back']);
    await go(tap('h0.0010')); assert.deepEqual(names(), ['12:00 PM|12:15 PM|12:30 PM|12:45 PM', '1:00 PM|1:15 PM|1:30 PM|1:45 PM', '▼ Later', '↩ Back']); assert.match(edit().text, /on 04\/01\?/);
    let got = await go(tap('f0.001145')); assert.match(said(), /not come before the exam is over/); assert.equal(res(got), '07/01 8:00 PM | 05/01 1:00 AM');
    got = await go(tap('f0.001800')); assert.equal(res(got), '04/01 6:00 PM | 05/01 1:00 AM'); assert.match(names()[0], /📅 04\/01 6:00 PM$/); assert.equal(got.form.slots[0].time, '09:00');
    got = await go(tap('f0.022200', 9), tap('f9.022200'), tap('f0.092200'), tap('f0.022460'), tap('h0.0299')); assert.equal(res(got), '04/01 6:00 PM | 05/01 1:00 AM');
    got = await go(tap('r1'), say('2 days 10 PM')); assert.equal(res(got), '04/01 6:00 PM | 06/01 10:00 PM'); assert.deepEqual(calls.at(-1), ['deleteMessage', { chat_id: 5, message_id: 77 }]);
    got = await go(tap('h1.0118'), say('8:30 pm')); assert.equal(res(got), '04/01 6:00 PM | 05/01 8:30 PM');
    got = await go(tap('r1'), say('same day 7 PM')); assert.match(calls.at(-1)[1].text, /before the exam is over/); got = await go(say('6')); assert.match(calls.at(-1)[1].text, /could not read/); assert.equal(res(got), '04/01 6:00 PM | 05/01 8:30 PM');
    got = await go(tap('m'), say('result 6 PM')); assert.match(calls.at(-1)[1].text, /press Exams/); assert.deepEqual(got.form.slots.map(s => s.time), ['09:00', '18:00']);
    await go(tap('r0')); assert.ok(names().includes('Usual result')); got = await go(tap('u0')); assert.equal(res(got), '07/01 8:00 PM | 05/01 8:30 PM');
    for (const c of calls.filter(x => x[1].reply_markup)) for (const r of keys(c[1])) for (const b of r) assert.ok(b.callback_data.length <= 64 && b.text);
    got = await go(tap('ok')); assert.equal(got.answer, 'ok'); assert.deepEqual(picked(got.form).map(t => forSheet(t.res)), ['', '05/01/2027 20:30']); await tgEnd({ ...f, text: 'Done' }); });
  await ta('telegram: a question about a change: by button or written, only by the owner, once', async () => {
    let id = 900; const a = await tgChoice({ text: 'New column', choices: ['Leave it empty', 'X'.repeat(90)], typed: true }), first = calls.at(-1)[1], K = a.key; assert.deepEqual(first.reply_markup.inline_keyboard.map(r => r[0].text), ['Leave it empty', 'X'.repeat(60), '❌ Stop']); assert.match(first.text, /write the answer here/);
    for (const r of first.reply_markup.inline_keyboard) assert.ok(r[0].callback_data.length <= 64);
    const say = (text, from = 5, date = 2e9) => ({ update_id: id++, message: { text, date, chat: { type: 'private' }, from: { id: from } } }), go = async (q_, more, ...u) => { updates = u; return (await tgWait({ key: q_.key, id: q_.id, ...more })).answer; };
    assert.equal(await go(a, { typed: 1e9 }, press(id++, 'q:' + K + ':0', 9), say('no', 9), say('old', 5, 5)), null); assert.deepEqual(await go(a, { typed: 1e9 }, say(' ADB '), press(id++, 'q:' + K + ':0')), { typed: 'ADB' }); assert.match(said(), /over/); await tgEnd({ ...a, text: 'Done' });
    const b = await tgChoice({ text: 'Which?', choices: ['A', 'B'], stop: 'Not now' }); assert.equal(await go(b, {}, say('A')), null); assert.equal(await go(b, {}, press(id++, 'q:' + b.key + ':1')), '1'); await tgEnd({ ...b, text: 'Done' });
    const c = await tgChoice({ text: 'Which?', choices: [] }); assert.equal(await go(c, {}, press(id++, 'q:' + c.key + ':no')), 'no'); await tgEnd({ ...c, text: 'Done' }); });
  console.log(n + ' tests passed');
})().catch(e => { console.error(e); process.exit(1); });
