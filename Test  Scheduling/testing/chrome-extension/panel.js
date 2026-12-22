// The TESTING panel on the V-Tools bulk scheduling page: check V-Tools, make the CSV, cross-check it, then upload.
// It asks the owner to approve at Confirm changes, until the owner says it works properly (22-Dec-2026). Never while another automation is set to upload, and it stops on anything unexpected.
(() => {
  if (window.top !== window || !location.pathname.includes('classroom-bulk-test-scheduling') || document.getElementById('adb-testing')) return;

  const host = document.createElement('div');
  host.id = 'adb-testing';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;right:16px;bottom:16px;z-index:99999;font:14px/1.45 system-ui,sans-serif;color:#1f2933} :host(.left){right:auto;left:16px}
    button{font:600 14px system-ui,sans-serif;padding:10px 14px;border:0;border-radius:8px;background:#8a5300;color:#fff;cursor:pointer}
    button:disabled{opacity:.6;cursor:default} button:focus-visible{outline:3px solid #1a73e8;outline-offset:2px}
    section{box-sizing:border-box;width:min(860px,calc(100vw - 48px));max-height:70vh;overflow:auto;background:#fff;border:2px solid #f4b400;border-radius:10px;padding:14px;margin-bottom:10px;box-shadow:0 6px 24px #0003}
    section:empty{display:none} p{margin:0 0 10px} table{border-collapse:collapse;width:100%}
    th,td{text-align:left;vertical-align:top;padding:6px 8px;border-top:1px solid #dde3e8} th{border:0;color:#52606d;font-weight:600} td:first-child{white-space:nowrap}
    .ok{color:#0b6b3a;font-weight:600} .stop{color:#b3261e;font-weight:600} .do{color:#8a5300;font-weight:600} small{display:block;color:#52606d;overflow-wrap:anywhere} a{color:#1a56b0}
    section.live{width:min(380px,calc(100vw - 48px))} .live ol{margin:0 0 10px;padding-left:20px} .live li{color:#7b8794;margin-bottom:4px} .live li.now{color:#8a5300;font-weight:600} .live li.ok{color:#0b6b3a} .live li.stop{color:#b3261e} .live li.do{color:#8a5300} .live ul{margin:4px 0 6px;padding-left:16px;font-weight:400;font-size:13px} .plain{background:#fff;color:#8a5300;box-shadow:inset 0 0 0 1px #8a5300}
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
  const run = f => async () => { box.className = host.className = ''; main.forEach(b => b.disabled = true); try { await f(); } catch (e) { box.append(el('p', e.message, 'stop')); } finally { main.forEach(b => b.disabled = false); box.scrollTop = 0; } };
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
  // "Test (sample)": works the V-Tools page live, slowly enough to watch. The tests come from the tab TESTING - Sample and are real, most of them over.
  // V-Tools refuses a test whose date has passed, so the upload part takes a real test that is already scheduled. It never confirms.
  async function practice() {
    let stopped = false, marked;
    const steps = el('ol'), line = el('p', '', 'do'), stopButton = el('button', 'Stop', 'plain'), foot = el('p');
    const unmark = () => { if (marked) marked.style.outline = marked.style.scrollMarginTop = ''; marked = null; };
    const point = async (e, text, ms = 1300) => {
      if (stopped) throw new Error('Stopped. Nothing was changed in V-Tools.');
      line.textContent = text;
      unmark();
      if (e) { marked = e; e.style.outline = '4px solid #f4b400'; e.style.scrollMarginTop = '30vh'; e.scrollIntoView({ block: 'start', inline: 'center' }); } // the top of it: rows with a long syllabus are taller than the screen
      await new Promise(r => setTimeout(r, ms));
    };
    const step = text => { const li = el('li', text, 'now'); steps.append(li); box.scrollTop = box.scrollHeight; return (cls, more) => { li.className = cls; if (more) li.textContent = text + ': ' + more; }; };
    stopButton.onclick = () => { stopped = true; line.textContent = 'Stopping...'; };
    foot.append(stopButton);
    box.className = 'live';
    box.replaceChildren(el('p', 'TEST. Watch the page. Nothing will be confirmed.', 'do'), steps, line, foot);
    try {
      let done = step('Read the sheet');
      await point(null, 'Reading the tab TESTING - Sample');
      const tests = readPlan(await ask('sample'), 'TESTING - Sample');
      if (!tests.length) throw new Error('There are no tests in the tab TESTING - Sample.');
      done('ok', tests.length + ' tests');
      done = step('Make the CSV');
      await point(null, 'Putting the tests into the CSV');
      makeCsv(tests.map(p => ({ p, d: {} })));
      done('ok', 'ready, not uploaded yet');
      const count = { scheduled: 0, 'not scheduled yet': 0, 'need a look': 0 };
      for (const p of tests) {
        done = step(p.title);
        const list = el('ul'), quick = (e, text) => point(e, text, 700), none = 'No test was found, so I could not check ';
        steps.lastChild.append(list);
        const check = text => { const li = el('li', text, 'now'); list.append(li); box.scrollTop = box.scrollHeight; return (cls, answer) => { li.className = cls; li.textContent = text + ' ' + answer; }; };
        // Every check fills in the Classroom ID and the dates and presses Search itself.
        const look = async (want, show) => { const rows = await searchOnPage(p.classId, keyOf(p.start - 7 * DAY), keyOf(p.start + 7 * DAY), want, show); return { rows, d: decide(p, rows, tests) }; };

        let say = check('Check 1: is there a Listing ID?');
        const { d, rows } = await look('Show All', point);
        for (const l of d.seen) await point(l.tr.cells[0], 'Listing ID found: ' + l.id, 1800);
        if (!d.seen.length) await point(document.querySelector('.search-results h3'), `V-Tools shows ${rows.length} test(s) of this class in these dates. None of them is ${p.title}.`, 3000);
        say(d.seen.length ? 'ok' : 'stop', d.seen.length ? 'Yes' : 'No, no test found');

        say = check('Check 2: is it cancelled?');
        const second = (await look('Show All', quick)).d;
        for (const l of second.seen) await point(l.tr.cells[12], l.isTestCancelled ? `Listing ${l.id} is cancelled, so it is not used` : 'Cancelled? No', 1800);
        if (!second.seen.length) await point(null, none + 'if it is cancelled.', 3000);
        say(second.id ? 'ok' : 'stop', second.id ? 'No' : second.seen.length ? second.why : none + 'this');

        say = check('Check 3: is a test linked?');
        const linked = second.id && (await look('Yes', quick)).rows.find(l => l.id === second.id);
        if (linked) await point(linked.tr.cells[11], linked.testId === p.testId ? 'Our Test ID is linked' : 'Another Test ID is linked', 1800);
        else await point(null, second.id ? 'No test is linked to this Listing ID.' : none + 'if a test is linked.', 2500);
        say(linked && linked.testId === p.testId ? 'ok' : 'stop', linked ? linked.testId === p.testId ? 'Yes, ours' : 'Yes, but another one' : second.id ? 'No' : none + 'this');

        say = check('Check 4: are the date and time the same?');
        const same = second.act === 'Already scheduled';
        if (linked) { await point(linked.tr.cells[4], same ? 'Start, late joining and result are the same as in the sheet' : second.why, 2200); say(same ? 'ok' : 'stop', same ? 'Yes' : second.why); }
        else { await point(null, none + 'the date and time.', 2000); say('stop', none + 'this'); }

        const fresh = /^Would add/.test(second.act);
        count[same ? 'scheduled' : fresh ? 'not scheduled yet' : 'need a look']++;
        await point(null, same ? 'Already scheduled. No upload needed.' : fresh ? 'Not scheduled yet. It needs an upload.' : second.act, 1800);
        done(same ? 'ok' : fresh ? 'do' : 'stop', same ? 'already scheduled, no upload needed' : fresh ? (second.seen.length ? 'only a cancelled listing' : 'no test found in V-Tools') + ', so it needs an upload' : `${second.act}. ${second.why}`);
      }
      const total = Object.entries(count).filter(([, n]) => n).map(([what, n]) => n + ' ' + what).join(', ') + '.';

      done = step('Upload the CSV');
      const plan = readPlan(await ask('plan')), held = await search(plan);
      const job = plan.map(p => ({ p, d: decide(p, held[p.classId] || [], plan) })).find(j => j.d.act === 'Already scheduled' && j.p.start > Date.now());
      if (!job) { done('do', 'not tested'); unmark(); foot.remove(); line.textContent = `${total} V-Tools refuses old dates, so the upload part needs a test that is already scheduled and has not started. There is none now.`; return; }
      const name = `${job.p.title} (${show(job.p.start)})`, same = async () => JSON.stringify((await search([job.p]))[job.p.classId]), before = await same();
      await point(document.querySelector('.bulk-upload-container .upload-section'), `V-Tools refuses old dates, so this uses ${name}, which is already scheduled`, 3500);
      const rows = await sendToReview(makeCsv([job]), 'SAMPLE_TEST_do_not_confirm.csv', point);
      done('ok', name);
      done = step('Review page');
      const { bad } = checkReview(rows, [job]), confirm = pageButton('.confirm-changes-container', 'Confirm changes');
      if (bad.length || !confirm) throw new Error('The review page is not as expected: ' + (bad.join('. ') || 'no Confirm changes button'));
      host.className = 'left'; // off the Confirm changes button
      await point(confirm, 'Confirm changes is ready');
      done('ok', 'Confirm changes is ready');
      done = step('Your approval');
      line.textContent = 'Do you approve this upload? Please answer here, not on the page.';
      const answer = await new Promise(r => {
        const b = (text, v, cls) => { const x = el('button', text, cls); x.onclick = () => r(v); return x; };
        foot.replaceChildren(b('Yes, approve', true), ' ', b('No, stop', false, 'plain'));
        box.scrollTop = box.scrollHeight;
      });
      foot.replaceChildren();
      host.className = '';
      unmark();
      if (!await leaveReview()) throw new Error('Could not leave the review page. Do not confirm. Refresh the page.');
      if (await same() !== before) throw new Error(`${job.p.title} changed in V-Tools during the test. Show this to Claude.`);
      done('ok', answer ? 'Yes' : 'No');
      line.className = 'ok';
      line.textContent = `Test finished. ${total} ${answer ? 'In a real upload your Yes presses Confirm changes. This is a test, so I went back instead.' : 'You said No, so I went back.'} Nothing was changed.`;
    } catch (e) {
      unmark(); foot.remove(); line.remove(); host.className = '';
      const now = steps.querySelector('.now'); if (now) now.className = 'stop';
      if (document.querySelector('.confirm-changes-container, .validate-upload-container') && !await leaveReview()) e.message += ' The review page is still open: do not confirm, refresh the page.';
      throw e;
    }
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
