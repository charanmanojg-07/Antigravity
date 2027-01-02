// The Test Scheduling Planner panel on the V-Tools bulk scheduling page: check V-Tools, make the CSV, cross-check it, then upload.
// It asks the owner to approve at Confirm changes, until the owner says it works properly (22-Dec-2026). Never while another automation is set to upload, and it stops on anything unexpected.
(() => {
  if (window.top !== window || !location.pathname.includes('classroom-bulk-test-scheduling') || document.getElementById('adb-testing')) return;

  const host = document.createElement('div');
  host.id = 'adb-testing';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;right:16px;bottom:16px;z-index:99999;font:14px/1.45 system-ui,sans-serif;color:#1f2933;display:flex;flex-direction:column;align-items:flex-end} :host(.left){right:auto;left:16px;align-items:flex-start}
    button{font:600 14px system-ui,sans-serif;padding:10px 14px;border:0;border-radius:8px;background:#8a5300;color:#fff;cursor:pointer}
    button:disabled{opacity:.6;cursor:default} button:focus-visible{outline:3px solid #1a73e8;outline-offset:2px}
    [hidden],#win:has(section:empty){display:none!important}
    #win{box-sizing:border-box;display:flex;flex-direction:column;width:min(860px,calc(100vw - 48px));max-height:min(70vh,calc(100vh - 100px));background:#fff;border:2px solid #f4b400;border-radius:10px;margin-bottom:10px;box-shadow:0 6px 24px #0003} #win:has(section.live){width:min(380px,calc(100vw - 48px))}
    #win.max,#win.max:has(section.live){width:calc(100vw - 48px);height:calc(100vh - 100px);max-height:none} #win:has(section.ask){width:min(1240px,calc(100vw - 48px));max-height:calc(100vh - 100px)}
    header{display:flex;align-items:center;gap:6px;padding:6px 8px 6px 14px;border-bottom:1px solid #dde3e8;color:#8a5300} header b{flex:1;font-size:13px} header button{width:32px;height:28px;padding:0;background:none;color:#1f2933;font-size:16px} header button:hover{background:#fdf1e6}
    #mini{box-sizing:border-box;width:280px;max-width:calc(100vw - 48px);text-align:left;background:#fff;color:#8a5300;border:2px solid #f4b400;margin-bottom:10px;box-shadow:0 6px 24px #0003} #mini small{font-weight:400;max-height:4.4em;overflow:hidden}
    section{min-height:0;overflow:auto;padding:14px} p{margin:0 0 10px} table{border-collapse:collapse;width:100%}
    th,td{text-align:left;vertical-align:top;padding:6px 8px;border-top:1px solid #dde3e8} th{border:0;color:#52606d;font-weight:600} td:first-child{white-space:nowrap}
    .ok{color:#0b6b3a;font-weight:600} .stop{color:#b3261e;font-weight:600} .do{color:#8a5300;font-weight:600} small{display:block;color:#52606d;overflow-wrap:anywhere} a{color:#1a56b0}
    .back{float:right;padding:6px 12px;margin:0 0 8px 12px} p .back{float:none;padding:10px 14px;margin:0}
    .foot{position:sticky;bottom:-14px;margin:0 -14px -14px;padding:10px 14px;background:#fff;border-top:1px solid #dde3e8} .slot{margin:0 0 12px;padding:10px 12px;border:1px solid #dde3e8;border-radius:8px} .slot label{display:block;font-weight:600;margin-top:8px} .slot input{box-sizing:border-box;display:block;width:150px;height:40px;font:16px system-ui,sans-serif;padding:7px 8px;border:1px solid #9aa5b1;border-radius:8px;margin-top:4px} .choice button{margin:0 0 6px} .choice input{display:inline-block!important;width:220px!important} .slots{display:flex;flex-wrap:wrap;gap:12px} .slots .slot{flex:1 1 260px} .ask h3{font-size:15px;margin:4px 0 8px} .pick{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin-bottom:8px} .pick label,.exams label{display:inline-flex;align-items:center;gap:8px;font-weight:600;min-height:32px;cursor:pointer}
    .ask input[type=checkbox]{width:20px;height:20px;margin:0;accent-color:#8a5300} .ask input:focus-visible{outline:3px solid #1a73e8;outline-offset:2px} .exams{overflow-x:auto;margin-bottom:12px;border:1px solid #dde3e8;border-radius:8px} .exams td{vertical-align:middle} .exams td:nth-child(2){min-width:130px} .exams input[type=time]{box-sizing:border-box;width:130px;height:36px;font:15px system-ui,sans-serif;padding:6px 8px;border:1px solid #9aa5b1;border-radius:8px} .exams .result{display:flex;gap:6px} .exams input[type=date]{box-sizing:border-box;width:140px;height:36px;font:15px system-ui,sans-serif;padding:6px 8px;border:1px solid #9aa5b1;border-radius:8px} .exams small.stop{color:#b3261e} .exams tr.off td{color:#7b8794;background:#f5f7fa} .exams tr.place td{background:#fdf6ec} .exams small{white-space:normal}
    .days{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:10px} .days label{font-weight:600} .days select,.days input{box-sizing:border-box;display:block;height:36px;font:14px system-ui,sans-serif;padding:7px 8px;border:1px solid #9aa5b1;border-radius:8px;margin-top:4px} .report{overflow-x:auto;margin-bottom:10px;border:1px solid #dde3e8;border-radius:8px} .report td:first-child{white-space:normal} ol{margin:0 0 10px;padding-left:20px} li{color:#7b8794;margin-bottom:4px} li.now{color:#8a5300;font-weight:600} li.ok{color:#0b6b3a} li.stop{color:#b3261e} li.do{color:#8a5300} .live ul{margin:4px 0 6px;padding-left:16px;font-weight:400;font-size:13px} .plain{background:#fff;color:#8a5300;box-shadow:inset 0 0 0 1px #8a5300}
    #logo{width:56px;height:56px;padding:0;border-radius:50%;background:#e8622c;font-size:26px;box-shadow:0 4px 14px #0005} #logo img{display:block;width:56px;height:56px;border-radius:50%} 
    nav{width:270px;max-width:calc(100vw - 48px);max-height:calc(100vh - 100px);overflow:auto;box-sizing:border-box;background:#fff;border:1px solid #cbd2d9;border-radius:10px;padding:6px;margin-bottom:10px;box-shadow:0 6px 24px #0003}
    nav b{display:block;padding:6px 10px;font-size:12px;color:#8a5300} nav button{display:block;width:100%;text-align:left;background:none;color:#1f2933} nav button:hover{background:#fdf1e6} nav small{font-weight:400}
  </style><div id="win" hidden><header><b></b><button id="min" aria-label="Minimize" title="Minimize">&#8211;</button><button id="max" aria-label="Maximize" title="Maximize" aria-pressed="false">&#9633;</button></header><section aria-live="polite"></section></div>
  <button id="mini" hidden><span></span><small></small></button>
  <nav id="menu" hidden><b>Test Scheduling Planner</b><button id="check">Check test scheduling<small>Checks every test and makes the CSV. Never uploads</small></button><button id="schedule">Test schedule<small>All steps for the days you choose. Asks before confirming</small></button><button id="auto">Automation<small></small></button><button id="setup">Sheets and centre<small></small></button><button id="telegram">Telegram<small></small></button><button id="practice">Test sample<small>Watch a live test. Nothing is confirmed.</small></button><button id="close">Close</button></nav>
  <button id="logo" aria-label="Test scheduling menu" aria-expanded="false" aria-controls="menu">V</button>`;
  const box = root.querySelector('section'), menu = root.querySelector('nav'), main = [...menu.querySelectorAll('button')], logo = root.querySelector('#logo'), win = root.querySelector('#win'), mini = root.querySelector('#mini');
  // One thing at a time, always in the same place (owner, 23-Dec-2026): 'closed', 'menu', 'box' or 'mini'
  let view = 'closed', busy = false, name = '';
  const see = v => { view = v; menu.hidden = v !== 'menu'; win.hidden = v !== 'box'; mini.hidden = v !== 'mini'; logo.setAttribute('aria-expanded', v === 'menu'); };
  const now = text => { mini.querySelector('span').textContent = name + (busy ? ' is processing...' : ''); mini.querySelector('small').textContent = text; }; // the mini pop-up: what runs, and the step
  const call = title => { name = title; win.querySelector('b').textContent = title; };
  const clear = v => { box.replaceChildren(); box.className = host.className = ''; see(v); };
  const icon = document.querySelector('link[rel*=icon]'); // the Vedantu logo, from V-Tools itself; the letter V stays if it does not load
  if (icon) { const img = new Image(); img.alt = ''; img.onload = () => logo.replaceChildren(img); img.src = icon.href.replace('32x32', '96x96'); }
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

  // Every listing of the planned classes, 8 days either side: { classId: [listings] }. Four classes at a time, because with several centres there can be hundreds.
  async function search(plan, say) {
    const found = {}, times = {};
    for (const p of plan) if (/^[0-9a-f]{24}$/.test(p.classId) && p.start) (times[p.classId] ??= []).push(p.start);
    const ids = Object.keys(times), all = ids.length;
    let done = 0;
    const next = async () => { for (let id; (id = ids.shift());) { found[id] = await listings(id, Math.min(...times[id]) - 8 * DAY, Math.max(...times[id]) + 8 * DAY); say?.(++done, all); } };
    await Promise.all([next(), next(), next(), next()]);
    return found;
  }

  const yes = v => v ? 'Yes' : 'No';
  const ask = async what => {
    const got = await chrome.runtime.sendMessage(what);
    if (!got || got.error) throw new Error(got ? got.error : 'The extension did not answer. Reload this page.');
    return got.csv;
  };
  // After the extension is reloaded or updated, a page that was already open keeps the old copy, which can do nothing any more.
  const cutOff = () => { if (chrome.runtime?.id) return false; busy = false; call('Test Scheduling Planner'); clear('box'); box.append(el('p', 'The planner was updated. Refresh this page (F5) to use it.', 'stop')); return true; };
  // f may return one line: how it ended, for the mini pop-up. A normal end leaves the mini pop-up small, a problem opens the box.
  const run = (f, title) => async () => {
    if (busy || cutOff()) return;
    busy = true;
    call(title);
    now('Starting...');
    box.className = host.className = '';
    see('box');
    main.forEach(b => b.disabled = true);
    let end;
    try { end = await f() || 'Click to open.'; } catch (e) { end = e.message; box.querySelectorAll('li.now').forEach(li => { li.className = 'stop'; }); const top = box.firstElementChild, why = el('p', e.message, 'stop'); if (top) top.after(why); else box.append(why); see('box'); }
    finally { busy = false; main.forEach(b => b.disabled = false); addBack(); box.scrollTop = 0; now(end); }
  };
  // Back: closes what is shown and opens the menu again.
  const backButton = () => { const b = el('button', 'Back', 'plain back'); b.onclick = () => { clear('menu'); root.querySelector('#check').focus(); }; return b; };
  const addBack = () => { box.querySelector('.back')?.remove(); if (box.children.length) box.prepend(backButton()); };
  // Nothing runs from the menu directly: first what it does, with Start and Back (owner, 22-Dec-2026).
  // setup makes extra fields: { row, value }. value() gives what f gets, or a sentence that says what is wrong.
  const startPage = (title, text, f, setup) => async () => {
    if (cutOff()) return;
    const extra = setup && await setup(), wrong = el('p', '', 'stop');
    const start = el('button', 'Start'), foot = el('p');
    start.onclick = () => { const v = extra?.value(); if (typeof v === 'string') wrong.textContent = v; else run(() => f(v), title)(); };
    foot.append(start, ' ', backButton());
    call(title);
    now('Click to open.');
    clear('box');
    box.className = 'live';
    box.replaceChildren(el('p', text), ...(extra ? [extra.row, wrong] : []), foot);
    start.focus();
  };
  // Before "Check test scheduling" and "Test schedule": how many days, or the exact dates (owner, 22-Dec-2026). Each one follows the other. The number of days is remembered.
  async function daysAndDates() {
    const { span } = await chrome.storage.local.get('span'), row = el('div', '', 'days'), key = n => keyOf(Date.now() + n * DAY);
    const field = (text, x) => { const l = el('label', text); l.append(x); row.append(l); return x; };
    const many = field('How many days', el('select')), from = field('From', el('input')), to = field('To', el('input'));
    for (let n = 1; n <= 10; n++) many.append(new Option(n === 1 ? '1 day' : n + ' days', n));
    many.append(new Option('Only this date', 0), new Option('My own dates', 'own'));
    for (const x of [from, to]) { x.type = 'date'; x.min = key(0); x.max = key(FAR); }
    const count = () => { const n = from.value && to.value ? ahead(to.value) - ahead(from.value) : -1; many.value = n >= 0 && n <= 10 ? n : 'own'; };
    const move = () => { if (many.value === 'own') to.focus(); else if (from.value) { to.value = key(Math.min(ahead(from.value) + Number(many.value), FAR)); count(); } };
    many.value = span ?? NEXT4[1];
    from.value = key(0);
    move();
    many.onchange = move;
    from.onchange = () => { if (from.value > to.value) to.value = from.value; count(); }; // To is never before From
    to.onchange = count;
    return { row, value: () => { const days = chosenDays(from.value, to.value); if (typeof days !== 'string' && days[1] - days[0] <= 10) chrome.storage.local.set({ span: days[1] - days[0] }); return days; } };
  }
  // Joining Grace Time (mins): 30 or 180 (owner, 23-Dec-2026)
  const gracePick = value => { const l = el('label', 'Joining Grace Time (mins)'), x = el('select'); GRACE.forEach(n => x.append(new Option(n, n))); x.value = graceOr(value); l.append(x); return { label: l, get: () => Number(x.value) }; };
  const graceText = g => `joining grace time ${g} minutes`;
  // Before "Test schedule": the days and the grace time. The last choice is remembered.
  async function daysAndGrace() {
    const { row, value } = await daysAndDates(), pick = gracePick((await chrome.storage.local.get('grace')).grace);
    row.append(pick.label);
    return { row, value: () => { const days = value(), grace = pick.get(); if (typeof days === 'string') return days; chrome.storage.local.set({ grace }); return { days, grace }; } };
  }
  const tg = async msg => { const got = await chrome.runtime.sendMessage(msg); if (!got || got.error) throw new Error(got ? got.error : 'No answer from the extension.'); return got; };
  const tell = tg; // other messages to the extension, with the same error handling
  // Yes or No, here or in Telegram: the first answer counts. end(text) writes the outcome into the Telegram message.
  async function askOwner(place, text, yesText) {
    const note = el('small', 'Sending to Telegram...'), b = (t, v, cls) => { const x = el('button', t, cls); x.onclick = () => settle(v); return x; };
    let settle, over = false;
    now('Waiting for your approval. Click to answer.');
    see('box');
    const answer = new Promise(r => { settle = r; }), sent = tg({ tg: 'ask', text }).catch(e => { note.textContent = `${e.message} Please answer here.`; return {}; });
    place.replaceChildren(b(yesText, true), ' ', b('No, stop', false, 'plain'), note);
    box.scrollTop = box.scrollHeight;
    sent.then(async m => {
      if (m.off) note.textContent = 'Telegram is not connected, so please answer here.';
      if (!m.id) return;
      note.textContent = 'Also sent to your Telegram. The first answer counts. Keep this page open.';
      while (!over) try { const got = await tg({ tg: 'wait', key: m.key, id: m.id }); if (got.answer) return settle(got.answer === 'ok'); } catch { await new Promise(r => setTimeout(r, 5000)); }
    });
    const yes = await answer;
    over = true;
    now(yes ? 'Approved' : 'You said No');
    place.replaceChildren();
    return { yes, end: async said => { const m = await sent; if (m.id) await tg({ tg: 'end', key: m.key, id: m.id, text: said }).catch(() => {}); } };
  }

  // Ready for changes in V-Tools and in the sheet (owner, 02-Jan-2027): what is not certain is asked once, here and in Telegram; the first answer counts and is kept in the tab "V-Tools Changes".
  // choices = texts. typed = an answer can also be written. pick = it can be shown by a click on the page; that click does nothing else. Returns { i }, { typed }, { el } or null = stop. Nobody answers until midnight = stop.
  async function askChoice({ text, choices = [], typed, pick, stop = 'Stop' }) {
    const place = el('div', '', 'slot choice'), note = el('small', 'Sending to Telegram...'), row = el('p'), b = (t, f, cls) => { const x = el('button', t, cls); x.onclick = f; return x; }, day = keyOf(Date.now());
    let settle, over = false, picking = false;
    const answer = new Promise(r => { settle = r; });
    text.split('\n').forEach((line, i) => place.append(el('p', line, i ? '' : 'do')));
    choices.forEach((c, i) => row.append(b(c, () => settle({ i })), ' '));
    if (pick) row.append(b('Show me on the page', e => { picking = true; e.target.disabled = true; note.textContent = 'Now click the right place on the page. This click does nothing else.'; }, 'plain'), ' ');
    if (typed) { const x = el('input'); x.setAttribute('aria-label', 'Your answer'); row.append(x, ' ', b('Use this', () => x.value.trim() ? settle({ typed: x.value.trim() }) : x.focus(), 'plain'), ' '); }
    row.append(b(stop, () => settle(null), 'plain'));
    place.append(row, note);
    box.append(place);
    now('I have a question. Click to answer.');
    see('box');
    box.scrollTop = box.scrollHeight;
    const caught = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'], grab = e => { if (!picking || e.composedPath().includes(host)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'click') settle({ el: e.target }); };
    caught.forEach(t => window.addEventListener(t, grab, true));
    const late = setInterval(() => { if (keyOf(Date.now()) !== day) settle(null); }, 30000);
    const sent = tg({ tg: 'choice', text: text + (pick ? '\n\nOn the V-Tools page you can also show me the right place.' : ''), choices, typed: !!typed, stop }).catch(e => { note.textContent = `${e.message} Please answer here.`; return {}; });
    sent.then(async m => {
      if (m.off) note.textContent = 'Telegram is not connected, so please answer here.';
      if (!m.id) return;
      if (!picking) note.textContent = 'Also sent to your Telegram. The first answer counts. Keep this page open.';
      while (!over) try { const { answer: a } = await tg({ tg: 'wait', key: m.key, id: m.id, ...(typed && { typed: m.at }) }); if (a) return settle(a === 'no' ? null : a.typed ? typed && a : choices[a] ? { i: Number(a) } : null); } catch { await new Promise(r => setTimeout(r, 5000)); }
    });
    const got = await answer;
    over = true;
    clearInterval(late);
    caught.forEach(t => window.removeEventListener(t, grab, true));
    place.remove();
    now(got ? 'Thank you. I go on.' : 'Stopped');
    sent.then(m => m.id && tg({ tg: 'end', key: m.key, id: m.id, text: `${text}\n\nYour answer: ${!got ? stop : got.typed || (got.el ? 'shown on the page' : choices[got.i])}` })).catch(() => {});
    return got;
  }
  let news = [], forgets = false; // what was new in this run; forgets = the tab could not be read or written
  const changes = async add => { const got = await chrome.runtime.sendMessage({ changes: add }).catch(() => null); forgets = !got?.changes; return got?.changes; };
  const recall = async () => { news = []; PAGE.memory = await changes([]) || PAGE.memory; };
  const remember = async row => { PAGE.memory.push(row); news.push(row); await changes([row]); };
  const newsText = () => news.length ? [`New since the last time: ${news.map(changeText).join('. ')}.` + (forgets ? ' I could not write it into the tab V-Tools Changes, so I will ask again next time.' : '')] : [];
  PAGE.learn = remember;
  PAGE.ask = async (key, list, many) => {
    const [name, kind, [was]] = PARTS[key], can = kind !== 'column', texts = many ? [] : nearest([...new Map(list.filter(x => x.text).map(x => [plain(x.text), x.text])).values()], was).map(x => x[0]).slice(0, 8);
    if (!texts.length && !can) return null;
    for (let again = ''; ; again = `This is no ${kind === 'label' ? 'field' : kind}. Please try again.\n`) {
      const got = await askChoice({ text: again + (many ? `V-Tools shows the ${name} ${many} times, so I do not know which one is right.` : `V-Tools has changed. I cannot find the ${name}.\nBefore it was called: ${was}`) + (many ? '\nPlease show it to me.' : '\nWhich one is it now? I will keep your answer in the tab V-Tools Changes of your work sheet.') + (key === 'confirm' ? '\nI do not press it now. I still ask for your approval first.' : ''), choices: texts, pick: can });
      if (!got) return null;
      const label = got.el?.closest?.('label')?.control, item = got.el ? list.find(x => x.el === label || x.el === got.el || x.el.contains?.(got.el)) || (kind === 'heading' && { el: got.el, text: cut(got.el.textContent) }) : list.find(x => x.text === texts[got.i]);
      if (!item) continue;
      if (!many && item.text) await remember([nameOfPart(key), was, item.text, 'This is it']);
      return item.el;
    }
  };
  // V-Tools' upload template against our CSV. Returns the columns for the file. asking = false: nothing is asked, { problem } says what is open.
  async function template(csv, asking) {
    if (asking && stepNow()) throw new Error('V-Tools is not on its first step. Refresh the page and start again.');
    const link = asking ? await find('template') : seen('template');
    if (!link) return { problem: 'The link to the upload template is not on the page' };
    const safe = u => { const x = new URL(u, location.href); return x.protocol === 'https:' && /(^|\.)vedantu\.com$/.test(x.hostname); };
    let text = null;
    for (let i = 0; i < 3 && text === null && safe(link.href); i++) text = await fetch(link.href, { cache: 'no-store', signal: AbortSignal.timeout(20000) }).then(r => r.ok && safe(r.url) ? r.text() : null).catch(() => null);
    const stopped = why => { if (asking) throw byHand(why + ' Nothing was changed.'); return { problem: why }; };
    if (text === null) return stopped('I could not read the upload template of V-Tools.');
    for (let i = 0; i < 60; i++) {
      const m = matchTemplate(text, parseCsv(csv), PAGE.memory);
      if (m.stop) return stopped(m.stop);
      if (m.cols) { if (asking) for (const row of m.learn) await remember(row); return { cols: m.cols }; }
      if (!asking) return { problem: m.ask.text.split('\n')[0] };
      const got = await askChoice({ text: m.ask.text + '\nI will keep your answer in the tab V-Tools Changes of your work sheet.', choices: m.ask.choices.map(c => c.text), typed: m.ask.type });
      if (!got) return stopped('The upload file of V-Tools has changed, and you chose to stop.');
      await remember(got.typed ? m.ask.typed(got.typed) : m.ask.choices[got.i].row);
    }
    return stopped('The upload template of V-Tools has too many changes.');
  }
  // Fills the Upload Plan again. A heading of the test sheet that is not there any more is asked, and remembered for this work sheet.
  async function fresh() {
    for (let i = 0; i < 20; i++) {
      const got = await chrome.runtime.sendMessage('fresh');
      if (!got?.need) { if (!got || got.error) throw new Error(got ? got.error : 'The extension did not answer. Reload this page.'); return; }
      const heads = nearest(got.need.heads, got.need.name).map(x => x[0]).slice(0, 12), a = heads.length && await askChoice({ text: `The test sheet has changed: the tab ${got.need.tab} has no column "${got.need.name}" any more.\nWhich column is it now? I will keep your answer in the tab V-Tools Changes of your work sheet.`, choices: heads });
      if (!a) throw new Error(got.error + ' Nothing was scheduled.');
      await remember(['Sheet column', got.need.name, heads[a.i], SAME]);
      if (forgets) throw new Error('I could not write your answer into the tab V-Tools Changes. Please start again.');
    }
    throw new Error('The headings of the test sheet cannot be read.');
  }

  // Which time shall the exams start, and which exams are scheduled? Asked before anything is scheduled, here and in Telegram; the first answer counts (owner, 23 and 30-Dec-2026).
  // On top the times of the morning and the afternoon, below them every exam with a tick, its own time and its own result date and time. An exam whose time is not changed has the time of its session.
  // Here without the grace time, because it was chosen before Start; in Telegram with it. Nobody answers until midnight = nothing is scheduled.
  async function askTimes(first, top) {
    const form = structuredClone(first), wrong = el('p', '', 'stop'), note = el('small', 'Sending to Telegram...'), confirm = el('button', 'Confirm'), stop = el('button', 'Stop', 'plain'), foot = el('div', '', 'foot');
    let settle, over = false;
    const answer = new Promise(r => { settle = r; }), day = keyOf(Date.now()), draw = [], times = [];
    const show_ = () => { draw.forEach(f => f()); wrong.textContent = ''; };
    const tick = (text, tests, hint) => { const l = el('label'), x = el('input'); x.type = 'checkbox'; if (hint) x.setAttribute('aria-label', hint); l.append(x, text); x.onchange = () => { tests.forEach(t => { t.skip = !x.checked; }); show_(); }; draw.push(() => { const on = tests.filter(t => !t.skip).length; x.checked = on === tests.length; x.indeterminate = on > 0 && on < tests.length; }); return l; };
    const field = (type, hint, get, set) => { const x = el('input'); x.type = type; if (hint) x.setAttribute('aria-label', hint); x.onchange = () => { if (x.validity.badInput) return; set(x.value); show_(); }; /* half typed: wait */ draw.push(() => { if (!x.validity.badInput) x.value = get(); }); times.push(x); return x; }, clockField = (...x) => field('time', ...x);

    const slots = el('div', '', 'slots');
    for (const s of form.slots) {
      const block = el('div', '', 'slot'), l = el('label', `${s.name} start time`);
      block.append(el('b', slotText(s)));
      if (s.todo) { l.append(clockField('', () => s.time, v => { s.time = v; })); block.append(l); if (!s.time) block.append(el('small', 'These exams have different times in the sheet. Leave it empty to keep them.')); }
      slots.append(block);
    }
    const table = el('table'), head = table.insertRow(), wrap = el('div', '', 'exams'), places = [...new Set([...form.tests, ...form.busy].map(t => t.place))].sort();
    ['Schedule', 'Batch', 'Exam', 'Date', 'Session', 'Start time', 'Result date and time'].forEach(h => head.append(el('th', h)));
    for (const place of places) {
      const mine = form.tests.filter(t => t.place === place), busy = form.busy.filter(t => t.place === place);
      if (places.length > 1 && !mine.length) { const tr = table.insertRow(), td = el('td', `${place || 'No centre'}: all scheduled already`); tr.className = 'place'; td.colSpan = 7; tr.append(td); }
      else if (places.length > 1) { const tr = table.insertRow(), td = el('td'); tr.className = 'place'; td.colSpan = 7; td.append(tick(`${place || 'No centre'}: ${exams(mine.length)}`, mine)); tr.append(td); }
      for (const t of mine) {
        const tr = table.insertRow(), cell = (...x) => { const td = el('td'); td.append(...x); tr.append(td); }, time = clockField(`Start time of ${t.title}, ${who(t)}`, () => timeOf(form, t), v => { t.own = v && v !== (form.slots.find(s => s.name === t.slot).time || t.at) ? v : ''; }), own = el('small');
        const part = (type, name, a, b) => field(type, `Result ${name} of ${t.title}, ${who(t)}`, () => resultOf(form, t).slice(a, b), v => { const r = resultOf(form, t); setResult(form, t, v && (type === 'date' ? v + r.slice(10) : r.slice(0, 11) + v)); }), day = part('date', 'date', 0, 10), hour = part('time', 'time', 11, 16), res = el('small'), both = el('div', '', 'result');
        day.min = t.date; day.max = plusDays(t.date, 59); both.append(day, hour);
        cell(tick('', [t], `Schedule ${t.title}, ${who(t)}`)); cell(t.batch); cell(el('b', t.title)); cell(t.date.split('-').reverse().join('-')); cell(t.slot); cell(time, own); cell(both, res);
        const before = t.skip;
        draw.push(() => { tr.className = t.skip ? 'off' : ''; time.disabled = day.disabled = hour.disabled = t.skip; res.textContent = t.skip ? '' : resultError(form, t) ? 'Before the exam is over, or too late' : t.res ? 'Chosen by you' : 'Usual result'; res.className = t.skip || !resultError(form, t) ? '' : 'stop'; own.textContent = t.skip ? before ? 'Ignored, as last time' : 'Ignored' : [t.own && 'Only this exam', t.fix && 'Already in V-Tools, will be corrected: ' + t.fix].filter(Boolean).join('. '); });
      }
      for (const t of busy) { const tr = table.insertRow(); tr.className = 'off'; for (const x of ['Already scheduled', t.batch, t.title, t.date.split('-').reverse().join('-'), t.slot, clock(t.at), t.result && resultText(t.result)]) tr.append(el('td', x)); tr.cells[0].className = 'ok'; }
    }
    wrap.append(table);
    const count = el('span'), pick = el('div', '', 'pick');
    draw.push(() => { count.textContent = chosenText(form); });
    pick.append(tick('All exams', form.tests), count);
    confirm.onclick = () => {
      const bad = times.some(x => !x.disabled && x.validity.badInput) ? 'Please type the whole date or time.' : timeError(form);
      wrong.textContent = bad;
      if (!bad) settle({ go: true, form });
    };
    stop.onclick = () => settle({ why: 'You pressed Stop' });
    foot.append(wrong, confirm, ' ', stop, note);
    box.className = 'ask';
    box.replaceChildren(top, el('h3', '1. Do you want to change the start time?'), slots, el('h3', '2. Which exams shall be scheduled?'), el('p', 'Take the tick away to ignore an exam. Change the start time or the result date and time in the list to change only that exam. Clear a result to get the usual one back.'), pick, wrap, el('p', `Joining Grace Time: ${form.grace} minutes, as chosen before. Exams that are already scheduled in V-Tools are not changed.`), foot);
    show_();
    now('Waiting for the start times and the exams. Click to answer.');
    see('box');
    box.scrollTop = 0;
    const late = setInterval(() => { if (keyOf(Date.now()) !== day) settle({ why: 'Nobody confirmed the start times until midnight' }); }, 30000);
    const sent = tg({ tg: 'form', form: first }).catch(e => { note.textContent = `${e.message} Please answer here.`; return {}; });
    sent.then(async m => {
      if (m.off) note.textContent = 'Telegram is not connected, so please answer here.';
      if (!m.id) return;
      note.textContent = 'Also sent to your Telegram. The first answer counts. Keep this page open.';
      while (!over) try {
        const got = await tg({ tg: 'wait', key: m.key, id: m.id, form: m.form });
        m.form = got.form || m.form; m.id = got.id || m.id;
        if (got.answer) return settle(got.answer === 'ok' ? { go: true, form: m.form } : { why: 'You pressed Stop in Telegram' });
      } catch { await new Promise(r => setTimeout(r, 5000)); }
    });
    const got = await answer;
    over = true;
    clearInterval(late);
    const own = got.go ? picked(got.form).filter(t => t.own || t.res) : [], ignored = got.go ? got.form.tests.filter(t => t.skip) : [], few = (name, list) => list.length ? `\n\n${name} (${list.length})\n${list.slice(0, 20).map(t => '- ' + examLine(got.form, t)).join('\n')}${list.length > 20 ? `\nand ${list.length - 20} more` : ''}` : '';
    const said = got.go ? `Confirmed.\n${askable(got.form).map(s => `${s.name}: ${timeText(s)}\n`).join('')}Joining Grace Time: ${got.form.grace} minutes\n${chosenText(got.form)}${few('Own time or result', own)}${few('Ignored', ignored)}\n\n${picked(got.form).length ? 'Now I check and make the CSV. I ask you once more before Confirm changes.' : 'No exam is scheduled.'}` : `${got.why}. Nothing was scheduled.`;
    sent.then(m => m.id && tg({ tg: 'end', key: m.key, id: m.id, text: `${form.title}\n\n${said}` })).catch(() => {});
    return got;
  }

  // The tests of the chosen days -> V-Tools -> what to do -> CSV. grace = the chosen 30 or 180, or nothing. left = the exams the owner left out
  async function prepare(days, grace, say, left) {
    const plan = withGrace(readPlan(await ask('plan')), grace), mine = plan.filter(p => inWindow(p, Date.now(), days)), found = await search(mine, say);
    const jobs = mine.map(p => ({ p, d: leaveOut(p, decide(p, found[p.classId] || [], plan), left) })), todo = jobs.filter(j => toUpload(j.p, j.d, Date.now(), days));
    return { plan, jobs, todo, csv: todo.length ? makeCsv(todo) : '' };
  }
  // The finished CSV against the planner and a second V-Tools search
  const compare = async ({ plan, todo, csv }, days) => todo.length ? crossCheck(csv, plan, await search(todo.map(j => j.p)), Date.now(), days) : [];
  // '' when the plan was filled in the last 2 days, otherwise what to do about it
  async function oldPlan() {
    const at = (await ask('built')).match(/Built (\d+)-(\w+)-(\d+) (\d+:\d+)/);
    return at && Date.now() - Date.parse(`${at[1]} ${at[2]} ${at[3]} ${at[4]} GMT+0530`) <= 2 * DAY ? '' : `The plan is old (last filled: ${at ? at[0].slice(6) : 'unknown'}). Tick B2 in the tab Upload Plan first, then `;
  }
  const dmy = k => k.split('-').reverse().join('-');
  const fileName = todo => {
    const days = todo.map(j => j.p.date).sort();
    return `VLC_Classroom_${dmy(days[0])}_to_${dmy(days.at(-1))}_${dmy(keyOf(Date.now()))}.csv`;
  };
  function listTable(jobs) {
    const table = el('table'), head = table.insertRow();
    ['Exam', 'Class', 'Test', 'In V-Tools now', 'Result'].forEach(h => head.append(el('th', h)));
    for (const { p, d } of jobs) {
      const tr = table.insertRow(), now = el('td'), res = el('td');
      [p.date, who(p), p.title].forEach(t => tr.append(el('td', t)));
      for (const l of d.seen) now.append(el('small', `Listing ${l.id}: linked ${yes(l.testId)}, cancelled ${yes(l.isTestCancelled)}, ${show(l.testStartTime)}`));
      if (!d.seen.length) now.append(el('small', 'No listing'));
      res.append(el('div', d.act, /^Already sch/.test(d.act) ? 'ok' : /^Would/.test(d.act) ? 'do' : 'stop'), el('small', d.why + '.'));
      tr.append(now, res);
    }
    return table;
  }

  // Puts Listing IDs that V-Tools shows as live, linked and right into the sheet. Says in one line what happened; never stops the run.
  async function writeIds(jobs) {
    const got = await inParts(jobs, (part, more) => chrome.runtime.sendMessage({ record: part.map(({ p, d }) => ({ classId: p.classId, testId: p.testId, start: p.raw[7], id: d.id, grace: d.grace })), span: spanOf(jobs), more }));
    if (got?.off) return { cls: 'do', text: 'The Listing IDs are not in the sheet yet. Please copy them into the Test Log.' };
    const bad = got?.tests ? got.tests.filter(t => !t.ok) : null;
    if (!bad || bad.length) return { cls: 'stop', text: 'Not written to the sheet: ' + (bad ? bad.map(t => `${t.title} (${t.why})`).join(', ') : got?.error || 'No answer.') + ' Please copy them into the Test Log yourself.' };
    return { cls: 'ok', text: `${jobs.length} Listing ID(s) written to the Test Log and to column A of ${[...new Set(got.tests.map(t => t.tab))].join(', ')}.` };
  }

  // Long lists go to the sheet in parts of 150 tests, because Google stops a script that works too long. The first part that fails ends it. Returns one answer for all.
  async function inParts(jobs, send) {
    const tests = [];
    for (let i = 0; i < jobs.length; i += 150) {
      if (jobs.length > 150) now(`Writing to the work sheet: ${i} of ${jobs.length} tests`);
      const got = await send(jobs.slice(i, i + 150), i + 150 < jobs.length).catch(() => null);
      if (!got?.tests) return got;
      tests.push(...got.tests);
    }
    return { tests };
  }
  const spanOf = jobs => { const days = jobs.map(j => j.p.date).sort(); return [days[0], days.at(-1)]; };

  // The CSV as a tab in the work sheet, before any upload (owner, 23-Dec-2026). Three tries. Returns the names of the tabs.
  async function writeCsv(jobs) {
    let got;
    for (let i = 0; i < 3; i++) {
      if (i) await new Promise(r => setTimeout(r, 4000));
      got = await inParts(jobs, part => chrome.runtime.sendMessage({ rows: part.map(({ p, d }) => ({ classId: p.classId, testId: p.testId, start: p.raw[7], id: d.id || '', done: !/^Would/.test(d.act), grace: d.grace || p.grace })), span: spanOf(jobs) }));
      if (got?.off || got?.tests?.every(t => t.ok)) break;
    }
    if (got?.off) throw new Error('The CSV was not made in the work sheet: this copy has no connection to Google Sheets.');
    const bad = got?.tests?.filter(t => !t.ok);
    if (!bad || bad.length) throw new Error('The CSV was not made in the work sheet: ' + (bad ? bad.map(t => `${t.title} (${t.why})`).join(', ') : (got?.error || 'no answer').replace(/\.$/, '')) + '.');
    return [...new Set(got.tests.map(t => t.tab))].join(', ');
  }

  // The four checks of every test, before anything is uploaded
  function report(jobs) {
    const table = el('table'), head = table.insertRow(), wrap = el('div', '', 'report'), nothing = 'No listing, nothing to check';
    ['Test', '1. Listing ID', '2. Cancelled?', '3. Test linked?', '4. Date and times', 'What happens'].forEach(h => head.append(el('th', h)));
    for (const { p, d } of jobs) {
      const live = d.seen.filter(l => !l.isTestCancelled), gone = d.seen.filter(l => l.isTestCancelled), tr = table.insertRow();
      const cell = (text, cls, ...small) => { const td = el('td'); td.append(el('div', text, cls), ...small.map(t => el('small', t))); tr.append(td); };
      const each = f => live.map(f).join('; ') || nothing, same = l => l.testStartTime === p.start && GRACE.includes(graceOf(l)) && l.resultDateTime === p.result;
      cell(p.title, '', who(p), show(p.start));
      cell(each(l => l.id).replace(nothing, 'None'));
      cell(live.length ? 'No' : gone.length ? 'Yes' : nothing, '', ...gone.map(l => `Old listing ${l.id} is cancelled, not used`));
      cell(each(l => l.testId === p.testId ? 'Yes, ours' : l.testId ? 'Yes, another one' : 'No'));
      cell(each(l => same(l) ? `Same as the sheet, ${graceText(graceOf(l))}` : `Different: ${show(l.testStartTime)}, late joining until ${show(l.joiningGraceTime)}, result ${show(l.resultDateTime)}`));
      if (d.act === 'Already scheduled') cell('Already scheduled, no upload', 'ok');
      else if (/^Would/.test(d.act)) cell('This test should be scheduled', 'do', d.act.replace('Would', 'Upload will') + '. ' + d.why, `Joining grace time: ${p.grace} minutes`);
      else if (d.act === LEFT) cell('Ignored, as you chose', '', 'It will not be scheduled');
      else { const x = facts(p, d); cell('Not scheduled. ' + d.act, 'stop', ...(x.missing ? ['Missing in the sheet: ' + x.missing] : []), d.why); }
    }
    wrap.append(table);
    return wrap;
  }

  // The full check, the same for Check test scheduling, Test schedule and Automation (owner, 23-Dec-2026): sheet, V-Tools, CSV tab in the work sheet, comparison.
  // It uploads nothing. r collects what the report needs. upload = false: a problem is shown and the check goes on; true: it stops here.
  async function examine(days, title, r, upload, grace) {
    const heading = () => title + (grace ? ', ' + graceText(grace) : ''), top = el('p', heading(), 'do'), steps = el('ol');
    r.grace = grace;
    const add = text => { const li = el('li', text, 'now'); steps.append(li); now(text); return (cls, more) => { li.className = cls; li.textContent = text + ': ' + more; now(li.textContent); }; };
    box.className = 'live';
    box.replaceChildren(top, steps);
    let done = add('Read the sheet');
    await chrome.storage.local.set({ far: days[1] }); // so that the plan is filled up to the last chosen day, in every step of this run
    await recall();
    await fresh();
    const short = planTooShort(await ask('built'), days[1]);
    if (short) throw new Error(short);
    const old = await oldPlan();
    if (upload) {
      if (old) throw new Error(old + 'start again.');
      const choice = readChoice(await ask('choice'));
      if (choice !== NOBODY) throw new Error(`Stopped, so that no test goes up twice. ${choice ? `"${choice}" is set to upload the tests` : 'I could not read which automation uploads the tests'}.`);
    }
    const count = readPlan(await ask('plan')).filter(p => inWindow(p, Date.now(), days)).length;
    if (!count) { // no exam: V-Tools is not even asked (owner, 22-Dec-2026)
      done('ok', 'no exams');
      r.text = `No examination ${/^Auto/.test(title) ? 'in the next ' + plural(days[1]) : 'on these dates'}. I only read the planner and changed nothing.`;
      box.append(el('p', r.text, 'ok'));
      return null;
    }
    done('ok', count + ' test(s) on these days');
    if (old) add('Upload Plan')('stop', old + 'check again.');
    done = add('Check V-Tools');
    const count_ = (n, all) => now(`Checking V-Tools: ${n} of ${all} classes`);
    let x = await prepare(days, grace, count_);
    r.jobs = x.jobs;
    if (upload && x.todo.length) {
      done('ok', `${x.todo.length} of ${x.jobs.length} test(s) to schedule`);
      done = add('Start times and exams');
      const today = keyOf(Date.now()), before = (await chrome.storage.local.get('left')).left, got = await askTimes(timeForm(x.jobs, x.todo, title, grace, before), top);
      box.className = 'live';
      box.replaceChildren(top, steps);
      if (!got.go) throw new Error(`Stopped. ${got.why}. Nothing was scheduled.`);
      if (keyOf(Date.now()) !== today) throw new Error('Stopped. A new day has started. Please start again.');
      r.grace = grace = got.form.grace;
      top.textContent = heading();
      await chrome.storage.local.set({ left: keepLeft(got.form, before) }); // next time these exams come without a tick
      r.left = new Set(got.form.tests.filter(t => t.skip).map(leftKey));
      const changed = picked(got.form).filter(t => t.time !== t.at || t.res !== t.had);
      if (changed.length) {
        now('Writing the new times and results to the work sheet...');
        const wrote = await chrome.runtime.sendMessage({ times: changed.map(t => ({ classId: t.classId, testId: t.testId, start: t.start, time: t.time, result: forSheet(t.res) })) }).catch(() => null);
        if (!wrote?.ok) throw new Error('The new times and results could not be written to the work sheet, so nothing was scheduled. ' + (wrote?.error || 'No answer.'));
      }
      done('ok', askable(got.form).map(s => `${s.name} ${timeText(s)}`).join(', ') + `, grace time ${grace} minutes. ${chosenText(got.form)}`);
      done = add('Check V-Tools again');
      x = await prepare(days, grace, count_, r.left);
      r.jobs = x.jobs;
      const wrong = changed.filter(t => !x.plan.some(p => p.classId === t.classId && p.testId === t.testId && p.date === t.date && hm(p.start) === t.time && localOf(p.result) === t.resultAt));
      if (wrong.length) throw new Error('The new time or result is not in the Upload Plan: ' + wrong.map(t => t.title).join(', ') + '. Nothing was scheduled. Please start again.');
    }
    const { jobs, todo } = x;
    const ready = jobs.filter(j => j.d.act === 'Already scheduled'), ignored = jobs.filter(j => j.d.act === LEFT).length, other = jobs.filter(j => !todo.includes(j) && !ready.includes(j) && j.d.act !== LEFT);
    const keep = [top, steps, report(jobs)];
    r.keep = keep;
    done('ok', `${ready.length} already scheduled, ${todo.length} should be scheduled` + (ignored ? `, ${ignored} ignored as you chose` : '') + (other.length ? `, ${other.length} for you to look at` : ''));
    done = add('Make the CSV in the work sheet');
    const rows = jobs.filter(j => inCsv(j.d));
    let bad = [];
    if (!rows.length) done('do', 'no test is ready for it');
    else try { r.tab = await writeCsv(rows); done('ok', `${rows.length} test(s) in the tab ${r.tab}`); } catch (e) { if (upload) throw e; done('stop', e.message); }
    done = add('Compare the CSV with the sheet and V-Tools');
    if (todo.length) bad = await compare(x, days);
    if (bad.length && upload) throw new Error('The CSV does not match, so nothing was uploaded. ' + bad.join('. '));
    if (bad.length) done('stop', bad.join('. ')); else done('ok', todo.length ? `${todo.length} test(s) to schedule, all correct` : 'nothing to schedule');
    return { ...x, ready, other, ignored, bad, keep, add, grace };
  }

  const download = (csv, todo) => { const a = el('a', 'Download the CSV'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = fileName(todo); return a; };
  // "Check test scheduling": shows what is scheduled and what is not. It never uploads (owner, 23-Dec-2026).
  async function check(days) {
    const r = {}, x = await examine(days, examsFrom(days), r, false);
    if (!x) return r.text;
    const { ready, todo, other, bad, csv, keep: [top, ...rest] } = x, text = `${ready.length} already scheduled, ${todo.length} should be scheduled, ${other.length} for you to look at. Nothing was uploaded.`;
    const line = el('p', text + (todo.length ? ' Use Test schedule to schedule them. ' : ''), todo.length || other.length ? 'do' : 'ok');
    if (todo.length && !bad.length) {
      const t = await template(csv, false).catch(e => ({ problem: e.message }));
      if (t.problem) line.append('V-Tools has changed, Test schedule will ask you about it: ' + t.problem + ' ');
      line.append(download(t.cols ? fillTemplate(csv, t.cols) : csv, todo));
    }
    box.className = '';
    box.replaceChildren(top, line, ...rest);
    return 'Finished: ' + text;
  }
  const examsFrom = days => 'Exams from ' + days.map(n => dmy(keyOf(Date.now() + n * DAY))).join(' to ');

  // Automation (owner, 22-Dec-2026): on the chosen weekdays at the chosen time, when this page is open, it does the same as "Test schedule" for the next 1-5 days, as chosen.
  const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const auto = async () => (await chrome.storage.local.get('auto')).auto || { on: false, from: 1, to: 6 }, plural = n => n + (n === 1 ? ' day' : ' days');
  const autoText = a => a.on ? `On: ${a.from === a.to ? '' : WEEK[a.from - 1] + ' to '}${WEEK[a.to - 1]}, ${clock(autoAt(a))}, next ${plural(autoDays(a)[1])}, ${graceText(graceOr(a.grace))}` : 'Off';
  async function automation() {
    const a = await auto(), say = el('p'), row = el('div', '', 'days');
    const field = (text, x, value) => { const l = el('label', text); x.value = value; l.append(x); row.append(l); return x; };
    const pick = (text, value, names = WEEK) => { const x = el('select'); names.forEach((w, i) => x.append(new Option(w, i + 1))); return field(text, x, value); };
    const from = pick('From', a.from), to = pick('To', a.to), at = el('input'), days = pick('Exams of the next', autoDays(a)[1], [1, 2, 3, 4, 5].map(plural));
    at.type = 'time';
    field('Time', at, autoAt(a));
    row.insertBefore(at.parentNode, days.parentNode);
    const grace = gracePick(a.grace);
    row.append(grace.label);
    const set = (text, on, cls) => { const b = el('button', text, cls); b.onclick = async () => {
      if (cutOff()) return;
      const was = await auto(), next = { ...was, on, from: Number(from.value), to: Number(to.value), at: at.value, days: Number(days.value), grace: grace.get() };
      const wrong = !on ? '' : !at.value ? 'Please choose a time.' : next.from > next.to ? 'From must not be after To.' : '';
      if (!on && !at.value) next.at = was.at;
      // A new time starts fresh. If it has already passed today, the first run is on the next chosen day, never at once.
      const passed = autoLate(next) >= 0, changed = !was.on || autoAt(was) !== autoAt(next);
      if (on && changed) next.last = passed ? keyOf(Date.now()) : '';
      if (!wrong) await chrome.storage.local.set({ auto: next, ...(changed ? { told: '' } : {}) });
      say.className = wrong ? 'stop' : 'ok';
      say.textContent = wrong || 'Saved. Automation is ' + autoText(next).replace(/^O/, 'o') + '.' + (on && changed && passed ? ' This time has already passed today, so it starts on the next chosen day.' : '') + (on && next.days === 1 ? " With 1 day, Monday's exams are scheduled only on Monday. 2 days or more is safer." : '');
      if (!wrong) onButton.textContent = on ? 'Save' : 'Turn on';
    }; buttons.append(b, ' '); return b; };
    const buttons = el('p'), onButton = set(a.on ? 'Save' : 'Turn on', true); set('Turn off', false, 'plain');
    say.textContent = 'Now: ' + autoText(a);
    box.className = 'live';
    box.replaceChildren(el('p', 'When shall it run?', 'do'), row, buttons, say,
      el('p', 'On these days, at this time, it checks the exams of the next days you chose, asks you for the start times here and in Telegram, uploads what is ready and stops at Confirm changes for your approval. Every test it schedules gets the chosen Joining Grace Time; tests that are already scheduled keep theirs. This V-Tools page must be open and signed in.'));
  }
  async function tick() {
    if (!chrome.runtime?.id || busy || !pageFree() || !autoDue(await auto())) return; // busy, or someone is working on the page
    await navigator.locks.request('adb-testing-auto', { ifAvailable: true }, async lock => { // two open V-Tools tabs: only one runs
      const a = await auto();
      if (!lock || !autoDue(a)) return;
      await chrome.storage.local.set({ auto: { ...a, last: keyOf(Date.now()) } });
      const r = {}, title = `Automatic run of ${dmy(keyOf(Date.now()))}, ${clock(autoAt(a))}\n${examsFrom(autoDays(a))}`;
      run(async () => {
        try { return await schedule(autoDays(a), graceOr(a.grace), title, r); }
        catch (e) { r.stop = e.message; throw e; }
        finally { await tg({ tg: 'say', text: r.jobs ? runReport(`${title}, ${graceText(r.grace)}`, r, nextRun(a)) : `${title}\n\n${r.stop || r.text}` }).catch(() => {}); } // the report: already scheduled, scheduled now, not scheduled, next attempt
      }, 'Automation')();
    });
  }
  // Once a day, when this page is open and nothing runs: is everything still there that the next run needs? Only reads. Telegram gets a message only when something is different.
  const opened = Date.now();
  async function watch() {
    const today = keyOf(Date.now()), { watched = {} } = await chrome.storage.local.get('watched');
    if (!chrome.runtime?.id || busy || watched.day === today || Date.now() < (watched.next || 0) || Date.now() - opened < 60000 || new Date(Date.now() + 198e5).getUTCDay() === 0 || !pageFree()) return;
    await chrome.storage.local.set({ watched: { ...watched, next: Date.now() + 36e5 } }); // not finished: again in an hour
    const list = tables().find(t => t.heads.length > 8), file = fileBox(), out = [];
    if (!list && !file && !seen('classId')) return; // the page has not loaded
    await recall();
    if (forgets) return;
    const miss = (key, ok) => { if (!ok) out.push(PARTS[key][0]); };
    if (!file) out.push('place for the CSV file'); else miss('upload', choose('upload', KINDS.button(file.box).map(x => x.text), PAGE.memory).i !== undefined);
    for (const key of ['classId', 'from', 'to', 'linked', 'search']) miss(key, seen(key));
    if (list) for (const key of ['id', 'rowClass', 'rowTitle', 'start', 'grace', 'result', 'testId', 'cancelled']) miss(key, choose(key, list.heads, PAGE.memory).i !== undefined);
    const t = await template(makeCsv(readPlan(await ask('plan')).map(p => ({ p, d: {} }))), false);
    if (t.problem) out.push(t.problem);
    const said = out.join('\n- ');
    if (out.length && said !== watched.said) await tg({ tg: 'say', text: `V-Tools has changed. Nothing was uploaded or changed. At the next run I will ask you about this, or you can press Test schedule and answer now:\n\n- ${said}` });
    await chrome.storage.local.set({ watched: { day: today, said } });
  }
  setInterval(() => tick().catch(() => {}).then(watch).catch(() => {}), 30000);

  // "Test schedule": the full check first, and only then the upload, for the exams of the chosen dates (owner, 22 and 23-Dec-2026). The automatic run uses it too.
  // It still asks for approval at Confirm changes.
  const MOST = 100;
  async function schedule(days, grace, title, r = {}) {
    try {
      const x = await examine(days, title, r, true, grace);
      if (!x) return r.text;
      const { todo, csv, ready, other, ignored, keep, add } = x;
      grace = x.grace; // it can be changed in Telegram
      const lost = ready.filter(j => j.p.status !== 'Scheduled' || j.p.listingId !== j.d.id); // scheduled in V-Tools, but not yet in the Test Log, or there with its cancelled Listing ID
      if (lost.length) { const done = add('Write missing Listing IDs'), wrote = await writeIds(lost); done(wrote.cls, wrote.text); }
      if (!todo.length) {
        box.className = '';
        box.replaceChildren(keep[0], el('p', other.length ? 'Nothing else to upload.' : ignored ? 'Nothing to upload. The other exams are ignored, as you chose.' : 'Nothing to upload. Every test of these days is already scheduled.', other.length ? 'do' : 'ok'), ...keep.slice(1));
        return 'Finished: ' + tally(r);
      }
      const more = other.map(({ p, d }) => `Not scheduled: ${testName(p)}. ${d.act}. ${d.why}`), files = Math.ceil(todo.length / MOST);
      let t = {}, got;
      const byOwner = async (e, part) => { if (!e.hand || r.confirmed) throw e; return handOver(e.message, part, t.cols, keep, r); };
      const done = add('Check the upload template of V-Tools');
      try { t = await template(csv, true); done('ok', news.length ? news.map(changeText).join('. ') : 'nothing has changed'); } catch (e) { done('stop', e.message); got = await byOwner(e, todo.slice(0, MOST)); }
      // V-Tools takes 100 tests in one file. More tests go one file after the other, each with its own review page and approval.
      for (let n = got ? 1 : 0; n < files && (!got || got.good); n++) {
        const part = todo.slice(n * MOST, (n + 1) * MOST), which = files > 1 ? [`File ${n + 1} of ${files}`] : [];
        r.confirmed = false;
        got = await review(part, t.cols, days, grace, keep, [...which, ...more], r).catch(e => byOwner(e, part));
      }
      return got.text;
    } catch (e) {
      if (r.keep) { box.className = ''; box.replaceChildren(...r.keep); } // the report stays, the reason comes below it
      throw e;
    }
  }

  // The planner cannot go on by itself (owner, 02-Jan-2027): the finished file for the owner, the steps, and afterwards the same check as after an own upload. Returns { good, text }.
  async function handOver(why, todo, cols, keep, r) {
    await leaveReview().catch(() => {});
    const csv = makeCsv(todo), steps = [`Download the CSV here. It is also in the work sheet, in the tab ${r.tab}.`, 'Choose this file in V-Tools and upload it.', `Look at the review page: ${todo.length} test(s), with the dates and times of the list above.`, 'Press Confirm changes in V-Tools.', 'Come back and press "I have uploaded it". Then I check V-Tools and write the Listing IDs.'], list = el('ol'), line = el('p');
    steps.forEach(x => list.append(el('li', x, 'do')));
    line.append(download(cols ? fillTemplate(csv, cols) : csv, todo));
    box.className = '';
    box.replaceChildren(...keep, el('p', 'I cannot do the upload by myself this time.', 'stop'), line, list);
    const got = await askChoice({ text: [why, `${todo.length} test(s) are ready in a file. Please upload it by hand:`, ...steps.map((x, i) => `${i + 1}. ${x}`)].join('\n'), choices: ['I have uploaded it'], stop: 'Not now' });
    if (!got) throw new Error(why);
    r.confirmed = true;
    const end = await finish(todo, { ok: true }, keep, r);
    await tg({ tg: 'say', text: end.text }).catch(() => {});
    return { good: end.good, text: 'Finished: ' + tally(r) };
  }

  // To the review page. A test that V-Tools refuses only because its paper says Botany and Zoology instead of Biology goes again with those names. Any other error stops everything.
  async function toReview(csv, cols, todo) {
    try { return await sendToReview(fillTemplate(csv, cols), fileName(todo)); } catch (e) {
      const other = await leaveReview() && e.errors && botanyZoology(csv, e.errors);
      if (!other) throw e.errors?.length ? new Error(refused(e.errors, todo)) : e;
      now('The paper has Botany and Zoology, the same as Biology. Sending the CSV again...');
      return toReview(other, cols, todo);
    }
  }

  // Everything is checked again just before sending and just before confirming. mine = the tests of this file, cols = V-Tools' columns, keep = title, steps and report, more = extra lines for Telegram. Returns { good, text }.
  async function review(mine, cols, days, grace, keep, more, r) {
    const before = makeCsv(mine), keys = new Set(mine.map(j => testKey(j.p)));
    const again = async () => {
      if (readChoice(await ask('choice')) !== NOBODY) throw new Error('Stopped: another automation is now set to upload the tests.');
      const x = await prepare(days, grace, null, r.left);
      x.todo = x.todo.filter(j => keys.has(testKey(j.p)));
      x.csv = x.todo.length ? makeCsv(x.todo) : '';
      const bad = await compare(x, days);
      if (bad.length || x.csv !== before) throw new Error('Stopped: the planner or V-Tools changed in the meantime. Nothing was confirmed. Please check again.');
      return x;
    };
    const small = text => { box.className = 'live'; box.replaceChildren(...keep.slice(0, 2), el('p', text)); now(text); }; // only the steps, so that the page stays visible
    small('Sending the CSV to the review page...');
    const { todo } = await again(), { bad, look } = checkReview(await toReview(before, cols, todo), todo);
    if (bad.length) { await leaveReview(); throw new Error('Stopped, nothing was changed. The review page was not as expected: ' + bad.join('. ') + '.'); }
    try { await confirmButton(); } catch (e) { await leaveReview(); throw e; }
    const fresh_ = todo.filter(j => !j.d.id).map(j => 'New: ' + testName(j.p) + ', result ' + show(j.p.result) + (/cancelled/.test(j.d.why) ? '. ' + j.d.why : ''));
    const changes = look.map(l => (/: V-Tools says[:,] /.test(l) ? '' : 'Changes an existing listing: ') + l), place = el('p');
    box.className = '';
    box.replaceChildren(...keep, el('p', `The review page shows our ${todo.length} test(s) and Confirm changes is ready, with ${graceText(grace)}. Nothing is changed yet.`, 'ok'), ...fresh_.concat(changes, newsText()).map(l => el('p', l)),
      el('p', 'Do you approve this upload?', 'do'), place);
    const list = [...fresh_, ...changes, ...newsText()].join('\n'), asked = await askOwner(place, [`${todo.length} test(s) ready to upload, ${graceText(grace)}`, list, ...more, 'Do you approve?'].join('\n\n'), 'Yes, approve and confirm');
    if (!asked.yes) {
      const left = await leaveReview();
      r.stop = 'You did not approve the upload.';
      box.replaceChildren(el('p', 'Stopped. Nothing was changed in V-Tools.' + (left ? '' : ' Refresh the page to leave the review page.'), 'stop'));
      await asked.end('Rejected. Nothing was changed in V-Tools.\n\n' + list);
      return { good: false, text: 'Stopped: you said No. Nothing was changed in V-Tools.' };
    }
    try {
      small('Checking once more, then confirming...');
      await again();
      r.confirmed = true;
      const end = await finish(todo, await pressConfirm(), keep, r);
      await asked.end(end.text);
      return { good: end.good, text: 'Finished: ' + tally(r) };
    } catch (e) { if (!r.confirmed) await leaveReview(); await asked.end(`${e.message}\n\n${list}`); throw e; }
  }

  async function finish(todo, said, keep, r) {
    box.className = 'live';
    box.replaceChildren(...keep.slice(0, 2), el('p', 'Checking the result in V-Tools...'));
    now('Checking the result in V-Tools...');
    let jobs;
    for (let i = 0; i < 5; i++) {
      const found = await search(todo.map(j => j.p));
      jobs = todo.map(({ p }) => ({ p, d: decide(p, found[p.classId] || [], todo.map(j => j.p), Date.now(), true) }));
      if (jobs.every(j => j.d.act === 'Already scheduled')) break;
      await new Promise(r => setTimeout(r, 3000));
    }
    const live = jobs.filter(j => j.d.act === 'Already scheduled'), good = live.length === jobs.length, names = jobs.map(({ p, d }) => `${testName(p)}\nListing ID ${d.id || 'not found'}`).join('\n\n');
    r.up = (r.up || []).concat(live.map(j => testKey(j.p)));
    const wrote = live.length ? await writeIds(live) : null;
    const ids = el('button', 'Copy the Listing IDs');
    ids.onclick = async () => { await navigator.clipboard.writeText(jobs.map(({ p, d }) => [p.date, p.classId, p.cls, p.title, p.testId, d.id].join('\t')).join('\n')); ids.textContent = 'Copied'; };
    box.className = '';
    box.replaceChildren(keep[0], el('p', good ? `Done: ${jobs.length} test(s) scheduled and checked.`
      : (said.ok ? 'V-Tools said confirmed, but' : said.said ? `V-Tools said: "${said.said}", and` : 'V-Tools gave no success message, and') + ' not every test is right yet. Do not upload again. Look at the test in V-Tools first.', good ? 'ok' : 'stop'), ...(wrote ? [el('p', wrote.text, wrote.cls)] : []), listTable(jobs), ...(good ? [ids] : []), ...keep.slice(1));
    if (!good) see('box');
    return { good, text: (good ? `Done. ${jobs.length} test(s) scheduled and checked.\n\n` : 'Please look at V-Tools: not every test is right yet. Do not upload again.\n\n') + names + (wrote ? '\n\n' + wrote.text : '') };
  }
  // "Test (sample)": works the V-Tools page live, slowly enough to watch. The tests come from the tab Sample Tests and are real, most of them over.
  // V-Tools refuses a test whose date has passed, so the upload part takes a real test that is already scheduled. It never confirms.
  async function practice() {
    let stopped = false, marked;
    const steps = el('ol'), line = el('p', '', 'do'), stopButton = el('button', 'Stop', 'plain'), foot = el('p');
    const unmark = () => { if (marked) marked.style.outline = marked.style.scrollMarginTop = ''; marked = null; };
    const point = async (e, text, ms = 1300) => {
      if (stopped) throw new Error('Stopped. Nothing was changed in V-Tools.');
      line.textContent = text;
      now(text);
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
      await point(null, 'Reading the tab Sample Tests');
      await recall();
      await fresh();
      const tests = readPlan(await ask('sample'), 'Sample Tests');
      if (!tests.length) throw new Error('There are no tests in the tab Sample Tests.');
      done('ok', tests.length + ' tests');
      done = step('Make the CSV');
      await point(null, 'Putting the tests into the CSV');
      makeCsv(tests.map(p => ({ p, d: {} })));
      done('ok', 'ready, not uploaded yet');
      done = step('Writing Listing IDs to the sheet');
      await point(null, 'Asking the sheet if writing works. Nothing is written.');
      const write = await chrome.runtime.sendMessage({ record: [] }).catch(() => null);
      done(write?.tests ? 'ok' : 'stop', write?.tests ? 'works' : write?.off ? 'not switched on' : write?.error || 'no answer');
      const count = { scheduled: 0, 'not scheduled yet': 0, 'need a look': 0 };
      for (const p of tests) {
        done = step(p.title);
        const list = el('ul'), quick = (e, text) => point(e, text, 700), none = 'No test was found, so I could not check ';
        steps.lastChild.append(list);
        const check = text => { const li = el('li', text, 'now'); list.append(li); box.scrollTop = box.scrollHeight; return (cls, answer) => { li.className = cls; li.textContent = text + ' ' + answer; }; };
        // Every check fills in the Classroom ID and the dates and presses Search itself.
        const look = async (want, show) => { const rows = await searchOnPage(p.classId, keyOf(p.start - 7 * DAY), keyOf(p.start + 7 * DAY), want, show); return { rows, d: decide(p, rows, tests) }; };

        let say = check('Check 1: is there a Listing ID?');
        const { d, rows } = await look('Show all', point);
        for (const l of d.seen) await point(l.at('id'), 'Listing ID found: ' + l.id, 1800);
        if (!d.seen.length) await point(tableWith('id')?.el, `V-Tools shows ${rows.length} test(s) of this class in these dates. None of them is ${p.title}.`, 3000);
        say(d.seen.length ? 'ok' : 'stop', d.seen.length ? 'Yes' : 'No, no test found');

        say = check('Check 2: is it cancelled?');
        const second = (await look('Show all', quick)).d;
        for (const l of second.seen) await point(l.at('cancelled'), l.isTestCancelled ? `Listing ${l.id} is cancelled, so it is not used` : 'Cancelled? No', 1800);
        if (!second.seen.length) await point(null, none + 'if it is cancelled.', 3000);
        say(second.id ? 'ok' : 'stop', second.id ? 'No' : second.seen.length ? second.why : none + 'this');

        say = check('Check 3: is a test linked?');
        const linked = second.id && (await look('Yes', quick)).rows.find(l => l.id === second.id);
        if (linked) await point(linked.at('testId'), linked.testId === p.testId ? 'Our Test ID is linked' : 'Another Test ID is linked', 1800);
        else await point(null, second.id ? 'No test is linked to this Listing ID.' : none + 'if a test is linked.', 2500);
        say(linked && linked.testId === p.testId ? 'ok' : 'stop', linked ? linked.testId === p.testId ? 'Yes, ours' : 'Yes, but another one' : second.id ? 'No' : none + 'this');

        say = check('Check 4: are the date and time the same?');
        const same = second.act === 'Already scheduled';
        if (linked) { await point(linked.at('start'), same ? 'Start, late joining and result are the same as in the sheet' : second.why, 2200); say(same ? 'ok' : 'stop', same ? 'Yes' : second.why); }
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
      if (!job) { done('do', 'not tested'); unmark(); foot.remove(); line.textContent = `${total} V-Tools refuses old dates, so the upload part needs a test that is already scheduled and has not started. There is none now.`; return line.textContent; }
      const name = `${job.p.title} (${show(job.p.start)})`, same = async () => JSON.stringify((await search([job.p]))[job.p.classId]), before = await same();
      await point(fileBox()?.box, `V-Tools refuses old dates, so this uses ${name}, which is already scheduled`, 3500);
      const file = makeCsv([{ ...job, p: withGrace([job.p], job.d.grace)[0] }]), rows = await sendToReview(fillTemplate(file, (await template(file, true)).cols), 'SAMPLE_TEST_do_not_confirm.csv', point);
      done('ok', name);
      done = step('Review page');
      const { bad } = checkReview(rows, [job]), confirm = await confirmButton();
      if (bad.length) throw new Error('The review page is not as expected: ' + bad.join('. '));
      host.className = 'left'; // off the Confirm changes button
      await point(confirm, 'Confirm changes is ready');
      done('ok', 'Confirm changes is ready');
      done = step('Your approval');
      line.textContent = 'Do you approve this upload? Please answer here, not on the page.';
      const asked = await askOwner(foot, `TEST. Nothing will be confirmed.\n\n${name}\n\nDo you approve?`, 'Yes, approve'), answer = asked.yes;
      host.className = '';
      unmark();
      if (!await leaveReview()) throw new Error('Could not leave the review page. Do not confirm. Refresh the page.');
      if (await same() !== before) throw new Error(`${job.p.title} changed in V-Tools during the test. Please look at it in V-Tools.`);
      await asked.end(`TEST finished. You answered ${answer ? 'Approve' : 'Reject'}. Nothing was changed in V-Tools.`);
      done('ok', answer ? 'Yes' : 'No');
      line.className = 'ok';
      line.textContent = `Test finished. ${total} ${answer ? 'In a real upload your Yes presses Confirm changes. This is a test, so I went back instead.' : 'You said No, so I went back.'} Nothing was changed.`;
      return line.textContent;
    } catch (e) {
      unmark(); foot.remove(); line.remove(); host.className = '';
      const now = steps.querySelector('.now'); if (now) now.className = 'stop';
      if (stepNow() && !await leaveReview()) e.message += ' The review page is still open: do not confirm, refresh the page.';
      throw e;
    }
  }

  root.querySelector('#check').onclick = startPage('Check test scheduling', 'Choose which exams to check. It looks for every test in V-Tools, makes the CSV in the work sheet and shows what is scheduled and what is not. It never uploads.', check, daysAndDates);
  root.querySelector('#schedule').onclick = startPage('Test schedule', 'Choose which exams to schedule. It does the full check first, then asks for the start times, then does the upload. It asks you again before anything is confirmed. Tests that are already scheduled keep their grace time.', ({ days, grace }) => schedule(days, grace, examsFrom(days)), daysAndGrace);
  root.querySelector('#auto').onclick = run(automation, 'Automation');
  root.querySelector('#practice').onclick = startPage('Test sample', 'Shows every step live on this page with real tests. Nothing is confirmed.', practice);
  root.querySelector('#close').onclick = () => clear('closed');
  root.querySelector('#min').onclick = () => { see('mini'); mini.focus(); };
  root.querySelector('#max').onclick = e => { const on = win.classList.toggle('max'), b = e.currentTarget; b.setAttribute('aria-pressed', on); b.title = on ? 'Normal size' : 'Maximize'; b.setAttribute('aria-label', b.title); };
  mini.onclick = () => see('box');
  // While something runs, the logo only makes the box small or big; it never stops the run. Otherwise it goes back to the menu (owner, 23-Dec-2026).
  logo.onclick = async () => {
    if (cutOff()) return;
    if (busy) return see(view === 'mini' ? 'box' : 'mini');
    if (view === 'mini') return see('box');
    clear(view === 'menu' ? 'closed' : 'menu');
    root.querySelector('#auto small').textContent = autoText(await auto());
    const { centre } = await tell('where');
    root.querySelector('#setup small').textContent = centre ? 'Centre: ' + centre : 'Not set up yet. Start here';
    const { bot } = await tg({ tg: 'state' });
    root.querySelector('#telegram small').textContent = bot ? `Connected: @${bot}` : 'Not connected. Approve from your phone';
  };
  root.querySelector('#setup').onclick = run(() => tell('setup page').then(() => ''), 'Sheets and centre');
  root.querySelector('#telegram').onclick = run(() => tg({ tg: 'settings' }).then(() => ''), 'Telegram');
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && view === 'menu') { see('closed'); logo.focus(); } });
  document.body.append(host);
})();
