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
  return rows.filter(r => r[0]);
}

// Row 5 is the heading. Google quietly returns another tab when the TESTING tab is missing, so check it.
function readPlan(csv) {
  const rows = parseCsv(csv);
  if (!rows.length || rows[0][0] !== "Status" || rows[0][13] !== "Test Id") throw new Error("The tab TESTING - Upload Plan was not found in the planner sheet.");
  return rows.slice(1).map(planRow);
}
const planRow = r => ({ status: r[0], date: r[1], cls: r[2], listingId: r[3], classId: r[4], title: r[5], start: ist(r[7]), grace: Number(r[8]), result: ist(r[9]), testId: r[13], notes: r[18] || '' });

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

function decide(p, listings) {
  if (p.status === 'Needs fixing') return { act: 'Fix the planner first', why: p.notes };
  const live = listings.filter(l => !l.isTestCancelled && l.entityState !== 'DELETED' && Math.abs(l.testStartTime - p.start) <= 8 * DAY);
  const same = live.filter(l => l.testId === p.testId);
  if (same.length > 1) return { act: 'Duplicate: ask you', why: 'Live listings: ' + same.map(l => l.id).join(', ') };
  if (same.length === 1) {
    const l = same[0], diff = [];
    if (l.testStartTime !== p.start) diff.push(`start ${show(l.testStartTime)} should be ${show(p.start)}`);
    if (l.joiningGraceTime !== p.start + p.grace * 6e4) diff.push(`late joining until ${show(l.joiningGraceTime)} should be ${show(p.start + p.grace * 6e4)}`);
    if (l.resultDateTime !== p.result) diff.push(`result ${show(l.resultDateTime)} should be ${show(p.result)}`);
    if (diff.length) return { act: 'Would correct the listing', id: l.id, why: diff.join('; ') };
    if (p.listingId && p.listingId !== l.id) return { act: 'Check the Test Log', id: l.id, why: 'Test Log has ' + p.listingId };
    return { act: 'Already scheduled', id: l.id, why: 'Everything matches V-Tools' };
  }
  if (p.status === 'Scheduled') return { act: 'Check: missing in V-Tools', why: 'Test Log says scheduled, but no live listing has this Test ID' };
  const mine = code(p.title), alike = live.filter(l => { const c = code(l.testTitle); return mine && c && c.base === mine.base; });
  const own = alike.filter(l => code(l.testTitle).adv === mine.adv), free = own.filter(l => !l.testId); // RT-11 and RT-11(A) are two tests
  if (own.length === 1 && free.length === 1) return { act: 'Would use the empty listing', id: free[0].id, why: `${free[0].testTitle.trim()} on ${show(free[0].testStartTime)}` };
  if (alike.length) return { act: 'Similar listing: ask you', why: alike.map(l => `${l.testTitle.trim()} on ${show(l.testStartTime)} (${l.id})`).join('; ') };
  return { act: 'Would add a new listing', why: 'No live listing found 7 days either side' };
}

if (typeof module !== 'undefined') module.exports = { readPlan, decide, code, ist };
