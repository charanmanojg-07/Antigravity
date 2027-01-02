// The cases: each loads the imitated page again with something changed, presses "Test schedule" like the owner, answers the questions, and looks at what the server got.
// say = answers to the questions, in their order: the text of a button, { typed }, or { show: f } = click on the page. yes = the answer to the approval.
const swap = (i, f) => c => { f(c[i]); return c; }, done2 = r => r.confirms === 1 && r.saved === 2 && r.ids === 2 && /2 scheduled now/.test(r.end);
const hand = () => { save(server(makeCsv(readPlanRows())).rows || []); }, readPlanRows = () => PLAN().map(r => ({ p: { raw: r, title: r[5] }, d: {} }));
// A listing that V-Tools made before, without a Test ID and with another time
const ready = () => { const t = ms(dmy_(day_, '18:00')); S.listings.push({ id: HEX_(0, 'c'), classId: HEX_(0, 'a'), testTitle: 'RT-1', testId: '', testStartTime: t, joiningGraceTime: t + 180 * 6e4, resultDateTime: t + 3 * 864e5, isTestCancelled: false, entityState: 'ACTIVE' }); };
const CASES = {
  'new page': { ok: r => done2(r) && !r.memory && r.csvHead === 16 && r.first && !r.file },
  'a ready-made listing gets the name of the test paper': { before: ready, ok: r => done2(r) && S.listings[0].testTitle === '11-RT-1-JEE-Mains' && /RT-1 to 11-RT-1-JEE-Mains/.test(r.seen) && !/another exam/.test(r.seen) },
  'the test paper is another exam: told before the approval': { before: ready, v: { paper: '11-RT-2-JEE-Mains' }, yes: false, ok: r => !r.confirms && r.first && /linked test paper is "11-RT-2-JEE-Mains"\. This looks like another exam than RT-1/.test(r.seen) },
  'the help text names the other steps, on every page': { v: { help: 'all' }, ok: r => done2(r) && !r.memory },
  'the help text has them as headings': { v: { help: 'all', helpTag: 'h3' }, ok: done2 },
  'errors in the file, with the help text': { v: { help: 'all', helpTag: 'h3', refuse: () => ['Invalid Test Id'] }, noYes: true, ok: r => !r.confirms && r.uploads === 1 && r.first && /Invalid Test Id/.test(r.end) },
  'old page': { v: { old: true, help: '', review: 'Confirmation - Review Changes' }, ok: r => done2(r) && !r.memory },
  'Upload has another name': { v: { upload: 'Submit file' }, ok: r => done2(r) && /Submit file/.test(r.memory) },
  'two unknown buttons: question': { v: { upload: 'Send', buttons: [['Preview']] }, say: ['Send'], ok: r => done2(r) && !r.wrong && /"?Send/.test(r.memory) },
  'Upload is there twice: shown on the page': { v: { buttons: [['Upload']] }, say: [{ show: () => [...document.querySelectorAll('main button')].find(b => b.textContent === 'Upload') }], ok: r => r.uploads <= 1 && !r.wrong },
  'Confirm changes has another name: question': { v: { confirm: 'Approve all' }, say: ['Approve all'], ok: done2 },
  'Confirm changes has another name, nobody knows it: by hand, not now': { v: { confirm: 'Approve all' }, say: ['Stop', 'Not now'], noYes: true, ok: r => !r.confirms && !r.saved && r.first && /cannot find the Confirm/.test(r.end) },
  'review heading has another name': { v: { review: 'Check your file' }, say: ['Check your file'], ok: done2 },
  'review page with other words everywhere': { v: { review: 'Check your file', log: 'What is new', classes: 'Batch IDs' }, say: ['Check your file', 'Batch IDs', 'What is new'], ok: done2 },
  'template: a new column with a star': { v: { template: c => c.concat([['Centre Code*', 'code of the centre']]) }, say: [{ typed: 'ADB' }], ok: r => done2(r) && S.csv.split('\n')[2].endsWith(',ADB') },
  'template: other order': { v: { template: c => c.slice().reverse() }, ok: r => done2(r) && !r.memory },
  'template: a heading has another name': { v: { template: swap(2, x => { x[0] = 'Name of the Test*'; }) }, say: ['It is the old column Test Title*'], ok: done2 },
  'template: a needed column is gone: by hand': { v: { template: c => c.filter(x => x[0] !== 'Test Id') }, say: [{ before: () => { V.template = null; hand(); }, press: 'I have uploaded it' }], noYes: true, ok: r => !r.confirms && !r.uploads && r.saved === 2 && r.ids === 2 && /2 scheduled now/.test(r.end) },
  'no place for the file: by hand, not now': { v: { noFile: true }, say: ['Not now'], noYes: true, ok: r => !r.uploads && !r.saved && /place for the CSV/.test(r.end) },
  'V-Tools refuses the upload': { v: { failUpload: true }, say: ['Not now'], noYes: true, ok: r => r.uploads === 1 && !r.saved && /Failed to upload data/.test(r.end) },
  'the owner says No': { yes: false, ok: r => r.uploads === 1 && !r.confirms && !r.saved && r.first && !r.file && /said No/.test(r.mini) },
  'another time on the review page': { v: { wrongTime: true }, noYes: true, ok: r => !r.confirms && r.first && !r.file && /not as expected/.test(r.end) },
  'errors in the file': { v: { refuse: () => ['Invalid Test Id'] }, noYes: true, ok: r => !r.confirms && r.uploads === 1 && r.first && /Invalid Test Id/.test(r.end) },
  'Biology is Botany and Zoology': { v: { subjects: 'Chemistry,Physics,Biology', refuse: r => /Biology/.test(r.subjects) ? ['Test subject and Upload subject are different'] : [] }, ok: r => done2(r) && r.uploads === 2 },
  '23 tests, three pages': { v: { tests: 23 }, ok: r => r.confirms === 1 && r.saved === 23 && r.ids === 23 },
  '130 tests, two files': { v: { tests: 130 }, ok: r => r.confirms === 2 && r.uploads === 2 && r.saved === 130 && r.ids === 130 && /130 scheduled now/.test(r.end) },
  'Confirm fails: never again': { v: { failConfirm: true }, ok: r => r.confirms === 1 && r.uploads === 1 && r.saved === 1 && /Some of them may be saved/.test(r.end) && /Do not upload again/.test(r.end) },
  'a heading of the test sheet has another name': { v: { need: { tab: 'T', name: 'Test Name', heads: ['Month', 'Name of Paper'] } }, say: ['Name of Paper'], ok: r => done2(r) && /Sheet column.*Name of Paper/.test(r.memory) },
  'the memory cannot be used': { v: { noMemory: true, upload: 'Submit file' }, ok: done2 },
  'Test sample: every step, never confirms': { press: 'practice', before: hand, ok: r => r.uploads === 1 && !r.confirms && r.saved === 2 && r.first && !r.file && /2 scheduled\. In a real upload your Yes presses Confirm changes/.test(r.end) && (r.end.match(/already scheduled, no upload needed/g) || []).length === 2 },
  'Test sample: nothing is scheduled yet': { press: 'practice', noYes: true, ok: r => !r.uploads && !r.saved && /2 not scheduled yet/.test(r.end) },
  'daily look: nothing new, no message': { watch: true, ok: r => !r.said && !r.uploads },
  'daily look: one message about what is new': { watch: true, v: { template: c => c.concat([['Exam Mode', 'ONLINE/OFFLINE']]) }, ok: r => r.saidCount === 1 && /Exam Mode/.test(r.said) && !r.uploads && !r.memory }
};
const params = new URLSearchParams(location.search), names = Object.keys(CASES), at = params.has('all') ? Number(params.get('all') || 0) : names.indexOf(params.get('case')), CASE = CASES[names[at]], results = at ? JSON.parse(sessionStorage.results || '{}') : {};
if (CASE) {
  Object.assign(V, CASE.v);
  if (CASE.watch) { const real = Date.now, t0 = real(); Date.now = () => real() + (real() - t0 > 500 ? 70000 : 0); const si = window.setInterval; window.setInterval = (f, t) => si(f, t === 30000 ? 400 : t); if (new Date(real() + 198e5).getUTCDay() === 0) Date.now = () => real() + 864e5 + (real() - t0 > 500 ? 70000 : 0); }
  draw();
  window.addEventListener('load', () => setTimeout(async () => {
    const t = ms_ => new Promise(r => setTimeout(r, ms_)), root = () => document.getElementById('adb-testing').shadowRoot, box = () => root().querySelector('section'), button = text => [...root().querySelectorAll('section button')].find(b => b.textContent === text && !b.disabled);
    const wait_ = async (f, ms_ = 60000) => { for (const end = performance.now() + ms_; performance.now() < end; await t(60)) { const x = f(); if (x) return x; } throw new Error('waited too long: ' + box().innerText.slice(0, 500)); };
    let error = '', asked = [], seen = '';
    try {
      if (CASE.watch) await t(4000);
      else {
        root().querySelector('#logo').click(); await t(50); CASE.before?.(); root().querySelector('#' + (CASE.press || 'schedule')).click(); (await wait_(() => button('Start'))).click();
        const say = (CASE.say || []).slice(); let over = false;
        const ended = () => !/is processing/.test(root().querySelector('#mini span').textContent);
        for (const end = performance.now() + 120000; !over; await t(60)) {
          if (performance.now() > end) throw new Error('waited too long: ' + box().innerText.slice(-700));
          const q = box().querySelector('.choice'), yes = button(CASE.yes === false ? 'No, stop' : CASE.press ? 'Yes, approve' : 'Yes, approve and confirm');
          if (q) {
            const a = say.shift(); asked.push(q.innerText.split('\n')[0]);
            if (!a) throw new Error('a question that was not expected: ' + q.innerText);
            if (a.typed) { q.querySelector('input').value = a.typed; button('Use this').click(); }
            else if (a.show) { button('Show me on the page').click(); a.show().disabled = false; a.show().click(); }
            else { a.before?.(); const b = button(a.press || a); if (!b) throw new Error('no button ' + (a.press || a) + ' in: ' + q.innerText); b.click(); }
            await wait_(() => !q.isConnected);
          } else if (yes) { if (CASE.noYes) throw new Error('asked for approval'); asked.push('approval'); seen = box().innerText; yes.click(); await wait_(() => !yes.isConnected); }
          else if (button('Confirm')) { button('Confirm').click(); await t(100); }
          else over = ended();
        }
        if (say.length) throw new Error('not asked: ' + JSON.stringify(say));
      }
    } catch (e) { error = e.message; }
    const r = { seen, uploads: S.uploads, confirms: S.confirms, saved: S.listings.length, ids: LOG.length, memory: MEM.map(m => m.join(' | ')).join('\n'), wrong: S.wrongPress || 0, csvHead: S.csv ? parseCsv(S.csv)[0].length : 0, first: S.step === 0, file: !!S.file, said: SAID.join('\n'), saidCount: SAID.length, mini: root().querySelector('#mini').textContent, end: box().innerText + '\n' + root().querySelector('#mini').textContent, asked };
    let good = false; try { good = !error && !!CASE.ok(r); } catch (e) { error = e.message; }
    results[names[at]] = good ? 'ok' : { error, ...r, end: r.end.slice(0, 1500) };
    sessionStorage.results = JSON.stringify(results);
    if (params.has('all') && at + 1 < names.length) location.search = '?all=' + (at + 1);
    else { const bad = Object.entries(results).filter(([, x]) => x !== 'ok'); document.title = 'FINISHED'; document.getElementById('out').textContent = `${Object.keys(results).length - bad.length} of ${Object.keys(results).length} cases are right\n` + JSON.stringify(bad, null, 1); }
  }, 100));
} else draw();
