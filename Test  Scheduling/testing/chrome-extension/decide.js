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
  const plan = rows.slice(1).filter(r => r[0]).map(planRow);
  if (new Set(plan.map(p => p.centre)).size > 1) for (const p of plan) p.place = p.centre; // with several centres every test is shown with its centre
  return plan;
}
const planRow = r => ({ status: r[0], date: r[1], cls: r[2], listingId: r[3], classId: r[4], title: r[5], start: ist(r[7]), grace: Number(r[8]), result: ist(r[9]), testId: r[13], notes: r[18] || '', centre: r[20] || '', place: '', raw: r });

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

// "11JEE RT-10 Advance TS" -> RT-10; (A) or Adv ("11-RT-10-JEE-Adv") is judged separately
function code(title) {
  const text = String(title).toUpperCase(), m = text.match(/\b(RT|CT|UT|QT|HY|PF|BLT|PT|PART TEST|REVISION TEST|REV)[- ]?0*(\d+)\s*(\(A\)|ADV\w*)?/);
  return m ? { base: (/REV/.test(m[1]) ? 'REV' : m[1]) + '-' + m[2], adv: !!m[3] || /\bADV/.test(text) } : null;
}
// "Eklavya-JEE-2027-JAN-JMMT-04" -> JMMT-4, others as in code
const examOf = title => { const m = title.match(/\bJMMT[- ]?0*(\d+)/i); return m ? { base: 'JMMT-' + m[1], adv: false } : code(title); };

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

// Which exams are taken, in days from today (owner's rules): "Check test scheduling" and "Test schedule" the dates chosen before Start (chosenDays), at most 90 days ahead (owner, 30-Dec-2026; before it was 10), the automatic run as chosen (autoDays). SOON is the older 1-2 days rule, still the default here.
const SOON = [1, 2], NEXT4 = [0, 4], FAR = 90; // FAR = the last day that can be chosen (FAR in the Apps Script). The Upload Plan has 10 days, and more when a later date is chosen.
const ahead = (key, now = Date.now()) => Math.round((Date.parse(key) - Date.parse(keyOf(now))) / DAY); // days from today, for 'yyyy-MM-dd'
// The dates chosen before Start -> [first, last] in days from today, or a sentence that says what is wrong
function chosenDays(from, to, now = Date.now()) {
  if (!from || !to) return 'Please choose both dates.';
  const days = [ahead(from, now), ahead(to, now)];
  return days[0] < 0 ? 'From must be today or later.' : days[1] < days[0] ? 'To must not be before From.' : days[1] > FAR ? `To can be at most ${FAR} days from today.` : days;
}
// The line of the plan, "Built ... for 2026-12-30 to 2027-01-09: ..." -> '' when it goes up to the last chosen day, otherwise what is wrong
function planTooShort(built, last, now = Date.now()) {
  const to = String(built).match(/ for \d{4}-\d\d-\d\d to (\d{4}-\d\d-\d\d)/)?.[1];
  return to && ahead(to, now) < last ? `The Upload Plan only goes up to ${to.split('-').reverse().join('-')}, so I cannot see the exams after it. Please start again. If this comes again, the Apps Script needs its update.` : '';
}
const inWindow = (p, now = Date.now(), days = SOON) => { const d = (Date.parse(p.date) - Date.parse(keyOf(now))) / DAY; return d >= days[0] && d <= days[1]; };
const toUpload = (p, d, now, days) => /^Would/.test(d.act) && inWindow(p, now, days);

const CSV_HEAD = [
  ['Listing ID', 'Classroom Ids*', 'Test Title*', 'Test Type*', 'Test Start Date Time', 'Joining Grace Time(mins)*', 'Result Date Time', 'Subjects*', 'Syllabus Type*', 'Syllabus', 'Test Id', 'Test Cancelled?', 'Number of Days Test is Valid', 'tags', 'Jumbling Allowed?'],
  ['Leave this empty for a new listing that needs to be added', 'Valid classroomID or comma separated classroomIDs.', 'Let us follow a good naming scheme here', 'REGULAR/BENCHMARK-TYPE/MOCK/MISC', '\u0001format: dd/mm/yy HH24:MM', 'e.g. 10', '\u0001format: dd/mm/yy HH24:MM', 'comma separated list of valid subject names', 'FULL/OPEN', 'For Open Syllabus type, below entry is mandatory', 'valid TestID', 'Y/N', 'No of days Subjective test will be available to attempt', '', 'Y/N']];

