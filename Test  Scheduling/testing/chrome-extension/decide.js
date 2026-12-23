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

// Row 5 is the heading. Google quietly returns another tab when a tab is missing, so check it.
function readPlan(csv, tab = "Upload Plan") {
  const rows = parseCsv(csv);
  if (!rows.length || rows[0][0] !== "Status" || rows[0][13] !== "Test Id") throw new Error(`The tab ${tab} was not found in the planner sheet.`);
  return rows.slice(1).filter(r => r[0]).map(planRow);
}
const planRow = r => ({ status: r[0], date: r[1], cls: r[2], listingId: r[3], classId: r[4], title: r[5], start: ist(r[7]), grace: Number(r[8]), result: ist(r[9]), testId: r[13], notes: r[18] || '', raw: r });

// Joining Grace Time (mins), chosen in "Test schedule" and "Automation" for every test that run schedules (owner, 23-Dec-2026). Without a choice the Upload Plan's own rule by test name stays.
const GRACE = [30, 180];
const graceOr = g => GRACE.includes(g) ? g : 180;
const withGrace = (plan, g) => g ? plan.map(p => ({ ...p, grace: g, raw: p.raw.map((c, i) => i === 8 ? String(g) : c) })) : plan;
const graceOf = l => (l.joiningGraceTime - l.testStartTime) / 6e4; // of a V-Tools listing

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
// A test that is scheduled right with the other grace time (30 or 180) stays as it is (owner, 23-Dec-2026). exact = after an upload: then it must be the chosen one.
function decide(p, listings, plan = [], now = Date.now(), exact = false) {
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
    if (p.status === 'Scheduled' && !gone.length) return out('Check: missing in V-Tools', 'Test Log says scheduled, but there is no live listing');
    if (alike.some(live_)) return out('Similar listing: ask you', names(alike.filter(live_)));
    if (p.start <= now) return out('Already started: ask you', 'The start time has passed');
    return out('Would add a new listing', gone.length ? 'The old one was cancelled, this will be scheduled as new with a blank Listing ID' : 'No listing found 7 days either side');
  }
  const l = live[0], diff = [];
  if (l.testId && l.testId !== p.testId && keyOf(l.testStartTime) !== keyOf(p.start)) return out('Similar listing: ask you', 'Another Test ID on another day: ' + names([l]));
  if (l.testId && l.testId !== p.testId) diff.push(`Test ID ${l.testId} should be ${p.testId}`);
  if (l.testStartTime !== p.start) diff.push(`start ${show(l.testStartTime)} should be ${show(p.start)}`);
  const grace = graceOf(l), stays = !exact && l.testId === p.testId && l.testStartTime === p.start && l.resultDateTime === p.result && GRACE.includes(grace);
  if (!stays && l.joiningGraceTime !== p.start + p.grace * 6e4) diff.push(`late joining until ${show(l.joiningGraceTime)} should be ${show(p.start + p.grace * 6e4)}`);
  if (l.resultDateTime !== p.result) diff.push(`result ${show(l.resultDateTime)} should be ${show(p.result)}`);
  if (l.testId && !diff.length) return { ...(p.listingId && p.listingId !== l.id && !gone.some(g => g.id === p.listingId) ? out('Check the Test Log', 'Test Log has ' + p.listingId, l.id) : out('Already scheduled', 'Everything matches V-Tools', l.id)), grace };
  if (Math.min(l.testStartTime, p.start) <= now) return out('Already started: ask you', diff.join('; '), l.id);
  return l.testId ? out('Would correct the listing', diff.join('; '), l.id) : out('Would use the empty listing', ['The Test ID is missing in V-Tools and will be added'].concat(diff).join('; '), l.id);
}

// Which exams are taken, in days from today (owner's rules): "Check test scheduling" and "Test schedule" the dates chosen before Start (chosenDays), at most 10 days ahead, the automatic run as chosen (autoDays). SOON is the older 1-2 days rule, still the default here.
const SOON = [1, 2], NEXT4 = [0, 4], FAR = 10; // FAR = how many days the Upload Plan covers (DAYS in the Apps Script)
const ahead = (key, now = Date.now()) => Math.round((Date.parse(key) - Date.parse(keyOf(now))) / DAY); // days from today, for 'yyyy-MM-dd'
// The dates chosen before Start -> [first, last] in days from today, or a sentence that says what is wrong
function chosenDays(from, to, now = Date.now()) {
  if (!from || !to) return 'Please choose both dates.';
  const days = [ahead(from, now), ahead(to, now)];
  return days[0] < 0 ? 'From must be today or later.' : days[1] < days[0] ? 'To must not be before From.' : days[1] > FAR ? `To can be at most ${FAR} days from today.` : days;
}
const inWindow = (p, now = Date.now(), days = SOON) => { const d = (Date.parse(p.date) - Date.parse(keyOf(now))) / DAY; return d >= days[0] && d <= days[1]; };
const toUpload = (p, d, now, days) => /^Would/.test(d.act) && inWindow(p, now, days);

