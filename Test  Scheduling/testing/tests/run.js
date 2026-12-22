// node tests/run.js - checks the planner rules and the extension's decisions with tests already scheduled in December 2026.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { decide, code, readPlan, ist } = require('../chrome-extension/decide.js');
const ctx = vm.createContext({ Utilities: { formatDate: d => new Date(+d + 198e5).toISOString().slice(0, 10) }, Date, console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Testing_Planner.gs'), 'utf8'), ctx);

const A = '68ad51fb417c7b3f191ea457', D = '68ad51fbc4ea38216bf7ebe9', N = '68ad51fbc4ea38216bf7ebeb';
const row = (cls, curr, name, date, time, link, o = {}) => {
  const r = Array(28).fill(''); r[2] = 'Class'; r[3] = cls; r[4] = curr; r[7] = name; r[12] = time; r[27] = link;
  r[10] = vm.runInContext(`new Date('${date}T00:00:00+05:30')`, ctx); r[13] = o.day || 'Mon'; r[16] = 'P'; r[17] = 'C'; r[18] = 'M'; r[19] = 'B'; r[20] = o.zoo === undefined ? 'Z' : o.zoo; return r; };
const build = rows => { const v = [Array(28).fill('')].concat(rows);
  ctx.ss = { getSheetByName: () => ({ getDataRange: () => ({ getValues: () => v, getDisplayValues: () => v }) }) };
  return vm.runInContext("buildRows_(ss, '2026-12-01', '2027-01-31')", ctx); };
const L = 'https://www.vedantu.com/test/';
let n = 0; const t = (name, f) => { f(); n++; console.log('ok   ' + name); };
const is = (r, start, grace, result) => assert.deepEqual([r.csv[4], r.csv[5], r.csv[6]], [start, grace, result]);

t('two 09:00 tests: second moves to 14:00 (24-Dec)', () => { const r = build([row(A, 'JEE', 'Eklavya-JEE-Rev-9', '2026-12-24', '9:00 AM - 12:00 PM', L + '6b268bdf42336d03458a97d7?x=1#y'), row(A, 'JEE', 'EAPCET-Part Test-09', '2026-12-24', '9:00 AM - 12:00 PM', L + '6b28fc4c908e3972b6d4b661/')]);
  is(r[0], '24/12/2026 09:00:00', '180', '27/12/2026 20:00:00'); is(r[1], '24/12/2026 14:00:00', '180', '27/12/2026 20:00:00');
  assert.equal(r[0].csv[10], '6b268bdf42336d03458a97d7'); assert.equal(r[1].csv[10], '6b28fc4c908e3972b6d4b661'); assert.equal(r[0].fix.length, 0); });
t('18:00 test moves to 19:00, result next day 02:00 (21-Dec)', () => is(build([row(D, 'JEE', 'RT-10(A)', '2026-12-21', '6:00 PM - 9:00 PM', L + '6b2389ff18ffae227a0b1d9b')])[0], '21/12/2026 19:00:00', '180', '22/12/2026 02:00:00'));
t('Eklavya NEET afternoon moves to 09:00 (21-Dec)', () => { const r = build([row(N, 'NEET', 'Eklavya-NEET-2027-Revision Test-06', '2026-12-21', '2:00 PM - 5:00 PM', L + '6b2619cf908e3972b69ea0f3')])[0];
  is(r, '21/12/2026 09:00:00', '180', '24/12/2026 20:00:00'); assert.equal(r.csv[7], 'Chemistry,Physics,Biology'); assert.equal(r.csv[9], 'C; \nP; \nB,Z'); });
t('UT: 30 minutes and +5 days, over the month end', () => is(build([row(A, 'JEE', 'UT-05', '2026-12-28', '9:00 AM - 10:00 AM', L + '6b2619cf908e3972b69ea0f3')])[0], '28/12/2026 09:00:00', '30', '02/01/2027 20:00:00'));
t('missing link, unreadable time and Sunday all need fixing', () => { const r = build([row(A, 'JEE', 'RT-1', '2026-12-28', 'morning', 'soon'), row(A, 'JEE', 'RT-2', '2026-12-27', '9:00 AM', L + '6b2619cf908e3972b69ea0f3')]);
  assert.equal(r[0].fix.length, 2); assert.equal(r[0].csv[10], ''); assert.match(r[1].fix.join(), /Sunday/); });
t('no dangling comma when Zoology is none', () => assert.equal(build([row(N, 'NEET', 'RT-3', '2026-12-28', '9:00 AM', L + 'a'.repeat(24), { zoo: 'None' })])[0].csv[9], 'C; \nP; \nB'));

const plan = o => ({ status: 'Ready', classId: D, title: 'RT-11', start: ist('04/01/2027 09:00:00'), grace: 180, result: ist('07/01/2027 20:00:00'), testId: 'a'.repeat(24), listingId: '', notes: '', ...o });
const live = o => ({ id: 'x1', testTitle: 'RT-11', testId: 'a'.repeat(24), testStartTime: ist('04/01/2027 09:00:00'), joiningGraceTime: ist('04/01/2027 12:00:00'), resultDateTime: ist('07/01/2027 20:00:00'), isTestCancelled: false, entityState: 'ACTIVE', ...o });
const empty = { testId: '' };
t('same test already live', () => assert.equal(decide(plan(), [live()]).act, 'Already scheduled'));
t('live with a wrong time', () => assert.equal(decide(plan(), [live({ resultDateTime: 1e12 })]).act, 'Would correct the listing'));
t('cancelled listing does not count', () => assert.equal(decide(plan(), [live({ isTestCancelled: true })]).act, 'Would add a new listing'));
t('one empty listing is reused, (A) is not mixed up', () => { assert.equal(decide(plan(), [live(empty)]).act, 'Would use the empty listing'); assert.equal(decide(plan(), [live({ ...empty, testTitle: 'RT-11(A)' })]).act, 'Similar listing: ask you'); });
t('RT-11 takes its own empty listing when RT-11(A) has one too', () => { const both = [live({ ...empty, id: 'main' }), live({ ...empty, id: 'adv', testTitle: 'RT-11(A)', testStartTime: ist('04/01/2027 18:00:00') })];
  assert.equal(decide(plan(), both).id, 'main'); assert.equal(decide(plan({ title: 'RT-11(A)' }), both).id, 'adv'); });
t('two live copies stop', () => assert.equal(decide(plan(), [live(), live({ id: 'x2' })]).act, 'Duplicate: ask you'));
t('log says scheduled but V-Tools has nothing', () => assert.equal(decide(plan({ status: 'Scheduled' }), []).act, 'Check: missing in V-Tools'));
t('test names are matched across spellings', () => { assert.equal(code('Eklavya-JEE-2027-Revision Test-09-MAIN').base, code('Eklavya-JEE-Rev-9').base); assert.equal(code('13-CT-09-NEET').base, 'CT-9'); assert.ok(code('11JEE RT-10 Advance TS').adv && code('RT-10(A)').adv && !code('RT-10').adv); });
t('wrong tab is refused', () => assert.throws(() => readPlan('"Test Name","x"\n"a","b"')));
t('no code that can upload', () => { for (const f of ['panel.js', 'background.js', 'decide.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../chrome-extension', f), 'utf8'), /bulkUpload|\.click\(|confirmChanges/i); });
console.log(n + ' tests passed');
