// The TESTING panel on the V-Tools bulk scheduling page: check V-Tools, make the CSV, cross-check it, then upload.
// One click by the owner uploads and confirms (owner, 22-Dec-2026). Never while another automation is set to upload, and it stops on anything unexpected.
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
        out.push(choice === NOBODY ? button(`Upload and confirm ${todo.length} test(s)`, () => review(csv))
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
    if (look.length) return box.replaceChildren(el('p', 'Nothing is changed yet. These existing listings will be changed. Read them and compare with the review page:', 'do'), ...look.map(l => el('p', l)),
      el('p', 'If they are right, press "Confirm changes" on the V-Tools page yourself. If not, refresh the page. Then press "TESTING: check tests" again.'));
    box.replaceChildren(el('p', `Step 5: the review page shows exactly our ${todo.length} new test(s). Confirming...`));
    await again();
    await finish(todo, await pressConfirm());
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

  // "Test (sample)": the same steps as a real run, on the pretend tests of the tab TESTING - Sample. Nothing is sent to V-Tools.
  async function practice() {
    box.replaceChildren(el('p', 'Reading the samples...'));
    const list = readSample(await ask('sample')), plan = list.map(s => s.p), held = {};
    list.forEach(s => (held[s.p.classId] ??= []).push(...s.listings));
    const jobs = list.map(s => ({ ...s, d: decide(s.p, held[s.p.classId], plan) })), todo = jobs.filter(j => toUpload(j.p, j.d));
    if (!todo.length) throw new Error('No sample needs an upload. Change a yellow cell in the tab TESTING - Sample.');
    const csv = makeCsv(todo), bad = crossCheck(csv, plan, held), clock = t => show(t).slice(6);
    const a = el('a', 'Download the sample CSV'), dl = el('p', `3. The CSV. ${todo.length} of ${jobs.length} samples need an upload. A blank Listing ID means a new test. `, 'ok');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'SAMPLE_do_not_upload.csv'; dl.append(a);
    const p0 = plan[0], out = [
      el('p', 'PRACTICE with sample tests. Nothing here goes to V-Tools or to students.', 'do'),
      el('p', `1. The planner. Read ${jobs.length} samples from the tab TESTING - Sample and set them for tomorrow, ${p0.date.split('-').reverse().join('-')}, ${clock(p0.start)} to ${clock(p0.start + p0.grace * 6e4)}.`, 'ok'),
      el('p', '2. The V-Tools check. Looked at Classroom ID, Listing ID and Cancelled for each sample.', 'ok'),
      grid(['Sample', 'Classroom ID', 'Listing ID', 'Cancelled?', 'What the extension does'], jobs.map(j => [j.name, j.p.classId, j.listings.map(l => l.id).join(', ') || 'none', j.listings.length ? yes(j.listings[0].isTestCancelled) : '-', [j.d.act + '. ' + j.d.why, /^Already sch/.test(j.d.act) ? 'ok' : /^Would/.test(j.d.act) ? 'do' : 'stop']])),
      dl, grid(CSV_HEAD[0].slice(0, 12), parseCsv(csv).slice(2).map(r => r.slice(0, 12).map(c => c || 'blank')))];
    if (bad.length) return box.replaceChildren(...out, el('p', '4. The cross-check found a mistake, so it stops here: ' + bad.join('. '), 'stop'));
    out.push(el('p', '4. The cross-check. Every row matches the planner and V-Tools.', 'ok'), el('p', `5. The review page. V-Tools shows the ${todo.length} changes and waits at Confirm changes. Should I upload?`, 'do'));
    const ask2 = el('p'), end = (...x) => { ask2.replaceChildren(...x); x[0].scrollIntoView({ block: 'nearest' }); };
    const yesB = el('button', 'Yes, upload'), noB = el('button', 'No, stop');
    noB.onclick = () => end(el('span', 'Stopped. In a real run nothing would change in V-Tools.', 'stop'));
    yesB.onclick = () => end(el('span', `6. Confirmed, for practice only: nothing was uploaded. 7. In a real run I now search V-Tools again and take the Listing IDs:`, 'ok'),
      grid(['Test', 'Classroom ID', 'Listing ID'], todo.map(j => [j.p.title, j.p.classId, j.d.id ? j.d.id + ' (kept)' : 'a new ID from V-Tools'])));
    ask2.append(yesB, ' ', noB); box.replaceChildren(...out, ask2);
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