const CSV_HEAD = [
  ['Listing ID', 'Classroom Ids*', 'Test Title*', 'Test Type*', 'Test Start Date Time', 'Joining Grace Time(mins)*', 'Result Date Time', 'Subjects*', 'Syllabus Type*', 'Syllabus', 'Test Id', 'Test Cancelled?', 'Number of Days Test is Valid', 'tags', 'Jumbling Allowed?'],
  ['Leave this empty for a new listing that needs to be added', 'Valid classroomID or comma separated classroomIDs.', 'Let us follow a good naming scheme here', 'REGULAR/BENCHMARK-TYPE/MOCK/MISC', '\u0001format: dd/mm/yy HH24:MM', 'e.g. 10', '\u0001format: dd/mm/yy HH24:MM', 'comma separated list of valid subject names', 'FULL/OPEN', 'For Open Syllabus type, below entry is mandatory', 'valid TestID', 'Y/N', 'No of days Subjective test will be available to attempt', '', 'Y/N']];

// jobs = [{ p, d }]. Column A gets the live listing's ID, or stays blank. Cells are quoted only when needed: V-Tools ignores fully quoted files.
function makeCsv(jobs) {
  const cell = c => /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
  return CSV_HEAD.concat(jobs.map(({ p, d }) => [d.id || ''].concat(p.raw.slice(4, 18)))).map(r => r.map(cell).join(',')).join('\n') + '\n';
}

