// Fixed rules from the SOP, section 2: what should happen to one planned test, given the class's V-Tools listings.
const DAY = 864e5;

function parseCsv(text) {
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(Boolean));
}

// Row 5 is the heading. Google quietly returns another tab when the TESTING tab is missing, so check it.
function readPlan(csv) {
  const rows = parseCsv(csv);
  if (!rows.length || rows[0][0] !== "Status" || rows[0][13] !== "Test Id") throw new Error("The tab TESTING - Upload Plan was not found in the planner sheet.");
  return rows.slice(1).filter(r => r[0]).map(planRow);
}
const planRow = r => ({ status: r[0], date: r[1], cls: r[2], listingId: r[3], classId: r[4], title: r[5], start: ist(r[7]), grace: Number(r[8]), result: ist(r[9]), testId: r[13], notes: r[18] || '', raw: r });

// "24/12/2026 09:00:00" in India time -> milliseconds
function ist(s) {
  const m = String(s).match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d:\d\d)$/);
  return m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}+05:30`) : NaN;
}
const show = t => t ? new Date(t + 198e5).toISOString().replace(/^\d{4}-(\d\d)-(\d\d)T(\d\d:\d\d).*/, '$2/$1 $3') : 'blank';

// "11JEE RT-10 Advance TS" -> RT-10; the part after it ((A), Advance) is judged separately
function code(title) {
  const m = String(title).toUpperCase().match(/\b(RT|CT|UT|QT|HY|PF|BLT|PT|PART TEST|REVISION TEST|REV)[- ]?0*(\d+)\s*(\(A\)|ADV\w*)?/);
  return m ? { base: (/REV/.test(m[1]) ? 'REV' : m[1]) + '-' + m[2], adv: !!m[3] } : null;
}

const keyOf = t => new Date(t + 198e5).toISOString().slice(0, 10); // calendar day in India
const live_ = l => !l.isTestCancelled;

// SOP section 2, step 6 table and step 7. `seen` = every listing of this test, for showing on screen.
function decide(p, listings, plan = [], now = Date.now()) {
  const mine = code(p.title);
  const others = new Set(plan.filter(x => x.classId === p.classId && x.testId && x.testId !== p.testId).map(x => x.testId)); // belong to another planned test
  const near = listings.filter(l => l.entityState !== 'DELETED' && !others.has(l.testId) && !(Math.abs(l.testStartTime - p.start) > 8 * DAY));
  const same = near.filter(l => p.testId && l.testId === p.testId);
  const alike = near.filter(l => { const c = code(l.testTitle); return !same.includes(l) && mine && c && c.base === mine.base; });
  const own = alike.filter(l => code(l.testTitle).adv === mine.adv); // RT-11 and RT-11(A) are two tests
  const seen = same.concat(own), live = seen.filter(live_), gone = seen.filter(l => !live_(l));
  const out = (act, why, id) => ({ act, why, id, seen });
  const names = a => a.map(l => `${l.testTitle.trim()} on ${show(l.testStartTime)} (${l.id})`).join('; ');

  if (p.status === 'Needs fixing') return out('Fix the planner first', p.notes);
  if (live.length > 1) return out('Duplicate: ask you', 'More than one live listing: ' + names(live));
  if (!live.length) {
    if (p.status === 'Scheduled') return out('Check: missing in V-Tools', 'Test Log says scheduled, but there is no live listing');
    if (alike.some(live_)) return out('Similar listing: ask you', names(alike.filter(live_)));
    if (p.start <= now) return out('Already started: ask you', 'The start time has passed');
    return out('Would add a new listing', gone.length ? 'The old listing is cancelled, so Listing ID stays blank' : 'No listing found 7 days either side');
  }
  const l = live[0], diff = [];
  if (l.testId && l.testId !== p.testId && keyOf(l.testStartTime) !== keyOf(p.start)) return out('Similar listing: ask you', 'Another Test ID on another day: ' + names([l]));
  if (l.testId && l.testId !== p.testId) diff.push(`Test ID ${l.testId} should be ${p.testId}`);
  if (l.testStartTime !== p.start) diff.push(`start ${show(l.testStartTime)} should be ${show(p.start)}`);
  if (l.joiningGraceTime !== p.start + p.grace * 6e4) diff.push(`late joining until ${show(l.joiningGraceTime)} should be ${show(p.start + p.grace * 6e4)}`);
  if (l.resultDateTime !== p.result) diff.push(`result ${show(l.resultDateTime)} should be ${show(p.result)}`);
  if (l.testId && !diff.length) return p.listingId && p.listingId !== l.id ? out('Check the Test Log', 'Test Log has ' + p.listingId, l.id) : out('Already scheduled', 'Everything matches V-Tools', l.id);
  if (Math.min(l.testStartTime, p.start) <= now) return out('Already started: ask you', diff.join('; '), l.id);
  return l.testId ? out('Would correct the listing', diff.join('; '), l.id) : out('Would use the empty listing', ['Test ID will be filled in'].concat(diff).join('; '), l.id);
}

// Only exams 1 or 2 days ahead go into the CSV (owner's rule).
const inWindow = (p, now = Date.now()) => { const d = (Date.parse(p.date) - Date.parse(keyOf(now))) / DAY; return d >= 1 && d <= 2; };
const toUpload = (p, d, now) => /^Would/.test(d.act) && inWindow(p, now);

const CSV_HEAD = [
  ['Listing ID', 'Classroom Ids*', 'Test Title*', 'Test Type*', 'Test Start Date Time', 'Joining Grace Time(mins)*', 'Result Date Time', 'Subjects*', 'Syllabus Type*', 'Syllabus', 'Test Id', 'Test Cancelled?', 'Number of Days Test is Valid', 'tags', 'Jumbling Allowed?'],
  ['Leave this empty for a new listing that needs to be added', 'Valid classroomID or comma separated classroomIDs.', 'Let us follow a good naming scheme here', 'REGULAR/BENCHMARK-TYPE/MOCK/MISC', '\u0001format: dd/mm/yy HH24:MM', 'e.g. 10', '\u0001format: dd/mm/yy HH24:MM', 'comma separated list of valid subject names', 'FULL/OPEN', 'For Open Syllabus type, below entry is mandatory', 'valid TestID', 'Y/N', 'No of days Subjective test will be available to attempt', '', 'Y/N']];

// jobs = [{ p, d }]. Column A gets the live listing's ID, or stays blank. Cells are quoted only when needed: V-Tools ignores fully quoted files.
function makeCsv(jobs) {
  const cell = c => /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
  return CSV_HEAD.concat(jobs.map(({ p, d }) => [d.id || ''].concat(p.raw.slice(4, 18)))).map(r => r.map(cell).join(',')).join('\n') + '\n';
}

// Reads the finished CSV back and compares each row with the plan and with a fresh V-Tools search. Returns the problems found.
function crossCheck(csv, plan, byClass, now = Date.now()) {
  const rows = parseCsv(csv), bad = [], ids = new Set(), tests = new Set();
  if (JSON.stringify(rows.slice(0, 2)) !== JSON.stringify(CSV_HEAD)) bad.push('The heading rows are wrong');
  rows.slice(2).forEach((r, i) => {
    const say = m => bad.push(`Row ${i + 3} (${r[2]}): ${m}`);
    const p = plan.find(x => x.classId === r[1] && x.testId === r[10] && x.raw[7] === r[4]);
    if (r.length !== 15) return say('wrong number of columns');
    if (!p) return say('does not match the planner');
    if (JSON.stringify(r.slice(1)) !== JSON.stringify(p.raw.slice(4, 18))) say('a value differs from the planner');
    if (!/^[0-9a-f]{24}$/.test(r[10])) say('no valid Test ID');
    if (r[11]) say('Test Cancelled? must be blank');
    const all = byClass[p.classId] || [], d = decide(p, all, plan, now), key = r[1] + r[10] + r[4];
    if (!toUpload(p, d, now)) say('V-Tools now says: ' + d.act);
    else if (r[0] !== (d.id || '')) say('Listing ID should be ' + (d.id || 'blank'));
    if (r[0] && !all.some(l => l.id === r[0] && live_(l))) say('Listing ID is not a live listing of this class');
    if (r[0] && ids.has(r[0]) || tests.has(key)) say('is in the file twice');
    ids.add(r[0]); tests.add(key);
  });
  return bad;
}

// V-Tools' own "Review Changes" page against what we sent. rows = [{ cls, title, lines }].
// bad = stop. look = an existing listing is changed: V-Tools' wording for that is not proven yet, so a person reads it.
function checkReview(rows, jobs) {
  const bad = [], look = [];
  if (rows.length !== jobs.length) bad.push(`V-Tools shows ${rows.length} rows, we sent ${jobs.length}`);
  jobs.forEach(({ p, d }, i) => {
    const r = rows[i];
    if (!r) return;
    if (r.cls !== p.classId || r.title !== p.title) return bad.push(`Row ${i + 1} is ${r.title}, expected ${p.title}`);
    const lines = r.lines.filter(x => !/^Warning: Exam Integrity Rules\? .*stored as STANDARD$/.test(x)); // normal for every ranked test
    if (d.id) return look.push(`${p.title} (Listing ${d.id}): ${lines.join('; ') || 'no changes'}`);
    const start = new Date(p.start + 198e5).toISOString().slice(0, 19).replace('T', ' ');
    const must = [`Test ${p.testId} is added`, `Test Start Time added is: ${start}`, `Joining grace time added is: ${p.grace}`, `Subjects added are: ${p.raw[10]}`, `Syllabus type added is: ${p.raw[11]}`];
    must.filter(m => !lines.includes(m)).forEach(m => bad.push(`${p.title}: V-Tools does not show "${m}"`));
    lines.filter(x => !must.includes(x) && !/^Test .+ is added$/.test(x) && !/^syllabus is added/i.test(x)).forEach(x => bad.push(`${p.title}: unexpected "${x}"`));
  });
  return { bad, look };
}

// The testing has no entry of its own in 'Automation Control'. It only looks there that no other automation is set to upload, so a test never goes up twice.
const NOBODY = 'Cloud only (no upload)';
// 'Automation Control'!A1:B3. Google quietly returns another tab when this one is missing, so the question in A3 must be there.
function readChoice(csv) {
  const row = parseCsv(csv).find(r => /^Who uploads/i.test(r[0]));
  return row ? row[1].trim() : '';
}

// The tab TESTING - Sample: pretend tests and what V-Tools pretends to hold. The test day is always moved to tomorrow; the times stay.
function readSample(csv, now = Date.now()) {
  const rows = parseCsv(csv), tomorrow = keyOf(now + DAY);
  if (!rows.length || rows[0][0] !== 'Sample' || rows[0][2] !== 'Classroom ID') throw new Error('The tab TESTING - Sample was not found in the planner sheet.');
  return rows.slice(1).filter(r => r[0]).map(r => {
    if (isNaN(ist(r[4])) || isNaN(ist(r[5]))) throw new Error(`Sample "${r[0]}": Start and Result must look like 23/12/2026 09:00:00`);
    const by = Date.parse(tomorrow) - Date.parse(keyOf(ist(r[4])));
    const move = s => isNaN(ist(s)) ? '' : new Date(ist(s) + by + 198e5).toISOString().replace(/^(\d{4})-(\d\d)-(\d\d)T(.{8}).*/, '$3/$2/$1 $4');
    const p = planRow(['Ready', tomorrow, r[1], '', r[2], r[3], 'REGULAR', move(r[4]), '180', move(r[5]), 'Chemistry,Physics,Biology', 'OPEN', 'Sample chapter 1, Sample chapter 2; \nSample chapter 3; \nSample chapter 4', r[6], '', '', '', 'N', '', '']);
    const start = ist(move(r[10]));
    const listings = r[7].split(',').map(x => x.trim()).filter(Boolean).map(id => ({ id, testTitle: r[3], testId: r[8], testStartTime: start, joiningGraceTime: start + 108e5, resultDateTime: p.result, isTestCancelled: /^y/i.test(r[9]), entityState: 'ACTIVE' }));
    return { name: r[0], p, listings, hope: r[11] };
  });
}

// For "Check all systems": runs the rules above on a made-up test for tomorrow. Returns [part, what went wrong or ''].
function selfTest(now = Date.now()) {
  const date = keyOf(now + DAY), day = date.split('-').reverse().join('/'), C = 'c'.repeat(24), T = 'a'.repeat(24), ID = 'b'.repeat(24);
  const p = planRow(['Ready', date, 'Sample', '', C, 'RT-99', 'REGULAR', day + ' 09:00:00', '180', day + ' 20:00:00', 'Chemistry,Physics,Biology', 'OPEN', 'One, two; \nThree; \nFour', T, '', '', '', 'N', '', '']);
  const live = o => ({ id: ID, testTitle: 'RT-99', testId: T, testStartTime: p.start, joiningGraceTime: p.start + 108e5, resultDateTime: p.result, isTestCancelled: false, entityState: 'ACTIVE', ...o });
  const act = (...l) => decide(p, l, [p], now), wrong = list => list.filter(([, ok]) => !ok).map(([what]) => what).join('; ');
  const gives = (d, start, id) => d.act.startsWith(start) && d.id === id;
  const jobs = [{ p, d: act() }], csv = makeCsv(jobs), cross = (text, l = []) => crossCheck(text, [p], { [C]: l }, now).length;
  const lines = [`Test ${T} is added`, `Test Start Time added is: ${date} 09:00:00`, 'Joining grace time added is: 180', 'Subjects added are: Chemistry,Physics,Biology', 'Syllabus type added is: OPEN'];
  const review = l => checkReview([{ cls: C, title: 'RT-99', lines: l }], jobs).bad.length;
  return [
    ['Listing ID and cancelled rules', wrong([
      ['no listing', gives(act(), 'Would add')], ['live listing', gives(act(live()), 'Already scheduled', ID)], ['cancelled listing', gives(act(live({ isTestCancelled: true })), 'Would add')],
      ['wrong time', gives(act(live({ testStartTime: p.start + 36e5 })), 'Would correct', ID)], ['empty listing', gives(act(live({ testId: '' })), 'Would use', ID)], ['two live listings', gives(act(live(), live({ id: 'd'.repeat(24) })), 'Duplicate')]])],
    ['CSV and cross-check', wrong([['a right CSV must pass', !cross(csv)], ['a wrong time must be caught', cross(csv.replace('09:00:00', '14:00:00'))], ['a test already scheduled must be caught', cross(csv, [live()])]])],
    ['Safety stop on the review page', wrong([['a right page must pass', !review(lines)], ['a wrong time must be caught', review(lines.map(x => x.replace('09:00', '14:00')))], ['an unknown change must be caught', review(lines.concat('Test is cancelled'))]])]];
}

if (typeof module !== 'undefined') module.exports = { readPlan, decide, code, ist, inWindow, toUpload, makeCsv, crossCheck, parseCsv, checkReview, readChoice, NOBODY, selfTest, readSample };
