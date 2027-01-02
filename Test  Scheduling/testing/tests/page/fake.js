// An imitated V-Tools page with its server, and the parts of the extension outside the page (sheet, Telegram). Made from what was seen on the real page on 02-Jan-2027.
const V = { // what a case can change
  upload: 'Upload', confirm: 'Confirm changes', review: 'Review changes', log: 'Change log', classes: 'Classroom IDs', old: false, buttons: [], noFile: false, template: null, wrongTime: false, refuse: null, failUpload: false, failConfirm: false, tests: 2, size: 10, need: null, noMemory: false, title: 'RT', help: 'first', paper: '11-RT-1-JEE-Mains', subjects: 'Chemistry,Physics,Maths'
};
const S = { step: 0, file: null, rows: [], page: 0, notice: '', busy: false, listings: [], uploads: 0, confirms: 0, csv: '', token: 0 }, MEM = [], LOG = [], TABS = [];
const HEX_ = (n, c) => c + String(n).padStart(23, '0'), day_ = new Date(Date.now() + 198e5 + 2 * 864e5).toISOString().slice(0, 10), dmy_ = (k, t) => k.split('-').reverse().join('/') + ' ' + t;
const PLAN = () => Array.from({ length: V.tests }, (_, i) => ['Ready', day_, 'K-' + i, '', HEX_(i, 'a'), `${V.title}-${i + 1}`, 'REGULAR', dmy_(day_, '09:00:00'), '180', dmy_(new Date(Date.parse(day_) + 3 * 864e5).toISOString().slice(0, 10), '20:00:00'), V.subjects, 'OPEN', 'C; P, x', HEX_(i, 'b'), '', '', '', 'N', '', '', '']);
const line_ = r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',');
const ms = s => { const m = String(s).match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)/); return m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:00+05:30`) : 0; };

window.chrome = { runtime: { id: 'x', sendMessage: async m => {
  if (m === 'plan') return { csv: [line_(['Status', ...Array(12).fill('h'), 'Test Id', ...Array(7).fill('h')]), ...PLAN().map(line_)].join('\n') };
  if (m === 'sample') return { csv: [line_(['Status', ...Array(12).fill('h'), 'Test Id', ...Array(6).fill('h')]), ...PLAN().map(r => line_(r.slice(0, 20)))].join('\n') };
  if (m === 'built') { const d = new Date(Date.now() + 198e5).toISOString(), M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '); return { csv: `"Built ${d.slice(8, 10)}-${M[d.slice(5, 7) - 1]}-${d.slice(0, 4)} ${d.slice(11, 16)} for 2027-01-01 to 2099-01-01: x"` }; }
  if (m === 'choice') return { csv: '"Who uploads","Cloud only (no upload)"' };
  if (m === 'fresh') { if (V.need && !MEM.some(r => r[0] === 'Sheet column')) return { error: 'The tab T has no column Test Name.', need: V.need }; return { csv: '' }; }
  if (m === 'where') return { centre: 'Adilabad' };
  if (m.changes) { if (V.noMemory) return { error: 'x' }; MEM.push(...m.changes); return { changes: MEM.map(r => r.slice()) }; }
  if (m.rows) { TABS.push(...m.rows); return { tests: m.rows.map(() => ({ ok: true, tab: 'VLC_Classroom_X' })) }; }
  if (m.record) { LOG.push(...m.record); return { tests: m.record.map(() => ({ ok: true, tab: 'VLC_Classroom_X' })) }; }
  if (m.tg === 'state') return {};
  if (m.tg === 'say') { SAID.push(m.text); return {}; }
  if (m.tg) return { off: true };
  return { error: 'unknown message' };
} }, storage: { local: { get: async k => (Array.isArray(k) ? k : [k]).reduce((o, x) => (x in STORE ? { ...o, [x]: STORE[x] } : o), {}), set: async o => { Object.assign(STORE, o); } } } };
const STORE = {}, SAID = [];

const TEMPLATE = () => { const cols = COLS.map(c => c.slice()); return csvText((V.template ? V.template(cols) : cols).reduce((a, c) => [a[0].concat(c[0]), a[1].concat(c[1])], [[], []])); };
window.fetch = async (url, o) => {
  if (/ClassroomLevelTSLSheet\.csv$/.test(url)) return { ok: true, url, text: async () => TEMPLATE() };
  if (/listWarnings$/.test(url)) { const b = JSON.parse(o.body), list = S.listings.filter(l => l.classId === b.classroomIds[0]); return { ok: true, json: async () => ({ cmdsTestSchedules: list, totalCount: list.length }) }; }
  throw new Error('No such address: ' + url);
};
// What V-Tools' server does with a file: columns by heading name, the second row is for notes
function server(csv) {
  const [head, , ...rows] = parseCsv(csv), want = parseCsv(TEMPLATE())[0], col = (r, name) => r[head.findIndex(h => plain(h) === plain(name))] ?? '';
  if (want.some(h => /\*/.test(h) && !head.includes(h))) return { refusal: 'Missing mandatory headers' };
  if (rows.length > 100) return { refusal: 'CSV, up to 100 rows.' };
  const get = (r, i) => { const j = want.findIndex(h => plain(h) === plain(COLS[i][0])); return j < 0 ? V.template && i === 2 && head.includes('Name of the Test*') ? col(r, 'Name of the Test*') : '' : col(r, want[j]); };
  const out = rows.map((r, n) => ({ id: get(r, 0), cls: get(r, 1), title: get(r, 2), start: get(r, 4), grace: Number(get(r, 5)), result: get(r, 6), subjects: get(r, 7), type: get(r, 8), testId: get(r, 10), extra: r.slice(), head, n }));
  const errors = V.refuse ? out.map(r => ({ ...r, errors: V.refuse(r) })).filter(r => r.errors.length) : [];
  return errors.length ? { errors } : { rows: out.map(r => ({ ...r, log: r.id ? [`TestId ${r.testId} is added`, `Test Title is changed from ${S.listings.find(l => l.id === r.id).testTitle} to ${V.paper}`, `Test Start Time is changed from ${dmy_(day_, '18:00')} to ${r.start.slice(0, 16)}`, 'syllabus is added /syllabus is changed', 'Proctoring mode changed from OFF to STANDARD', 'Warning: Exam Integrity Rules? is empty, but this is a ranked test (start time and joining grace time set), so it will be stored as STANDARD'] : [`Test ${r.testId} is added`, `Test ${r.title}-Name is added`, `Test Start Time added is: ${new Date(ms(r.start) + 198e5 + (V.wrongTime ? 36e5 : 0)).toISOString().slice(0, 19).replace('T', ' ')}`, `Joining grace time added is: ${r.grace}`, `Subjects added are: ${r.subjects}`, `Syllabus type added is: ${r.type}`, 'Warning: Exam Integrity Rules? is empty, but this is a ranked test (start time and joining grace time set), so it will be stored as STANDARD'] })) };
}
// A listing that exists is changed and gets the name of the test paper, as on the real page
const save = rows => rows.forEach(r => { const old = S.listings.find(l => r.id && l.id === r.id), l = { id: old?.id || HEX_(S.listings.length, 'c'), classId: r.cls, testTitle: old ? V.paper : r.title, testId: r.testId, testStartTime: ms(r.start), joiningGraceTime: ms(r.start) + r.grace * 6e4, resultDateTime: ms(r.result), isTestCancelled: false, entityState: 'ACTIVE' }; if (old) Object.assign(old, l); else S.listings.push(l); });
const later = (f, t = 300) => { S.busy = true; draw(); setTimeout(() => { S.busy = false; f(); draw(); }, t); };
const E = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
const B = (text, onclick, disabled) => E('button', { type: 'button', onclick, disabled: !!disabled }, E('span', {}, text));
const table = (heads, rows, split) => { // the new page has two tables, one below the other
  const top = E('thead', {}, E('tr', {}, ...heads.map(h => E('th', {}, h)))), measure = E('tr', {}, ...heads.map(() => E('td'))), body = E('tbody', {}, ...(split ? [measure] : []), ...rows.map(r => E('tr', {}, ...r.map(c => Array.isArray(c) ? E('td', {}, E('ul', {}, ...c.map(x => E('li', {}, x)))) : E('td', {}, c)))), ...(rows.length ? [] : [E('tr', {}, E('td', { colSpan: heads.length }, 'No data'))]));
  measure.setAttribute('aria-hidden', 'true');
  return split ? [E('div', {}, E('table', {}, top)), E('div', {}, E('table', {}, body))] : [E('table', {}, top, body)];
};
// The help text at the end of the first step, as on the real page: it names the other steps
const help = () => E('section', {}, E('h2', {}, 'How bulk test scheduling works'), E('h3', {}, 'Prepare the CSV'), E('h3', {}, 'Upload and confirm'), E('dl', {}, E('dt', {}, 'Validation results'), E('dd', {}, 'Errors of the file'), E(V.helpTag || 'dt', {}, 'Review changes'), E('dd', {}, 'Look at the change log')), E('h3', {}, 'Find and download'));
function draw() {
  const app = document.getElementById('app'), first = () => {
    const input = E('input', { type: 'file', accept: '.csv', onchange: () => { S.file = input.files[0]; draw(); } });
    input.style.display = 'none';
    const go = () => { const f = S.file; S.uploads++; S.notice = ''; later(async () => { S.csv = await f.text(); const got = V.failUpload ? { refusal: 'Failed to upload data. Please try again.' } : server(S.csv); if (got.refusal) S.notice = got.refusal; else { S.step = got.errors ? 1 : 2; S.rows = got.errors || got.rows; S.page = 0; S.notice = got.errors ? '' : 'File uploaded successfully! Proceeding to confirmation.'; } draw(); }); };
    const up = B(S.busy ? 'Uploading…' : V.upload, go, !S.file || S.busy), link = E('a', { href: 'https://commons.vedantu.com/cdn/images/paid-user-journey-common/ClassroomLevelTSLSheet.csv' }, 'Download reference template');
    const box = E('section', { className: V.old ? 'bulk-upload-container' : 'z1' }, E('h2', {}, 'Bulk upload test details'), E('div', {}, link, ...(V.noFile ? [] : [E('span', { role: 'button', tabIndex: 0 }, input, E('p', {}, V.old ? 'Click to choose' : 'Select CSV file'))]), ...(S.file ? [E('div', {}, S.file.name, E('button', { type: 'button', title: 'Remove file', onclick: () => { S.file = null; draw(); } }, V.old ? '' : 'Remove'))] : []), E('div', {}, up, ...V.buttons.map(([t, f]) => B(t, f === 'go' ? go : () => { S.wrongPress = (S.wrongPress || 0) + 1; }, !S.file)))));
    const field = (id, text) => E('div', {}, E('label', { htmlFor: id }, text), E('input', { id }));
    // a small date picker like the real one: only a click on a day changes the date
    const day = (id, text) => { const f = field(id, text), x = f.lastChild; x.readOnly = true; x.value = S[id] || ''; x.onclick = () => { document.querySelector('.ant-picker-dropdown')?.remove(); let month = new Date().toISOString().slice(0, 7); const pop = E('div', { className: 'ant-picker-dropdown' }), move = n => () => { const d = new Date(month + '-15T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); month = d.toISOString().slice(0, 7); paint(); };
      const paint = () => pop.replaceChildren(E('button', { className: 'ant-picker-header-prev-btn', onclick: move(-1) }, '<'), E('button', { className: 'ant-picker-header-next-btn', onclick: move(1) }, '>'), E('table', {}, E('tbody', {}, E('tr', {}, ...Array.from({ length: new Date(Date.UTC(month.slice(0, 4), month.slice(5), 0)).getUTCDate() }, (_, i) => { const k = month + '-' + String(i + 1).padStart(2, '0'); return E('td', { className: 'ant-picker-cell-in-view', title: k }, E('div', { onclick: () => { x.value = S[id] = k.split('-').reverse().join('/'); pop.remove(); } }, String(i + 1))); })))));
      paint(); document.body.append(pop); }; return f; };
    const linked = E('div', {}, E('label', { htmlFor: 'k' }, 'Test linked'), E('select', { id: 'k' }, ...['No', 'Yes', 'Show all'].map(x => E('option', {}, x)))); linked.lastChild.value = S.k || 'No'; linked.lastChild.onchange = e => { S.k = e.target.value; };
    const cls = field('c', 'Classroom ID'); cls.lastChild.value = S.c || ''; cls.lastChild.oninput = e => { S.c = e.target.value; };
    const look = () => { const k = d => d.split('/').reverse().join('-'), at = t => new Date(t + 198e5).toISOString(), when = t => dmy_(at(t).slice(0, 10), at(t).slice(11, 16)); later(() => { S.found = S.listings.filter(l => l.classId === S.c && at(l.testStartTime).slice(0, 10) >= k(S.f) && at(l.testStartTime).slice(0, 10) <= k(S.t) && (S.k !== 'Yes' || l.testId)).map(l => [l.id, l.classId, l.testTitle, 'REGULAR', when(l.testStartTime), String((l.joiningGraceTime - l.testStartTime) / 6e4), when(l.resultDateTime), '-', 's', 'OPEN', 'x', l.testId, 'No', 'No', 'STANDARD']); }); };
    return [box, E('section', {}, E('h2', {}, 'Find test schedules'), cls, day('f', 'From date'), day('t', 'To date'), field('x', 'Test ID'), field('l', 'Listing ID'), linked, B('Search', look)),
      E('section', {}, E('h2', {}, 'Test details'), B('Download', () => {}), ...table(['Listing ID', 'Classroom IDs', 'Test title', 'Test type', 'Test start date time', 'Joining grace time (mins)', 'Result date time', 'Test share time', 'Subjects', 'Syllabus type', 'Syllabus', 'Test ID', 'Test cancelled?', 'Jumbling allowed?', 'Exam integrity rules?'], S.found || [], true), B('Previous', () => {}, true), B('Next', () => {}, true))];
  };
  const other = () => {
    const ok = S.step === 2, from = S.page * V.size, part = S.rows.slice(from, from + V.size);
    const confirm = () => { S.confirms++; S.notice = ''; later(() => { if (V.failConfirm) { save(S.rows.slice(0, 1)); S.notice = 'Failed to confirm changes. Some of them may be saved: search the list for them before you upload the file again.'; } else { save(S.rows); S.step = 0; S.file = null; S.notice = 'Changes confirmed successfully!'; } }); };
    return [E(V.old ? 'div' : 'h2', {}, ok ? V.review : 'Validation results'), E('p', {}, ok ? 'Please review the changes below before confirming. These changes will be applied to the tests.' : ''), ...table(['Row', V.classes, 'Test title', ok ? V.log : 'Errors'], part.map((r, i) => [String(from + i + 1), r.cls, r.title, ok ? r.log : r.errors]), !V.old),
      E('span', {}, `${from + 1}-${from + part.length} of ${S.rows.length} items`), B('Previous', () => { S.page--; draw(); }, !S.page), B('Next', () => { S.page++; draw(); }, from + V.size >= S.rows.length),
      E('div', {}, B('Back', () => { S.step = 0; S.notice = ''; draw(); }, S.busy), B(ok ? V.confirm : 'Confirm changes', confirm, !ok || S.busy))];
  };
  app.replaceChildren(E('h1', {}, 'Bulk test scheduling at classroom level'), E('ol', {}, ...['Bulk upload', 'Validate upload', 'Confirm changes'].map(x => E('li', {}, x))), ...(S.notice ? [E('div', { className: 'note' }, S.notice)] : []), ...(S.step ? other() : first()), ...(V.help === 'all' || V.help && !S.step ? [help()] : []));
}