// jobs = [{ p, d }]. Column A gets the live listing's ID, or stays blank. Cells are quoted only when needed: V-Tools ignores fully quoted files.
const csvText = rows => rows.map(r => r.map(c => /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(',')).join('\n') + '\n';
// JMMT tests, and only these, have Exam Integrity Rules? = OFF (owner, 30-Dec-2026); their tag AITS comes from the Upload Plan. A file without JMMT tests does not have this column at all.
const jmmt = title => /\bJMMT\b/i.test(title), RULES = ['Exam Integrity Rules?', 'OFF/STANDARD/AI_ASSISTED'];
const csvHead = titles => titles.some(jmmt) ? CSV_HEAD.map((r, i) => r.concat(RULES[i])) : CSV_HEAD;
const makeCsv = jobs => { const head = csvHead(jobs.map(j => j.p.title)), wide = head[0].length > 15; return csvText(head.concat(jobs.map(({ p, d }) => [d.id || ''].concat(p.raw.slice(4, 18), wide ? [jmmt(p.title) ? 'OFF' : ''] : [])))); };

// Biology and Botany + Zoology are one subject (owner, 23-Dec-2026). The planner always says Biology, but V-Tools takes only the names the test paper was made with, and refuses the whole file otherwise.
// errors = V-Tools' error page: [{ cls, title, errors }]. Returns the file with both names for the refused tests, or null when anything else is wrong.
// Its row number and Listing ID are not used: V-Tools shows those of another row.
function botanyZoology(csv, errors) {
  const rows = parseCsv(csv);
  for (const e of errors) {
    const mine = rows.slice(2).filter(r => r[1] === e.cls && r[2] === e.title && /\bBiology\b/.test(r[7]));
    if (!mine.length || !e.errors.length || e.errors.some(x => x !== 'Test subject and Upload subject are different')) return null;
    mine.forEach(r => { r[7] = r[7].replace('Biology', 'Botany,Zoology'); });
  }
  return errors.length ? csvText(rows) : null;
}
const oneBiology = s => { const a = s.split(',').map(x => x.trim()); return (a.includes('Botany') && a.includes('Zoology') ? a.filter(x => x !== 'Botany' && x !== 'Zoology').concat('Biology') : a).sort().join(); };
const refused = (errors, jobs) => 'V-Tools found errors, nothing was changed. ' + errors.map(e => { const j = jobs.find(({ p }) => p.classId === e.cls && p.title === e.title); return (j ? testName(j.p) : e.title) + ': ' + e.errors.join('; '); }).join('. ');

// Reads the finished CSV back and compares each row with the plan and with a fresh V-Tools search. Returns the problems found.
function crossCheck(csv, plan, byClass, now = Date.now(), days = SOON) {
  const rows = parseCsv(csv), bad = [], ids = new Set(), tests = new Set(), head = csvHead(rows.slice(2).map(r => String(r[2])));
  if (JSON.stringify(rows.slice(0, 2)) !== JSON.stringify(head)) bad.push('The heading rows are wrong');
  rows.slice(2).forEach((r, i) => {
    const say = m => bad.push(`Row ${i + 3} (${r[2]}): ${m}`);
    const p = plan.find(x => x.classId === r[1] && x.testId === r[10] && x.raw[7] === r[4]);
    if (r.length !== head[0].length) return say('wrong number of columns');
    if (!p) return say('does not match the planner');
    if (JSON.stringify(r.slice(1, 15)) !== JSON.stringify(p.raw.slice(4, 18))) say('a value differs from the planner');
    if (jmmt(p.title) ? r[13] !== 'AITS' || r[15] !== 'OFF' : r[15]) say('a JMMT test needs the tag AITS and Exam Integrity Rules? OFF, other tests must not have OFF');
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

// V-Tools' own "Review changes" page against what we sent. rows = [{ cls, title, lines }].
// bad = stop. look = the owner reads it with the question for approval: a changed listing, and words that are not known (owner, 02-Jan-2027: V-Tools changes its wording).
// A value that is not ours always stops, and so does a line about something that we did not send.
function checkReview(rows, jobs) {
  const bad = [], look = [];
  if (rows.length !== jobs.length) bad.push(`V-Tools shows ${rows.length} rows, we sent ${jobs.length}`);
  jobs.forEach(({ p, d }, i) => {
    const r = rows[i];
    if (!r) return;
    const old = d.id && d.seen?.find(l => l.id === d.id)?.testTitle.trim(); // a listing that is changed can be shown with its old title
    if (r.cls !== p.classId || r.title !== p.title && r.title !== old) return bad.push(`Row ${i + 1} is ${r.title}, expected ${p.title}`);
    const name = p.cls ? testName(p) : p.title, own = 'Subjects added are: ' + p.raw[10], same = x => x.startsWith('Subjects added are: ') && oneBiology(x.slice(20)) === oneBiology(p.raw[10]);
    const ours = x => jmmt(p.title) && (/integrity/i.test(x) || /\btags?\b.*\bAITS\b/i.test(x)); // V-Tools' own words about the tag and the integrity rules of a JMMT test: the owner reads them before Confirm changes
    if (r.lines.some(ours)) look.push(`${name}: V-Tools says: ${r.lines.filter(ours).join('; ')}`);
    const lines = r.lines.filter(x => !ours(x) && !/^Warning: Exam Integrity Rules\? .*stored as STANDARD$/.test(x)).map(x => same(x) ? own : x); // the warning is normal for every ranked test
    const times = t => { const x = new Date(t + 198e5).toISOString(), day = x.slice(0, 10), at = x.slice(11, 16); return [`${day} ${at}`, `${day.split('-').reverse().join('/')} ${at}`]; }, allowed = [...times(p.start), ...times(p.result)];
    // What a line sets: in "changed from A to B" only B counts
    const sets = x => x.replace(/\bfrom\b.*?\bto\b/i, ' to ');
    // V-Tools gives every listing the name of the linked test paper ("RT-11" becomes "11-RT-11-JEE-Mains"), so another title never stops. When that name is another exam, the owner reads it first: the test link in the sheet may be wrong.
    const paper = lines.map(x => x.match(/\btitle is changed from .* to (.+)$/i) || x.match(/^Test (?![0-9a-f]{24} )(.+) is added$/)).find(Boolean)?.[1], [a, b] = [p.title, paper || ''].map(examOf);
    if (a && b && (a.base !== b.base || a.adv !== b.adv)) look.unshift(`${name}: V-Tools says: the linked test paper is "${paper}". This looks like another exam than ${p.title}. Please check the test link in the sheet before you approve`);
    const wrong = x => { // another date, Test ID or grace time than ours, or a cancelled test
      if (/^syllabus/i.test(x)) return false;
      const now = sets(x), dates = now.match(/(\d{4}-\d\d-\d\d|\d\d\/\d\d\/\d{4}) \d\d:\d\d/g) || [], want = /\bstart\b/i.test(x) ? times(p.start) : /\bresult\b/i.test(x) ? times(p.result) : allowed;
      const ids = /\b(listing|class)/i.test(now) ? [] : now.match(/\b[0-9a-f]{24}\b/g) || [], grace = /\bgrace\b/i.test(x) && now.match(/(?:\bto|\bis:?|:)\s*(\d{1,4})\s*(?:min\w*)?$/i);
      return dates.some(t => !want.includes(t)) || ids.some(t => t !== p.testId) || grace && Number(grace[1]) !== p.grace || /\bcancelled\b(?!.*\b(no|n|false)$)|\bdelete/i.test(now);
    };
    const notSent = x => /\btags?\b|integrity/i.test(x); // only JMMT tests have them
    if (d.id) {
      lines.filter(wrong).forEach(x => bad.push(`${p.title}: not as we sent it: "${x}"`));
      return look.push(`${name} (Listing ${d.id}): ${lines.join('; ') || 'no changes'}`);
    }
    const start = new Date(p.start + 198e5).toISOString().slice(0, 19).replace('T', ' ');
    const must = [[`Test ${p.testId} is added`, [p.testId]], [`Test Start Time added is: ${start}`, times(p.start)], [`Joining grace time added is: ${p.grace}`, [' ' + p.grace]], [own, [p.raw[10]]], [`Syllabus type added is: ${p.raw[11]}`, [p.raw[11]]]];
    const known = must.map(m => m[0]), rest = lines.filter(x => !known.includes(x) && !/^Test .+ is added$/.test(x) && !/^syllabus is added/i.test(x));
    const begins = x => known.some(m => x.startsWith(m.slice(0, m.indexOf(': ') + 1 || 99))) && x.includes(': '); // V-Tools' known words, but another value
    for (const [m, values] of must) if (!lines.includes(m) && (!values[0].trim() || !rest.some(x => !begins(x) && values.some(v => x.includes(v))))) bad.push(`${p.title}: V-Tools does not show "${m}"`);
    rest.filter(x => begins(x) || wrong(x) || notSent(x)).forEach(x => bad.push(`${p.title}: unexpected "${x}"`));
    const odd = rest.filter(x => !begins(x) && !wrong(x) && !notSent(x));
    if (odd.length) look.push(`${name}: V-Tools says, in words I do not know: ${odd.join('; ')}`);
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

// The start times, asked before anything is scheduled (owner, 23-Dec-2026): one time for the morning, one for the afternoon, and one for the evening when there are such exams.
const SLOTS = [['Morning', 0], ['Afternoon', 12 * 60], ['Evening', 17 * 60]];
const minsOf = at => Number(at.slice(0, 2)) * 60 + Number(at.slice(3)), slotOf = mins => SLOTS.findLast(s => mins >= s[1])[0];
const hm = t => new Date(t + 198e5).toISOString().slice(11, 16); // 'HH:MM' in India
// slots = what is shown; a slot with tests to schedule has a time, '' when its tests have different times (then each keeps its own)
// Since 30-Dec-2026 also which exams are scheduled (skip = left out) and a time for one exam only (own); without it the exam has the time of its slot.
// left = the exams that were left out before: { leftKey: date }. They come without a tick.
const leftKey = p => [p.classId, p.testId, p.date].join();
// The result date and time (owner, 30-Dec-2026): every exam has its own, 'yyyy-MM-ddTHH:MM' in India. res = chosen by the owner, '' = the usual one, as in the Apps Script (csv_):
// a JMMT test the same day at 22:00 (owner, 30-Dec-2026; one that starts after 19:00 follows the next rule), from 17:00 and on Sundays 7 hours after the start, a UT 5 days later at 20:00, all others 3 days later at 20:00. had = what was chosen before, from the remarks of the plan.
const localOf = t => t ? new Date(t + 198e5).toISOString().slice(0, 16) : '';
const plusDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const chosenResult = notes => String(notes).replace(/^[^]*?Result chosen by the owner: (\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)[^]*$|^[^]*$/, (m, d, mo, y, at) => d ? `${y}-${mo}-${d}T${at}` : '');
const isUt = title => /^UT(-| |$)/i.test(title);
function usualResult(form, t) {
  const time = timeOf(form, t), mins = minsOf(time), day = Date.parse(t.date + 'T00:00:00Z');
  if (time === t.at && !t.had && t.result) return t.result;
  if (jmmt(t.title) && mins <= 1140) return t.date + 'T22:00';
  return mins >= 1020 || new Date(day).getUTCDay() === 0 ? new Date(day + (mins + 420) * 6e4).toISOString().slice(0, 16) : plusDays(t.date, isUt(t.title) ? 5 : 3) + 'T20:00';
}
const resultOf = (form, t) => t.res || usualResult(form, t);
const setResult = (form, t, value) => { t.res = value && value !== usualResult(form, t) ? value : ''; };
const resultText = r => r.slice(8, 10) + '/' + r.slice(5, 7) + ' ' + clock(r.slice(11));
const forSheet = r => r && r.slice(0, 10).split('-').reverse().join('/') + ' ' + r.slice(11); // as the Apps Script wants it
// The first moment a result can come: 3 hours after the start, 1 hour for a UT
const resultFrom = (form, t) => new Date(Date.parse(t.date + 'T00:00:00Z') + (minsOf(timeOf(form, t)) + (isUt(t.title) ? 60 : 180)) * 6e4).toISOString().slice(0, 16);
function resultError(form, t, r = resultOf(form, t)) {
  const first = resultFrom(form, t), gap = Date.parse(r + 'Z') - Date.parse(first + 'Z'), name = t.title + ' on ' + dayOf(t);
  return !(gap >= 0) ? `${name}: the result must not come before the exam is over. Choose ${resultText(first)} or later.` : gap > 59 * DAY ? `${name}: the result is more than 59 days after the exam.` : '';
}
// "same day 6 PM", "after 2 days 10 PM", "06/01 8:30 PM", "9 PM" -> 'yyyy-MM-ddTHH:MM', or null when it cannot be read. What is not said stays: the day that is open or chosen, and the time.
function readResult(text, form, t, day) {
  let date = day || resultOf(form, t).slice(0, 10), time = resultOf(form, t).slice(11), found = false;
  const s = String(text).toLowerCase().replace(/([ap])\.?\s?m\b\.?/g, '$1m').replace(/\bsame day\b|\bnext day\b|\b(\d{1,2})\s*days?\b/, (m, n) => { date = plusDays(t.date, n ? Number(n) : m === 'same day' ? 0 : 1); found = true; return ' '; })
    .replace(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/, (m, d, mo, y) => {
      const at = year => `${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`, real = x => !isNaN(Date.parse(x)) && plusDays(x, 0) === x, year = Number(t.date.slice(0, 4)), want = y ? at(y) : at(year) < t.date ? at(year + 1) : at(year);
      if (found || !real(want)) return m;
      date = want; found = true; return ' ';
    }).replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?(?![\d:]|\.\d)/, (m, h, min = '00', half) => {
      h = Number(h);
      if (min > 59 || (half ? h < 1 || h > 12 : h < 13 || h > 23)) return m; // 6 without AM or PM is not guessed
      time = String(half ? h % 12 + (half === 'pm' ? 12 : 0) : h).padStart(2, '0') + ':' + min; found = true; return ' ';
    });
  return found && !/\d/.test(s) ? date + 'T' + time : null;
}
function timeForm(jobs, todo, title, grace, left = {}) {
  const tests = todo.map(({ p, d }) => ({ fix: /^Would correct/.test(d.act) ? d.why : '', batch: shortClass(p.cls), place: p.place || '', skip: !!left[leftKey(p)], own: '', res: chosenResult(p.notes), had: chosenResult(p.notes), result: localOf(p.result), slot: slotOf(minsOf(hm(p.start))), classId: p.classId, testId: p.testId, start: p.raw[7], date: p.date, at: hm(p.start), title: p.title, name: testName(p) })).sort((a, b) => a.place < b.place ? -1 : a.place > b.place ? 1 : 0);
  const slots = SLOTS.map(([name]) => {
    const all = jobs.filter(j => slotOf(minsOf(hm(j.p.start))) === name), mine = tests.filter(t => t.slot === name), times = [...new Set(mine.map(t => t.at))], ready = all.filter(j => /^(Already scheduled|Check the Test Log)/.test(j.d.act)).length;
    return { name, all: all.length, todo: mine.length, ready, other: all.length - mine.length - ready, time: times.length === 1 ? times[0] : '' };
  }).filter(s => s.all);
  return { title, grace, slots, tests, busy: jobs.filter(j => j.d.act === 'Already scheduled').map(({ p }) => ({ classId: p.classId, date: p.date, at: hm(p.start), title: p.title, batch: shortClass(p.cls), result: localOf(p.result), place: p.place || '', slot: slotOf(minsOf(hm(p.start))) })) };
}
const exams = n => n + (n === 1 ? ' exam' : ' exams');
const slotText = s => `${s.name}: ${exams(s.all)}` + [[s.todo, 'to schedule'], [s.ready, 'already scheduled'], [s.other, 'cannot be scheduled yet']].filter(x => x[0]).map((x, i) => (i ? ', ' : ' (') + x.join(' ')).join('') + ')';
const timeText = s => s.time ? clock(s.time) : 'as in the sheet';
const askable = form => form.slots.filter(s => s.todo);
const timeOf = (form, t) => t.own || form.slots.find(s => s.name === t.slot).time || t.at;
const picked = form => form.tests.filter(t => !t.skip).map(t => ({ ...t, time: timeOf(form, t), resultAt: resultOf(form, t) }));
const dayOf = t => t.date.split('-').reverse().slice(0, 2).join('/');
const examLine = (form, t) => [t.title, who(t), dayOf(t), clock(timeOf(form, t)), 'result ' + resultText(resultOf(form, t))].join(', ') + (t.fix ? ' (already in V-Tools with other values, will be corrected)' : '');
const busyLine = b => [b.title, who(b), dayOf(b), clock(b.at)].join(', ');
const chosenText = form => 'Chosen: ' + form.tests.filter(t => !t.skip).length + ' of ' + exams(form.tests.length);
// What was left out this time, kept for the next one. Exams that are over are forgotten.
function keepLeft(form, left = {}, now = Date.now()) {
  const all = { ...left };
  for (const t of form.tests) if (t.skip) all[leftKey(t)] = t.date; else delete all[leftKey(t)];
  return Object.fromEntries(Object.entries(all).filter(([, date]) => date >= keyOf(now)));
}
const LEFT = 'Left out by you'; // d.act of an exam that was not chosen
const leaveOut = (p, d, left) => left?.has(leftKey(p)) && /^Would/.test(d.act) ? { ...d, act: LEFT, why: 'You chose not to schedule this exam' } : d;
// What is wrong with the chosen times, or ''
function timeError(form, now = Date.now()) {
  const taken = new Map(form.busy.map(b => [[b.classId, b.date, b.at].join(), b.title]));
  for (const t of picked(form)) {
    const key = [t.classId, t.date, t.time].join(), day = t.date.split('-').reverse().slice(0, 2).join('/');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)) return 'Please choose a time.';
    if (Date.parse(`${t.date}T${t.time}:00+05:30`) <= now) return `${t.title} on ${day}: ${clock(t.time)} has already passed.`;
    if (taken.has(key)) return `${taken.get(key)} and ${t.title} on ${day} are for the same class. Both cannot start at ${clock(t.time)}.`;
    taken.set(key, t.title);
    const late = resultError(form, t);
    if (late) return late;
  }
  return '';
}
// "9:30 AM, 2 PM", "morning 9.30 afternoon 2", "grace 30" -> the form with these values, or null when it cannot be read
function readTimes(text, form) {
  let s = ' ' + String(text).toLowerCase().replace(/([ap])\.?\s?m\b\.?/g, '$1m') + ' ', grace = form.grace, found = false;
  s = s.replace(/^\s*(30|180)\s*$|\bgrace\D{0,15}(30|180)\b(?:\s*min\w*)?|\b(30|180)\s*min\w*/, (m, a, b, c) => { grace = Number(a || b || c); found = true; return ' '; });
  const slots = form.slots.map(x => ({ ...x })), open = slots.filter(x => x.todo), given = new Set();
  s = s.replace(/(?:\b(morning|afternoon|evening)\b[^\d]{0,12})?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?(?![\d:]|\.\d)/g, (m, word, h, min = '00', half) => {
    h = Number(h);
    if (half ? h < 1 || h > 12 : h > 23) return m;
    if (half) h = h % 12 + (half === 'pm' ? 12 : 0);
    else if (h < 12 && (word === 'evening' || word !== 'morning' && h < 7)) h += 12;
    const at = String(h).padStart(2, '0') + ':' + min, to = open.find(x => x.name.toLowerCase() === (word || slotOf(minsOf(at)).toLowerCase())) || (!word && open.length === 1 && open[0]);
    if (min > 59 || !to || given.has(to)) return m;
    to.time = at; found = true; given.add(to);
    return ' ';
  });
  return found && !/\d/.test(s) ? { ...form, slots, grace } : null;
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
const who = p => (p.batch || shortClass(p.cls)) + (p.place ? ' (' + p.place + ')' : ''); // the class, and its centre when there are several
const testName = p => `${p.title}, ${who(p)}, ${show(p.start)}`;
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
  const up = new Set(r.up || []), is = { already: [], now: [], not: [], left: [] };
  for (const j of r.jobs) is[j.d.act === LEFT ? 'left' : up.has(testKey(j.p)) ? 'now' : /^(Already scheduled|Check the Test Log)/.test(j.d.act) ? 'already' : 'not'].push(j);
  return is;
}
const tally = r => { const g = groups(r); return `${g.already.length} already scheduled, ${g.now.length} scheduled now, ${g.not.length} not scheduled` + (g.left.length ? `, ${g.left.length} left out by you` : ''); };
// The message after an automatic run (owner, 23-Dec-2026): already scheduled, scheduled now, not scheduled with what is missing, and the next attempt
function runReport(title, r, next) {
  const g = groups(r), out = [title, tally(r) + '.' + (r.stop ? '\nThe run stopped: ' + r.stop : '')], list = (name, jobs, line) => { if (jobs.length) out.push([`${name} (${jobs.length})`, ...jobs.map(line)].join('\n')); };
  list('ALREADY SCHEDULED, nothing missing', g.already.filter(j => j.d.act === 'Already scheduled'), j => `- ${testName(j.p)}, joining grace time ${j.d.grace} minutes`);
  list('ALREADY SCHEDULED, but look at the Test Log', g.already.filter(j => j.d.act !== 'Already scheduled'), j => `- ${testName(j.p)}. ${j.d.why}`);
  list('SCHEDULED NOW, nothing missing', g.now, j => '- ' + testName(j.p));
  list('LEFT OUT BY YOU', g.left, j => '- ' + testName(j.p));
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

/**
 * The classroom list from a CSV file, or copied from a sheet: { rows: [[classroom name, classroom ID]], bad: [text] }. A class that is there more than once counts once.
 * The columns are found by their headings, in any order. Other columns are ignored. Without headings the order is as above.
 */
function batchList(text) {
  if (text.startsWith('PK')) return { rows: [], bad: ['This is an Excel file. In Excel choose File > Save as > CSV, then upload that file'] };
  const cells = [[]], tab = text.includes('\t');
  let cell = '', quoted = false;
  for (const c of text.replace(/\r\n?/g, '\n').replace(/^\ufeff/, '') + '\n') {
    if (quoted ? c === '"' : c === '"' && !cell.trim()) { quoted = !quoted; if (quoted) cell = ''; }
    else if (!quoted && (c === '\n' || c === (tab ? '\t' : ','))) { cells.at(-1).push(cell.replace(/\s+/g, ' ').trim()); cell = ''; if (c === '\n') cells.push([]); }
    else cell += c;
  }
  const lines = cells.filter(r => r.some(Boolean)), hex = /^[0-9a-f]{24}$/i, names = [['newyearbatches', 'classroomname', 'batchname', 'classname'], ['classroomid', 'classroomids']];
  const heads = r => { const h = r.map(x => x.toLowerCase().replace(/[^a-z]/g, '')); return names.map(n => n.reduce((i, x) => i >= 0 ? i : h.indexOf(x), -1)); };
  const top = lines.slice(0, 3).findIndex(r => { const h = heads(r); return h[0] >= 0 && h[1] >= 0; }), at = top < 0 ? [0, 1] : heads(lines[top]), rows = [], bad = [];
  lines.slice(top + 1).forEach((r, i) => {
    const row = at.map(j => r[j] || ''), line = 'Row ' + (top + i + 2) + (row[0] ? ' (' + row[0] + ')' : '') + ': ';
    if (!row[0]) bad.push(line + 'no classroom name'); else if (!hex.test(row[1])) bad.push(line + 'no correct classroom ID'); else if (!rows.some(x => x[1].toLowerCase() === row[1].toLowerCase())) rows.push(row);
  });
  return { rows, bad };
}

if (typeof module !== 'undefined') module.exports = { planTooShort, csvText, DAY, resultOf, setResult, resultText, resultError, resultFrom, readResult, forSheet, plusDays, batchList, exams, busyLine, timeOf, examLine, chosenText, keepLeft, leftKey, leaveOut, LEFT, who, dayOf, timeForm, slotText, timeText, askable, picked, timeError, readTimes, GRACE, graceOr, withGrace, readPlan, decide, code, ist, SOON, NEXT4, FAR, chosenDays, autoDue, autoAt, autoDays, nextRun, clock, inCsv, testKey, facts, groups, tally, runReport, parts, inWindow, toUpload, makeCsv, crossCheck, parseCsv, checkReview, botanyZoology, refused, readChoice, NOBODY };
