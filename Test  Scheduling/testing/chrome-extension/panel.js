// The TESTING panel on the V-Tools bulk scheduling page: check V-Tools, make the CSV, cross-check it, then upload.
// It asks the owner to approve at Confirm changes, until the owner says it works properly (22-Dec-2026). Never while another automation is set to upload, and it stops on anything unexpected.
(() => {
  if (window.top !== window || !location.pathname.includes('classroom-bulk-test-scheduling') || document.getElementById('adb-testing')) return;

  const host = document.createElement('div');
  host.id = 'adb-testing';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;right:16px;bottom:16px;z-index:99999;font:14px/1.45 system-ui,sans-serif;color:#1f2933}
    button{font:600 14px system-ui,sans-serif;padding:10px 14px;border:0;border-radius:8px;background:#8a5300;color:#fff;cursor:pointer}
    button:disabled{opacity:.6;cursor:default} button:focus-visible{outline:3px solid #1a73e8;outline-offset:2px}
    section{box-sizing:border-box;width:min(860px,calc(100vw - 48px));max-height:70vh;overflow:auto;background:#fff;border:2px solid #f4b400;border-radius:10px;padding:14px;margin-bottom:10px;box-shadow:0 6px 24px #0003}
    section:empty{display:none} p{margin:0 0 10px} table{border-collapse:collapse;width:100%}
    th,td{text-align:left;vertical-align:top;padding:6px 8px;border-top:1px solid #dde3e8} th{border:0;color:#52606d;font-weight:600} td:first-child{white-space:nowrap}
    .ok{color:#0b6b3a;font-weight:600} .stop{color:#b3261e;font-weight:600} .do{color:#8a5300;font-weight:600} small{display:block;color:#52606d;overflow-wrap:anywhere} a{color:#1a56b0}
    h2{font-size:17px;margin:0 0 8px} .rail{display:flex;flex-wrap:wrap;gap:4px 14px;margin:0 0 14px;padding:0 0 0 18px;font-size:12px;color:#7b8794} .rail li{margin-right:12px} .rail .past{color:#0b6b3a} .rail .now{color:#8a5300;font-weight:700}
    .screen{border:1px solid #9aa5b1;border-radius:6px;padding:12px;margin-bottom:12px;background:#f7f9fa} .fake{display:inline-block;padding:6px 14px;border:1px solid #9aa5b1;border-radius:4px;background:#fff} .fake.on{background:#1677ff;color:#fff;border-color:#1677ff;outline:3px solid #f4b400;outline-offset:2px} .plain{background:#fff;color:#8a5300;box-shadow:inset 0 0 0 1px #8a5300}
    .grid{overflow-x:auto;margin-bottom:12px;font-size:12px} .grid td:first-child{white-space:normal;min-width:110px} .grid td:nth-child(10){min-width:240px}
  </style><section aria-live="polite"></section><button id="check">TESTING: check tests</button> <button id="practice">Test (sample)</button> <button id="systems">Check all systems</button>`;
  const box = root.querySelector('section'), main = [...root.querySelectorAll('button')];
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

  async function listings(classId, from, to) {
    const all = [];
    for (;;) {
      const r = await fetch('https://lms.vedantu.com/lms/cmds/test-schedule/listWarnings', {
        method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ start: all.length, size: 50, classroomIds: [classId], listingId: '', testId: '', testIDLinked: 'SHOW_ALL', startTime: from, endTime: to, contextType: 'CLASSROOM' }) });
      const j = r.ok ? await r.json() : null;
      if (!j || !Array.isArray(j.cmdsTestSchedules)) throw new Error('V-Tools did not answer. Sign in with "Continue with Google", reopen this page and try again.');
      all.push(...j.cmdsTestSchedules);
      if (!j.cmdsTestSchedules.length || all.length >= j.totalCount) return all;
    }
  }

  // Every listing of the planned classes, 8 days either side: { classId: [listings] }
  async function search(plan) {
    const found = {};
    for (const p of plan) {
      const mine = plan.filter(x => x.classId === p.classId && x.start).map(x => x.start);
      if (p.classId && mine.length) found[p.classId] ??= await listings(p.classId, Math.min(...mine) - 8 * DAY, Math.max(...mine) + 8 * DAY);
    }
    return found;
  }

  const yes = v => v ? 'Yes' : 'No';
  const ask = async what => {
    const got = await chrome.runtime.sendMessage(what);
    if (!got || got.error) throw new Error(got ? got.error : 'The extension did not answer. Reload this page.');
    return got.csv;
  };
  const run = f => async () => { main.forEach(b => b.disabled = true); try { await f(); } catch (e) { box.append(el('p', e.message, 'stop')); } finally { main.forEach(b => b.disabled = false); box.scrollTop = 0; } };
  const button = (text, f) => { const b = el('button', text); b.onclick = () => { b.remove(); run(f)(); }; return b; };

  // Planner + V-Tools -> what to do -> CSV -> cross-check with a second search
  async function prepare() {
    const plan = readPlan(await ask('plan')), found = await search(plan);
    const jobs = plan.map(p => ({ p, d: decide(p, found[p.classId] || [], plan) })), todo = jobs.filter(j => toUpload(j.p, j.d));
    const csv = todo.length ? makeCsv(todo) : '';
    return { plan, jobs, todo, csv, bad: todo.length ? crossCheck(csv, plan, await search(plan)) : [] };
  }
  const fileName = todo => {
    const days = todo.map(j => j.p.date).sort(), dmy = k => k.split('-').reverse().join('-');
    return `TESTING_VLC_Classroom_${dmy(days[0])}_to_${dmy(days.at(-1))}_${dmy(keyOf(Date.now()))}.csv`;
  };
  function listTable(jobs) {
    const table = el('table'), head = table.insertRow();
    ['Exam', 'Class', 'Test', 'In V-Tools now', 'Result'].forEach(h => head.append(el('th', h)));
    for (const { p, d } of jobs) {
      const tr = table.insertRow(), now = el('td'), res = el('td');
      [p.date, p.cls.replace(/-WD-Adilabad-\(\d+-\d+\)/, ''), p.title].forEach(t => tr.append(el('td', t)));
      for (const l of d.seen) now.append(el('small', `Listing ${l.id}: linked ${yes(l.testId)}, cancelled ${yes(l.isTestCancelled)}, ${show(l.testStartTime)}`));
      if (!d.seen.length) now.append(el('small', 'No listing'));
      const later = /^Would/.test(d.act) && !inWindow(p) ? ' Goes into the CSV 1-2 days before the exam.' : '';
      res.append(el('div', d.act, /^Already sch/.test(d.act) ? 'ok' : /^Would/.test(d.act) ? 'do' : 'stop'), el('small', d.why + '.' + later));
      tr.append(now, res);
    }
    return table;
  }

  async function check() {
    box.replaceChildren(el('p', 'Step 1: checking V-Tools for every planned test...'));
    const { plan, jobs, todo, csv, bad } = await prepare();
    if (!plan.length) return box.replaceChildren(el('p', 'No tests in the TESTING plan for the next 7 days.'));
    const out = [el('p', `Step 1 done: ${plan.length} tests checked in V-Tools.`, 'ok')];
    if (!todo.length) out.push(el('p', 'Step 2: no CSV needed. No test 1-2 days ahead is waiting for an upload.', 'ok'));
    else {
      out.push(el('p', `Step 2 done: CSV made with ${todo.length} row(s), ${todo.filter(j => j.d.id).length} with an existing Listing ID.`, 'ok'));
      if (bad.length) out.push(el('p', 'Step 3: cross-check failed, so there is no file. ' + bad.join('. '), 'stop'));
      else {
        const a = el('a', 'Download the checked CSV'), p = el('p', 'Step 3 done: every row matches the planner and V-Tools. ', 'ok');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = fileName(todo); p.append(a); out.push(p);
        const choice = readChoice(await ask('choice'));
        out.push(choice === NOBODY ? button(`Step 4: upload ${todo.length} test(s) to the review page`, () => review(csv))
          : el('p', `Step 4, upload: off, so that no test goes up twice. ${choice ? `"${choice}" is set to upload the tests` : 'I could not read which automation uploads the tests'}.`, 'stop'));
      }
    }
    box.replaceChildren(...out, listTable(jobs));
  }

  // Everything is checked again just before sending and just before confirming.
  async function review(before) {
    const again = async () => {
      if (readChoice(await ask('choice')) !== NOBODY) throw new Error('Stopped: another automation is now set to upload the tests.');
      const now = await prepare();
      if (now.bad.length || now.csv !== before) throw new Error('Stopped: the planner or V-Tools changed in the meantime. Refresh the page and check again.');
      return now;
    };
    box.replaceChildren(el('p', 'Step 4: sending the file to the review page...'));
    const { todo } = await again(), { bad, look } = checkReview(await sendToReview(before, fileName(todo)), todo);
    if (bad.length) return box.replaceChildren(el('p', 'Stopped, nothing was changed. The review page is not as expected: ' + bad.join('. ') + '. Refresh the page to leave it.', 'stop'));
    const news = todo.filter(j => !j.d.id).map(j => `New: ${j.p.title}, ${j.p.cls}, ${show(j.p.start)}`);
    box.replaceChildren(el('p', `The review page shows our ${todo.length} test(s) and Confirm changes is ready. Nothing is changed yet.`, 'ok'), ...news.map(l => el('p', l)), ...look.map(l => el('p', 'Changes an existing listing: ' + l)),
      el('p', 'Do you approve this upload?', 'do'),
      button('Yes, approve and confirm', async () => { box.replaceChildren(el('p', 'Checking once more, then confirming...')); await again(); await finish(todo, await pressConfirm()); }), ' ',
      button('No, stop', async () => { const left = await leaveReview(); box.replaceChildren(el('p', 'Stopped. Nothing was changed in V-Tools.' + (left ? '' : ' Refresh the page to leave the review page.'), 'stop')); }));
  }

  async function finish(todo, said) {
    box.replaceChildren(el('p', 'Step 6: checking the result in V-Tools...'));
    let jobs;
    for (let i = 0; i < 5; i++) {
      const found = await search(todo.map(j => j.p));
      jobs = todo.map(({ p }) => ({ p, d: decide(p, found[p.classId] || [], todo.map(j => j.p)) }));
      if (jobs.every(j => j.d.act === 'Already scheduled')) break;
      await new Promise(r => setTimeout(r, 3000));
    }
    const good = jobs.every(j => j.d.act === 'Already scheduled');
    const ids = el('button', 'Copy the Listing IDs');
    ids.onclick = async () => { await navigator.clipboard.writeText(jobs.map(({ p, d }) => [p.date, p.classId, p.cls, p.title, p.testId, d.id].join('\t')).join('\n')); ids.textContent = 'Copied'; };
    box.replaceChildren(el('p', good ? `Done: ${jobs.length} test(s) scheduled and checked. The Listing IDs are below. Tell Claude, so they go into the Test Log.`
      : (said ? 'V-Tools said confirmed, but' : 'V-Tools gave no success message, and') + ' not every test is right yet. Do not upload again. Show this to Claude.', good ? 'ok' : 'stop'), listTable(jobs), ...(good ? [ids] : []));
  }
  function grid(heads, rows) {
    const table = el('table'), top = table.insertRow();
    heads.forEach(h => top.append(el('th', h)));
    rows.forEach(r => { const tr = table.insertRow(); r.forEach(c => tr.append(el('td', ...[].concat(c)))); });
    const wrap = el('div', '', 'grid'); wrap.append(table);
    return wrap;
  }

  // "Test (sample)": a real run shown one step at a time, on the pretend tests of the tab TESTING - Sample.
  // The V-Tools screens are drawn here in the panel. Nothing is sent to V-Tools.
  async function practice() {
    box.replaceChildren(el('p', 'Reading the samples...'));
    const list = readSample(await ask('sample')), plan = list.map(s => s.p), held = {};
    list.forEach(s => (held[s.p.classId] ??= []).push(...s.listings));
    const jobs = list.map(s => ({ ...s, d: decide(s.p, held[s.p.classId], plan) })), todo = jobs.filter(j => toUpload(j.p, j.d));
    if (!todo.length) throw new Error('No sample needs an upload. Change a yellow cell in the tab TESTING - Sample.');
    const csv = makeCsv(todo), bad = crossCheck(csv, plan, held), n = todo.length, clock = t => show(t).slice(6), file = 'SAMPLE_do_not_upload.csv';
    const when = p => p.date.split('-').reverse().join('-') + ', ' + clock(p.start) + ' to ' + clock(p.start + p.grace * 6e4);
    const link = el('a', 'Download the sample CSV'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = file;
    const log = ({ p, d }) => d.id ? `Listing ${d.id} is changed: ${d.why}`
      : `Test ${p.testId} is added. Start time added is: ${show(p.start)}. Joining grace time added is: ${p.grace}. Subjects added are: ${p.raw[10]}. Syllabus type added is: ${p.raw[11]}`;
    const screen = (...x) => { const s = el('div', '', 'screen'); s.append(el('small', 'V-Tools screen (drawing)'), ...x); return s; };
    const live = l => l.filter(x => !x.isTestCancelled), ids = l => l.map(x => x.id).join(', '), one = jobs.filter(j => live(j.listings).length === 1);
    const csvTable = (rows, blank) => grid(CSV_HEAD[0].slice(0, 12), rows.map(r => r.map((c, k) => c || (k ? '' : blank))));
    const fake = (text, on) => el('span', text, on ? 'fake on' : 'fake');

    const steps = [
      ['Read the sheet', 'Your Google Sheet', `Reads the planned tests and their dates. For this practice: ${jobs.length} sample tests from the tab TESTING - Sample, set for tomorrow.`,
        () => [grid(['Sample', 'Test', 'Class', 'Classroom ID', 'Test ID', 'Date and time'], jobs.map(({ name, p }) => [name, p.title, p.cls, p.classId, p.testId, when(p)]))]],
      ['Make the CSV', 'Inside the extension', 'Puts the tests into the CSV layout of V-Tools. It is not uploaded yet: the Listing ID is not known until V-Tools is checked.',
        () => [csvTable(jobs.map(j => [''].concat(j.p.raw.slice(4, 15))), 'not known yet')]],
      ['Check 1: is there a listing?', 'V-Tools, Download the test details, Search', 'Searches the Classroom ID from 7 days before to 7 days after the exam, linked and not linked. Finds our test by its Test ID, then by its name.',
        () => [grid(['Test', 'Classroom ID', 'Listing ID found', 'What it means'], jobs.map(({ p, listings: l }) => [p.title, p.classId, ids(l) || 'none', l.length ? 'Go to check 2' : ['Not scheduled. Upload as new, Listing ID blank.', 'do']]))]],
      ['Check 2: is it cancelled?', 'V-Tools, column Test Cancelled?', 'A cancelled listing is never used again. Two live listings for one test are a duplicate.',
        () => [grid(['Test', 'Listing ID', 'Cancelled?', 'What it means'], jobs.filter(j => j.listings.length).map(({ p, listings: l }) => [p.title, ids(l), l.map(x => yes(x.isTestCancelled)).join(', '),
          !live(l).length ? ['Cancelled. Upload as new, Listing ID blank.', 'do'] : live(l).length > 1 ? ['Two live listings. Stop and ask you.', 'stop'] : 'Live. Go to check 3']))]],
      ['Check 3: is a test linked?', 'V-Tools, columns Test Linked and Test ID', 'A live listing without a test is an empty place made earlier. It gets used.',
        () => [grid(['Test', 'Listing ID', 'Linked?', 'What it means'], one.map(({ p, listings: l }) => [p.title, ids(live(l)), yes(live(l)[0].testId), live(l)[0].testId ? 'Linked. Go to check 4' : ['Empty. Upload with this Listing ID.', 'do']]))]],
      ['Check 4: are the details the same?', 'V-Tools against your sheet', 'Compares the Test ID, date, start time, late joining time and result time.',
        () => [grid(['Test', 'Listing ID', 'In your sheet', 'In V-Tools', 'What it means'], one.filter(j => live(j.listings)[0].testId).map(({ p, d, listings: l }) => [p.title, ids(live(l)), show(p.start), show(live(l)[0].testStartTime),
          /^Already sch/.test(d.act) ? ['All the same. Already scheduled, do not upload.', 'ok'] : ['Different. Upload with the same Listing ID. ' + d.why, 'do']]))]],
      ['Finish the CSV', 'Inside the extension, then V-Tools again', `Fills in the Listing IDs and keeps only the ${n} tests that need an upload. Then it searches V-Tools once more and compares every row. One mistake stops everything.`,
        () => [csvTable(parseCsv(csv).slice(2).map(r => r.slice(0, 12)), 'blank'), bad.length ? el('p', 'Stopped: ' + bad.join('. '), 'stop') : el('p', `All ${n} rows are correct. `, 'ok'), link]],
      ['Upload the CSV', 'V-Tools, Bulk Upload', 'Puts the CSV into V-Tools and presses Upload. V-Tools does not change anything yet.',
        () => [screen(el('p', 'Bulk Upload Test Details'), el('p', 'Chosen file: ' + file), fake('Upload', true)), el('p', 'The extension presses the marked button.')]],
      ['Check the review page', 'V-Tools, Confirmation - Review Changes', 'V-Tools lists what it will change. The extension compares every line with the CSV. Anything unexpected stops it here.',
        () => [screen(el('p', 'Confirmation - Review Changes'), grid(['Row', 'Classroom Ids', 'Test Title', 'Change Log'], todo.map((j, i) => [String(i + 1), j.p.classId, j.p.title, log(j)])), fake('Back'), ' ', fake('Confirm changes', true)),
          el('p', 'All lines are as expected. The next press is Confirm changes. Do you approve this upload?', 'do')]],
      ['Confirm', 'V-Tools, Confirm changes', 'Presses Confirm changes once and waits for the message from V-Tools. Now the tests are scheduled.',
        () => [screen(el('p', 'Changes confirmed successfully!', 'ok')), el('p', 'Practice only: nothing was really confirmed.', 'do')]],
      ['Take the Listing IDs', 'V-Tools, Search again', 'Searches V-Tools again, checks that every test is live and correct, and takes the Listing IDs.',
        () => [grid(['Test', 'Classroom ID', 'Listing ID', 'Live?'], todo.map(({ p, d }, i) => [p.title, p.classId, d.id ? d.id + ' (kept)' : 'e'.repeat(23) + (i + 1) + ' (new)', ['Yes', 'ok']])),
          el('p', `Practice finished. In a real run ${n} tests would now be scheduled. Nothing was sent to V-Tools.`, 'ok')]]];

    const go = i => {
      const [title, where, what, body] = steps[i], rail = el('ol', '', 'rail'), nav = el('p');
      steps.forEach(([t], k) => rail.append(el('li', t, k < i ? 'past' : k === i ? 'now' : '')));
      const press = (text, f) => { const b = el('button', text); b.onclick = f; nav.append(b, ' '); return b; };
      const stop = () => box.replaceChildren(el('p', 'You pressed No, so it stops here. In a real run nothing would change in V-Tools.', 'stop'), again());
      const again = () => { const b = el('button', 'Start the practice again'); b.onclick = run(practice); return b; };
      if (steps[i][0] === 'Check the review page') { press('Yes, approve', () => go(i + 1)); press('No, stop', stop); }
      else if (i === steps.length - 1 || bad.length && title === 'Finish the CSV') nav.append(again());
      else press('Next step', () => go(i + 1));
      if (i) press('Previous', () => go(i - 1)).className = 'plain';
      const facts = el('p'); facts.append(el('b', 'Where: '), where, el('br'), el('b', 'What it does: '), what);
      box.replaceChildren(el('p', 'PRACTICE with sample tests. Nothing goes to V-Tools or to students.', 'do'), rail, el('h2', `Step ${i + 1} of ${steps.length}: ${title}`), facts, ...body(), nav);
      box.scrollTop = 0;
    };
    go(0);
  }

  // Tries every part and says which one works. It goes as far as the V-Tools review page and never confirms.
  async function systems() {
    const table = el('table'), head = table.insertRow(), count = { Working: 0, Problem: 0, 'Not tested': 0 };
    ['Part', 'Result', 'Details'].forEach(h => head.append(el('th', h)));
    box.replaceChildren(el('p', 'Testing all systems. Please do not click on the page until this is finished.'), table);
    const line = (part, result, text) => { count[result]++; const tr = table.insertRow(); tr.append(el('td', part), el('td', result, { Working: 'ok', Problem: 'stop' }[result] || 'do'), el('td', text)); };
    // f returns the details, { skip: reason }, or throws the problem
    const part = async (name, f) => { try { const x = await f(); line(name, x.skip ? 'Not tested' : 'Working', x.skip || x); } catch (e) { line(name, 'Problem', e.message); } };
    let plan, jobs;

    await part('V-Tools sign-in and search', async () => `${(await listings('68ad51fb417c7b3f191ea457', Date.now() - 30 * DAY, Date.now() + 30 * DAY)).length} tests found for Sankalp JEE A, 30 days either side`);
    await part('Planner tab (TESTING - Upload Plan)', async () => { plan = readPlan(await ask('plan')); return `${plan.length} tests in the plan, ${plan.filter(p => p.status === 'Needs fixing').length} need fixing in Test DUMP 2026`; });
    await part('Apps Script (fills the planner tab)', async () => {
      const text = await ask('built'), at = text.match(/Built (\d+)-(\w+)-(\d+) (\d+:\d+)/), rules = text.match(/(\d+) rows identical, (\d+) different/);
      if (!at) throw new Error('No build time in cell C2');
      if (Date.now() - Date.parse(`${at[1]} ${at[2]} ${at[3]} ${at[4]} GMT+0530`) > 2 * DAY) throw new Error(`Last run ${at[0].slice(6)}, more than 2 days ago. Tick B2 in the tab.`);
      if (rules && +rules[2]) throw new Error(rules[0] + ' from the real upload tabs');
      return `Last run ${at[0].slice(6)}` + (rules ? `. Rule check: ${rules[0]}` : '');
    });
    await part('Who uploads (Automation Control)', async () => {
      const c = readChoice(await ask('choice'));
      if (!c) throw new Error('The hidden tab Automation Control cannot be read');
      return c === NOBODY ? `"${c}": this extension may upload` : `"${c}": the upload button here stays off`;
    });
    for (const [name, wrong] of selfTest()) line(name, wrong ? 'Problem' : 'Working', wrong ? 'Wrong answer for: ' + wrong : 'Right answers on a made-up test');
    await part('Planned tests against V-Tools', async () => {
      if (!plan) return { skip: 'Needs the planner tab' };
      const found = await search(plan);
      jobs = plan.map(p => ({ p, d: decide(p, found[p.classId] || [], plan) }));
      const n = re => jobs.filter(j => re.test(j.d.act)).length;
      return `${n(/^Already sch/)} already scheduled, ${n(/^Would/)} to upload, ${n(/^(?!Already sch|Would)/)} need you. Press "TESTING: check tests" for the list.`;
    });
    await part('V-Tools upload, up to Confirm changes', async () => {
      const job = (jobs || []).find(j => j.d.act === 'Already scheduled' && j.p.start > Date.now());
      if (!job) return { skip: 'Needs one planned test that is already scheduled and has not started' };
      const same = async () => JSON.stringify((await search([job.p]))[job.p.classId]), before = await same();
      let bad, ready;
      try {
        const rows = await sendToReview(makeCsv([job]), 'SYSTEM_TEST_do_not_confirm.csv');
        ready = pageButton('.confirm-changes-container', 'Confirm changes');
        bad = checkReview(rows, [job]).bad.concat(rows.flatMap(r => r.lines).filter(x => !/^syllabus is added|^Warning: Exam Integrity Rules\?/.test(x)));
      } finally { if (!await leaveReview()) throw new Error('Could not leave the review page. Do not confirm. Refresh the page.'); }
      if (bad.length) throw new Error('Unexpected on the review page: ' + bad.join('. '));
      if (!ready) throw new Error('Confirm changes did not appear');
      if (await same() !== before) throw new Error(`${job.p.title} changed in V-Tools during the test. Show this to Claude.`);
      return `Sent ${job.p.title} (already scheduled) to the review page. Confirm changes appeared and was not pressed. Nothing changed in V-Tools.`;
    });
    box.firstChild.replaceWith(el('p', count.Problem ? `${count.Problem} part(s) have a problem, ${count.Working} work.` : `All ${count.Working} tested parts work.` + (count['Not tested'] ? ` ${count['Not tested']} not tested.` : ''), count.Problem ? 'stop' : 'ok'));
  }

  root.querySelector('#check').onclick = run(check);
  root.querySelector('#practice').onclick = run(practice);
  root.querySelector('#systems').onclick = run(systems);
  document.body.append(host);
})();
