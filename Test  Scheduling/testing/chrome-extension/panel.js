// The TESTING panel on the V-Tools bulk scheduling page. It searches listings exactly as the page's own
// Search button does. It can make a checked CSV, but has no code that uploads, confirms or cancels anything.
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
  async function check() {
    btn.disabled = true; box.replaceChildren(el('p', 'Step 1: checking V-Tools for every planned test...'));
    try {
      const got = await chrome.runtime.sendMessage('plan');
      if (!got || got.error) throw new Error(got ? got.error : 'The extension did not answer. Reload this page.');
      const plan = readPlan(got.csv);
      if (!plan.length) { box.replaceChildren(el('p', 'No tests in the TESTING plan for the next 7 days.')); return; }

      // 1. V-Tools first
      const found = await search(plan), jobs = plan.map(p => ({ p, d: decide(p, found[p.classId] || [], plan) }));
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

      // 2. the CSV, 3. cross-check it against a new search
      const out = [el('p', 'TESTING: nothing was uploaded.'), el('p', `Step 1 done: ${plan.length} tests checked in V-Tools.`, 'ok')];
      const todo = jobs.filter(j => toUpload(j.p, j.d));
      if (!todo.length) out.push(el('p', 'Step 2: no CSV needed. No test 1-2 days ahead is waiting for an upload.', 'ok'));
      else {
        const csv = makeCsv(todo), bad = crossCheck(csv, plan, await search(plan));
        out.push(el('p', `Step 2 done: CSV made with ${todo.length} row(s), ${todo.filter(j => j.d.id).length} with an existing Listing ID.`, 'ok'));
        if (bad.length) out.push(el('p', 'Step 3: cross-check failed, so there is no file. ' + bad.join('. '), 'stop'));
        else {
          const days = todo.map(j => j.p.date).sort(), dmy = k => k.split('-').reverse().join('-'), a = el('a', 'Download the checked CSV');
          a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
          a.download = `TESTING_VLC_Classroom_${dmy(days[0])}_to_${dmy(days.at(-1))}_${dmy(keyOf(Date.now()))}.csv`;
          const p = el('p', 'Step 3 done: every row matches the planner and V-Tools. ', 'ok'); p.append(a); out.push(p);
        }
      }
      box.replaceChildren(...out, table);
    } catch (e) { box.replaceChildren(el('p', e.message, 'stop')); }
    finally { btn.disabled = false; }
  }
  btn.onclick = check;
  document.body.append(host);
})();
