// The set-up page, part 1: Google, the test sheet, the centre and the work sheet. Everything is kept in this Chrome only.
(() => {
  const $ = id => document.getElementById(id), form = $('sheets'), say = $('said');
  const tell = (text, cls = '') => { say.textContent = text; say.className = cls; say.scrollIntoView({ block: 'nearest' }); };
  const idOf = link => (String(link).trim().match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/) || [])[1] || '';
  const linkOf = id => 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
  const ask = async msg => { const got = await chrome.runtime.sendMessage(msg); if (!got || got.error) { $('allow').hidden = !got?.allow; throw new Error(got?.error || 'The extension did not answer. Reload this page.'); } $('allow').hidden = true; return got; };
  let found = null; // { read, title, tabs } of the connected test sheet
  const busy = f => async e => {
    e?.preventDefault();
    const all = [...form.querySelectorAll('button')], was = all.map(b => b.disabled);
    all.forEach(b => { b.disabled = true; });
    try { await f(); all.forEach((b, i) => { b.disabled = was[i]; }); } catch (err) { all.forEach((b, i) => { b.disabled = was[i]; }); tell(err.message, 'stop'); }
  };
  const forget = () => { found = null; $('step-centre').hidden = $('step-work').hidden = true; };

  function centres(want) {
    const t = found.tabs[$('tab').value];
    $('centre').replaceChildren(new Option('Choose your centre', ''), ...t.centres.map(c => new Option(c.name + ' (' + c.tests + ' tests)', c.name)));
    $('centre').value = t.centres.some(c => c.name === want) ? want : t.centres.length === 1 ? t.centres[0].name : '';
    $('where').textContent = 'Read from the tab ' + t.tab + '. The centre names are in column ' + t.column + ', under the heading in row ' + t.row + '.';
  }
  async function connect(book = {}) {
    const read = idOf($('read').value);
    if (!read) throw new Error('This is not a Google Sheets link. Open the test sheet and copy the whole address from the top of Chrome.');
    forget();
    tell('Reading the test sheet...');
    found = { read, ...await ask({ do: 'connect', book: { read } }) };
    $('tab').replaceChildren(...found.tabs.map((t, i) => new Option(t.tab, i)));
    $('tab').value = Math.max(0, found.tabs.findIndex(t => t.tab === book.tab));
    $('tabs').hidden = found.tabs.length < 2;
    centres(book.centre);
    $('step-centre').hidden = $('step-work').hidden = false;
    tell('Connected: ' + found.title + '. Now choose the centre.', 'ok');
  }
  async function save() {
    const centre = $('centre').value, link = $('work').value.trim(), work = idOf(link);
    if (!found || found.read !== idOf($('read').value)) throw new Error('Press Connect first.');
    if (!centre) throw new Error('Please choose your centre.');
    if (link && !work) throw new Error('The work sheet is not a Google Sheets link. Copy the whole address, or leave it empty to get a new sheet.');
    tell('Getting the work sheet ready. This can take a minute...');
    const book = { read: found.read, tab: found.tabs[$('tab').value].tab, centre, work }, got = await ask({ do: 'setup', book });
    await chrome.storage.local.set({ book: { ...book, work: got.work, control: got.control, readTitle: found.title, workTitle: got.title } });
    await show();
    const list = x => x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x.at(-1) : x[0];
    tell('Saved. ' + centre + ' is now your centre. ' + (got.had?.length ? 'These sheets already exist, working on them: ' + list(got.had) + '. ' : '') + (got.made?.length ? 'New sheets made: ' + list(got.made) + '. ' : '') + got.built + '.' + (got.undated ? ' ' + got.undated + ' test(s) have no proper date in the test sheet and are left out.' : ''), 'ok');
  }
  async function show() {
    const { book } = await chrome.storage.local.get('book');
    $('now').hidden = !book;
    form.hidden = !!book;
    if (!book) return;
    $('now-centre').textContent = book.centre;
    for (const [id, name] of [['read', 'readTitle'], ['work', 'workTitle']]) { $(id).value = linkOf(book[id]); $('now-' + id).textContent = book[name]; $('now-' + id).href = linkOf(book[id]); }
  }
  // Back: shows the V-Tools tab this page was opened from, or opens V-Tools, and closes this tab.
  $('back').onclick = async () => {
    const me = await chrome.tabs.getCurrent();
    try { await chrome.tabs.update(me.openerTabId, { active: true }); } catch { await chrome.tabs.create({ url: 'https://tools.vedantu.com/tools/classroom-bulk-test-scheduling' }); }
    await chrome.tabs.remove(me.id);
  };
  $('connect').onclick = busy(() => connect());
  $('read').oninput = forget;
  $('tab').onchange = () => centres($('centre').value);
  form.onsubmit = busy(save);
  $('allow').onclick = async () => { await chrome.runtime.sendMessage('allow'); tell('Allow it in the new tab, then come back and press Connect again.'); };
  $('change').onclick = async () => { const { book } = await chrome.storage.local.get('book'); $('now').hidden = true; form.hidden = false; await busy(() => connect(book))(); };
  show();
})();
