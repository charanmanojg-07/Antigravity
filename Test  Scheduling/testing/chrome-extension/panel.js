// The TESTING panel on the V-Tools bulk scheduling page. It searches listings exactly as the page's own
// Search button does, and contains no code that uploads, confirms or cancels anything.
(() => {
  if (window.top !== window || !location.pathname.includes('classroom-bulk-test-scheduling') || document.getElementById('adb-testing')) return;

  const host = document.createElement('div');
  host.id = 'adb-testing';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;right:16px;bottom:16px;z-index:99999;font:14px/1.45 system-ui,sans-serif;color:#1f2933}
    button{font:600 14px system-ui,sans-serif;padding:10px 14px;border:0;border-radius:8px;background:#8a5300;color:#fff;cursor:pointer}
    button:disabled{opacity:.6;cursor:default} button:focus-visible{outline:3px solid #1a73e8;outline-offset:2px}
    section{box-sizing:border-box;width:min(760px,calc(100vw - 48px));max-height:70vh;overflow:auto;background:#fff;border:2px solid #f4b400;border-radius:10px;padding:14px;margin-bottom:10px;box-shadow:0 6px 24px #0003}
    section:empty{display:none} p{margin:0 0 10px} table{border-collapse:collapse;width:100%}
    th,td{text-align:left;vertical-align:top;padding:6px 8px;border-top:1px solid #dde3e8} th{border:0;color:#52606d;font-weight:600} td:first-child{white-space:nowrap}
    .ok{color:#0b6b3a;font-weight:600} .stop{color:#b3261e;font-weight:600} .do{color:#8a5300;font-weight:600} small{color:#52606d;overflow-wrap:anywhere}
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

  async function check() {
    btn.disabled = true; box.replaceChildren(el('p', 'Checking the planner and V-Tools...'));
    try {
      const got = await chrome.runtime.sendMessage('plan');
      if (!got || got.error) throw new Error(got ? got.error : 'The extension did not answer. Reload this page.');
      const plan = readPlan(got.csv);
      if (!plan.length) { box.replaceChildren(el('p', 'No tests in the TESTING plan for the next 7 days.')); return; }
      const cache = {}, table = el('table'), head = table.insertRow();
      ['Exam', 'Class', 'Test', 'Result'].forEach(h => head.append(el('th', h)));
      for (const p of plan) {
        const mine = plan.filter(x => x.classId === p.classId && x.start).map(x => x.start);
        if (p.classId && mine.length) cache[p.classId] ??= await listings(p.classId, Math.min(...mine) - 8 * DAY, Math.max(...mine) + 8 * DAY);
        const d = decide(p, cache[p.classId] || []), tr = table.insertRow();
        [p.date, p.cls.replace(/-WD-Adilabad-\(\d+-\d+\)/, ''), p.title].forEach(t => tr.append(el('td', t)));
        const td = el('td'); tr.append(td);
        td.append(el('div', d.act, /^Already/.test(d.act) ? 'ok' : /^Would/.test(d.act) ? 'do' : 'stop'), el('small', [d.id, d.why].filter(Boolean).join(' - ')));
      }
      box.replaceChildren(el('p', 'TESTING: this only shows what would happen. Nothing was uploaded.'), table);
    } catch (e) { box.replaceChildren(el('p', e.message, 'stop')); }
    finally { btn.disabled = false; }
  }
  btn.onclick = check;
  document.body.append(host);
})();
