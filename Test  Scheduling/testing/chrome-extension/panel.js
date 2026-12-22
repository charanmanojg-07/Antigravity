// The TESTING panel on the V-Tools bulk scheduling page: check V-Tools, make the CSV, cross-check it, then upload.
// It uploads only after two clicks by the owner, and never while another automation is set to upload.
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
  </style><section aria-live="polite"></section><button>TESTING: check tests</button>`;
  const box = root.querySelector('section'), btn = root.querySelector('button');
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
  const run = f => async () => { btn.disabled = true; try { await f(); } catch (e) { box.append(el('p', e.message, 'stop')); } finally { btn.disabled = false; box.scrollTop = 0; } };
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
        out.push(choice === NOBODY ? button(`Step 4: send ${todo.length} row(s) to the V-Tools review page`, () => review(csv))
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
    box.replaceChildren(el('p', `Step 4 done: the review page shows exactly our ${todo.length} new test(s). Nothing is changed yet.`, 'ok'), ...todo.map(j => el('p', `${j.p.title}, ${j.p.cls}, ${show(j.p.start)}`)),
      button(`Step 5: confirm ${todo.length} test(s) in V-Tools`, async () => { await again(); await finish(todo, await pressConfirm()); }));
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
    box.replaceChildren(el('p', good ? `Done: ${jobs.length} test(s) scheduled and checked. Tell Claude, so the Listing IDs go into the Test Log.`
      : (said ? 'V-Tools said confirmed, but' : 'V-Tools gave no success message, and') + ' not every test is right yet. Do not upload again. Show this to Claude.', good ? 'ok' : 'stop'), listTable(jobs));
  }
  btn.onclick = run(check);
  document.body.append(host);
})();