// Reads the finished CSV back and compares each row with the plan and with a fresh V-Tools search. Returns the problems found.
function crossCheck(csv, plan, byClass, now = Date.now(), days = SOON) {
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
    if (!toUpload(p, d, now, days)) say('V-Tools now says: ' + d.act);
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

// Automatic run: { on, from, to, at, days, last }. Once a day within an hour from the chosen India time ('HH:MM', 18:00 if none), on the chosen weekdays (1 = Monday to 6 = Saturday, never Sunday).
const autoAt = a => /^([01]\d|2[0-3]):[0-5]\d$/.test(a?.at) ? a.at : '18:00';
// Minutes since today's chosen time, below 0 before it
const autoLate = (a, now = Date.now()) => { const t = new Date(now + 198e5), [h, m] = autoAt(a).split(':'); return t.getUTCHours() * 60 + t.getUTCMinutes() - h * 60 - m; };
const clock = at => { const [h, m] = at.split(':'); return (h % 12 || 12) + ':' + m + (h < 12 ? ' AM' : ' PM'); };
// Exams from today up to 1-5 days ahead, 3 if nothing is chosen
const autoDays = a => [0, [1, 2, 3, 4, 5].includes(a?.days) ? a.days : 3];
function autoDue(a, now = Date.now()) {
  const d = new Date(now + 198e5).getUTCDay(), late = autoLate(a, now);
  return !!(a && a.on) && a.last !== keyOf(now) && d >= Math.max(1, a.from) && d <= Math.min(6, a.to) && late >= 0 && late < 60;
}

// The next automatic run after today, in milliseconds, or null
function nextRun(a, now = Date.now()) {
  for (let i = 1; a && a.on && i <= 7; i++) {
    const key = keyOf(now + i * DAY), d = new Date(key + 'T00:00:00Z').getUTCDay();
    if (d >= Math.max(1, a.from) && d <= Math.min(6, a.to)) return Date.parse(`${key}T${autoAt(a)}:00+05:30`);
  }
  return null;
}

// Tests that belong into the CSV tab of the work sheet: scheduled ones with their Listing ID and those that can be scheduled. Not the ones a person has to look at first.
const inCsv = d => /^(Would|Already scheduled|Check the Test Log)/.test(d.act);
const shortClass = cls => cls.replace(/-WD-[A-Za-z .]+-\(\d+-\d+\)/, '');
const testName = p => `${p.title}, ${shortClass(p.cls)}, ${show(p.start)}`;
const testKey = p => [p.classId, p.title, p.start].join('|');
// What a test has and what it lacks, first in the test sheet, then in V-Tools
function facts(p, d) {
  const l = d.seen.find(live_), sheet = [['classroom ID', /^[0-9a-f]{24}$/.test(p.classId)], ['test link', !!p.testId], ['date', true], ['time', !/time in \S+ cannot be read/.test(p.notes)]];
  const tools = l ? [['Listing ID (not cancelled)', true], [l.testId && l.testId !== p.testId ? 'the right Test ID' : 'Test ID', !!l.testId && l.testId === p.testId], l.testStartTime === p.start ? ['date and time', true] : [`the right date and time (it has ${show(l.testStartTime)})`, false]] : [[d.seen.length ? 'Listing ID (the old one is cancelled)' : 'Listing ID', false]];
  const pick = (list, want) => list.filter(x => x[1] === want).map(x => x[0]).join(', ');
  return { missing: pick(sheet, false), present: pick(sheet, true), toolsMissing: pick(tools, false), toolsPresent: pick(tools, true) };
}
// r = { jobs, up: [testKey of what this run scheduled], confirmed, stop } -> the three lists of the report
function groups(r) {
  const up = new Set(r.up || []), is = { already: [], now: [], not: [] };
  for (const j of r.jobs) is[up.has(testKey(j.p)) ? 'now' : /^(Already scheduled|Check the Test Log)/.test(j.d.act) ? 'already' : 'not'].push(j);
  return is;
}
const tally = r => { const g = groups(r); return `${g.already.length} already scheduled, ${g.now.length} scheduled now, ${g.not.length} not scheduled`; };
// The message after an automatic run (owner, 23-Dec-2026): already scheduled, scheduled now, not scheduled with what is missing, and the next attempt
function runReport(title, r, next) {
  const g = groups(r), out = [title, tally(r) + '.' + (r.stop ? '\nThe run stopped: ' + r.stop : '')], list = (name, jobs, line) => { if (jobs.length) out.push([`${name} (${jobs.length})`, ...jobs.map(line)].join('\n')); };
  list('ALREADY SCHEDULED, nothing missing', g.already.filter(j => j.d.act === 'Already scheduled'), j => `- ${testName(j.p)}, joining grace time ${j.d.grace} minutes`);
  list('ALREADY SCHEDULED, but look at the Test Log', g.already.filter(j => j.d.act !== 'Already scheduled'), j => `- ${testName(j.p)}. ${j.d.why}`);
  list('SCHEDULED NOW, nothing missing', g.now, j => '- ' + testName(j.p));
  let again = false;
  list('NOT SCHEDULED', g.not, ({ p, d }) => {
    const x = facts(p, d), up = /^Would/.test(d.act), late = next && p.start > next;
    if (late) again = true;
    return ['- ' + testName(p), x.missing && '  Missing in the sheet: ' + x.missing, x.present && '  In the sheet: ' + x.present, x.toolsMissing && '  Missing in V-Tools: ' + x.toolsMissing, x.toolsPresent && '  In V-Tools: ' + x.toolsPresent,
      up ? r.confirmed ? '  Confirm was pressed, but I could not check the result. Look at it in V-Tools. Do not upload it again.' : d.seen.length ? '  This should be scheduled: ' + d.why : '  This should be scheduled.' : `  ${d.act}. ${d.why}`,
      late ? '' : '  No next attempt before the exam. Please schedule it yourself.'].filter(Boolean).join('\n');
  });
  if (again) { const at = new Date(next + 198e5); out.push(`Next attempt: ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][at.getUTCDay()]} ${keyOf(next).split('-').reverse().join('-')}, ${clock(at.toISOString().slice(11, 16))}`); }
  return out.join('\n\n');
}
// Telegram takes about 4000 characters in one message: cut between two lines
function parts(text, max = 3900) {
  const out = [''];
  for (const line of text.split('\n')) { if (out.at(-1).length + line.length + 1 > max && out.at(-1)) out.push(''); out[out.length - 1] += (out.at(-1) ? '\n' : '') + line.slice(0, max); }
  return out;
}

// The planner has no entry of its own in 'Automation Control'. It only looks there that no other automation is set to upload, so a test never goes up twice.
const NOBODY = 'Cloud only (no upload)';
// 'Automation Control'!A1:B3. Google quietly returns another tab when this one is missing, so the question in A3 must be there.
function readChoice(csv) {
  const row = parseCsv(csv).find(r => /^Who uploads/i.test(r[0]));
  return row ? row[1].trim() : '';
}

if (typeof module !== 'undefined') module.exports = { GRACE, graceOr, withGrace, readPlan, decide, code, ist, SOON, NEXT4, FAR, chosenDays, autoDue, autoAt, autoDays, nextRun, clock, inCsv, testKey, facts, groups, tally, runReport, parts, inWindow, toUpload, makeCsv, crossCheck, parseCsv, checkReview, readChoice, NOBODY };
