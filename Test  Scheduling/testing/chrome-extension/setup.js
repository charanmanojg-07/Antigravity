// The set-up page, part 1: Google, the test sheet, the zones and centres (owner, 30-Dec-2026: first the zones, all or some, then their centres, all or some) and the work sheet. Everything is kept in this Chrome only.
(() => {
  const $ = id => document.getElementById(id), form = $('sheets'), say = $('said');
  const tell = (text, cls = '') => { say.textContent = text; say.className = cls; say.scrollIntoView({ block: 'nearest' }); };
  const idOf = link => (String(link).trim().match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/) || [])[1] || '';
  const linkOf = id => 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
  const ask = async msg => { const got = await chrome.runtime.sendMessage(msg); if (!got || got.error) { $('allow').hidden = !got?.allow; throw new Error(got?.error || 'The extension did not answer. Reload this page.'); } $('allow').hidden = true; return got; };
  let waiting = null; // a classroom list uploaded before Save: the work sheet may not exist yet
  let found = null; // { read, title, tabs } of the connected test sheet
  const busy = f => async e => {
    e?.preventDefault();
    const all = [...form.querySelectorAll('button')], was = all.map(b => b.disabled);
    all.forEach(b => { b.disabled = true; });
    try { await f(); all.forEach((b, i) => { b.disabled = was[i]; }); } catch (err) { all.forEach((b, i) => { b.disabled = was[i]; }); tell(err.message, 'stop'); }
  };
  const forget = () => { found = null; for (const id of ['step-tab', 'step-zone', 'step-centre', 'step-work']) $(id).hidden = true; };
  const tab = () => found.tabs[$('tab').value], tests = n => ' (' + n + (n === 1 ? ' test)' : ' tests)'), sum = list => list.reduce((n, c) => n + c.tests, 0);
  const list = x => x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x.at(-1) : x[0] || '';
  const way = name => form.querySelector('input[name=' + name + ']:checked')?.value, setWay = (name, v) => form.querySelectorAll('input[name=' + name + ']').forEach(x => { x.checked = x.value === v; });
  const ticked = id => [...$(id).querySelectorAll('input:checked')].map(x => x.value);
  const tick = (value, text, more, on) => { const l = document.createElement('label'), x = document.createElement('input'), n = document.createElement('span'); x.type = 'checkbox'; x.value = value; x.checked = on; n.textContent = more; l.append(x, text, n); return l; };
  const zoned = () => tab().centres.some(c => c.zone), zoneName = z => z || 'No zone';

  // What is chosen now: { zones, centres }, null = all of them. Or a sentence that says what is missing.
  function chosen() {
    const zones = !zoned() || way('zones') === 'all' ? null : ticked('zones'), centres = way('centres') === 'all' ? null : ticked('centres');
    if (zoned() && !way('zones') || zones && !zones.length) return 'Please choose the zones.';
    return !way('centres') || centres && !centres.length ? 'Please choose the centres.' : { zones, centres };
  }
  function label({ zones, centres }) {
    if (centres) return centres.length > 4 ? centres.slice(0, 3).join(', ') + ' and ' + (centres.length - 3) + ' more centres' : list(centres);
    return zones ? (zones.length > 1 ? 'All centres of the zones ' : 'All centres of the zone ') + list(zones.map(zoneName)) : 'All centres';
  }
  const inZones = zones => tab().centres.filter(c => !zones || zones.includes(c.zone || ''));
  // Step 2: the zones of the tab. want = what was saved before
  function drawZones(want = {}) {
    const all = [...new Set(tab().centres.map(c => c.zone || ''))].sort(), only = want.centres && !want.zones ? null : want.zones;
    $('zones').replaceChildren(...all.map(z => { const mine = inZones([z]); return tick(z, zoneName(z), ' (' + mine.length + (mine.length === 1 ? ' centre, ' : ' centres, ') + sum(mine) + ' tests)', only ? only.includes(z) : all.length === 1); }));
    setWay('zones', want.zones === null ? 'all' : only || all.length === 1 ? 'some' : '');
    $('step-zone').hidden = !zoned();
    drawCentres(want.centres, want.centres === null);
  }
  // Step 3: the centres of the chosen zones. Ticks that are there stay.
  function drawCentres(want = ticked('centres'), every = way('centres') === 'all') {
    const zones = !zoned() || way('zones') === 'all' ? null : ticked('zones'), some = zoned() && (!way('zones') || zones && !zones.length), mine = some ? [] : inZones(zones), out = [];
    let zone;
    for (const c of [...mine].sort((a, b) => (a.zone || '') < (b.zone || '') ? -1 : (a.zone || '') > (b.zone || '') ? 1 : a.name < b.name ? -1 : 1)) {
      if (zoned() && c.zone !== zone) { zone = c.zone; const b = document.createElement('b'); b.textContent = 'Zone: ' + zoneName(zone); out.push(b); }
      out.push(tick(c.name, c.name, tests(c.tests), mine.length === 1 || (want || []).includes(c.name)));
    }
    $('centres').replaceChildren(...out);
    $('all-centres').textContent = zoned() && zones ? 'All centres of ' + (zones.length === 1 ? 'this zone' : 'these zones') + ' (' + mine.length + ')' : 'All centres (' + mine.length + ')';
    if (!every && (mine.length === 1 || want?.length)) setWay('centres', 'some'); else if (every) setWay('centres', 'all');
    $('where').textContent = 'Read from the tab ' + tab().tab + '. The centre names are in column ' + tab().column + ', under the heading in row ' + tab().row + '.';
    $('step-centre').hidden = some;
    draw();
  }
  function draw() {
    $('zones').hidden = way('zones') !== 'some';
    $('centres').hidden = way('centres') !== 'some';
    const pick = chosen(), ok = typeof pick !== 'string';
    $('step-work').hidden = !ok;
    if (ok) { const mine = inZones(pick.zones).filter(c => !pick.centres || pick.centres.includes(c.name)); $('sum').textContent = 'Chosen: ' + label(pick) + '. ' + mine.length + (mine.length === 1 ? ' centre, ' : ' centres, ') + sum(mine) + ' tests in the sheet.'; }
  }
  // Set-ups made before version 1.10 have one centre and no pick.
  const savedPick = book => book.pick || (book.centre ? { centres: [book.centre] } : {});
  async function connect(book = {}) {
    const read = idOf($('read').value);
    if (!read) throw new Error('This is not a Google Sheets link. Open the test sheet and copy the whole address from the top of Chrome.');
    forget();
    tell('Reading the test sheet...');
    found = { read, ...await ask({ do: 'connect', book: { read } }) };
    $('tab').replaceChildren(...found.tabs.map((t, i) => new Option(t.tab, i)));
    $('tab').value = Math.max(0, found.tabs.findIndex(t => t.tab === book.tab));
    $('step-tab').hidden = found.tabs.length < 2;
    const want = savedPick(book);
    if (want.centres && !want.zones && zoned()) want.zones = [...new Set(tab().centres.filter(c => want.centres.includes(c.name)).map(c => c.zone || ''))]; // the zone of the centre from before
    drawZones(want);
    tell('Connected: ' + found.title + '. ' + (zoned() ? 'Now choose the zones, then the centres.' : 'Now choose the centres.'), 'ok');
  }
  async function save() {
    const link = $('work').value.trim(), work = idOf(link);
    if (!found || found.read !== idOf($('read').value)) throw new Error('Press Connect first.');
    const pick = chosen();
    if (typeof pick === 'string') throw new Error(pick);
    const centre = label(pick);
    if (link && !work) throw new Error('The work sheet is not a Google Sheets link. Copy the whole address, or leave it empty to get a new sheet.');
    tell('Getting the work sheet ready. This can take a minute...');
    const book = { read: found.read, tab: tab().tab, centre, pick, work }, got = await ask({ do: 'setup', book });
    await chrome.storage.local.set({ book: { ...book, work: got.work, control: got.control, readTitle: found.title, workTitle: got.title } });
    await show();
    if (waiting) await addList(waiting);
    tell('Saved. Chosen: ' + centre + '. ' + (got.had?.length ? 'These sheets already exist, working on them: ' + list(got.had) + '. ' : '') + (got.made?.length ? 'New sheets made: ' + list(got.made) + '. ' : '') + got.built + '.' + (got.undated ? ' ' + got.undated + ' test(s) have no proper date in the test sheet and are left out.' : ''), 'ok');
  }
  async function show() {
    const { book } = await chrome.storage.local.get('book');
    $('now').hidden = !book;
    form.hidden = !!book;
    placeList(!book);
    $('list-said').textContent = '';
    if (!book) return;
    $('now-centre').textContent = book.pick?.centres ? list(book.pick.centres) : book.centre;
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
  $('tab').onchange = () => drawZones();
  form.addEventListener('change', e => { if (e.target.name === 'zones' || e.target.closest('#zones')) { draw(); drawCentres(); } else if (e.target.name === 'centres' || e.target.closest('#centres')) draw(); });
  form.onsubmit = busy(save);
  // The classroom list, below the saved sheets: a sample, and an upload that goes into the work sheet at once.
  const SAMPLE = [['Classroom Name', 'Classroom ID'], ['Sankalp-JEE-WD-YourCentre-(26-27)-A', '68adxxxxxxxxxxxxxxxxxxxx'], ['Sankalp-JEE-WD-YourCentre-(26-27)-B', '69b1xxxxxxxxxxxxxxxxxxxx']];
  SAMPLE.forEach((r, i) => { const tr = $('sample-table').insertRow(); r.forEach(x => { const c = document.createElement(i ? 'td' : 'th'); c.textContent = x; tr.append(c); }); });
  // Its place: the step after the centres while they are chosen (owner, 30-Dec-2026), below the saved sheets afterwards.
  function placeList(choosing) {
    if (choosing) $('sum').after($('list')); else $('now').append($('list'));
    $('list-step').hidden = $('list-skip').hidden = !choosing;
  }
  const note = (text, cls = '') => { $('list-said').textContent = text; $('list-said').className = cls; };
  async function addList(rows) {
    waiting = null;
    try {
      note('Adding ' + rows.length + (rows.length === 1 ? ' classroom' : ' classrooms') + ' to your work sheet...');
      const { book } = await chrome.storage.local.get('book'), got = await ask({ do: 'classes', book, list: rows }), old = rows.length - got.fresh;
      note('Added to your work sheet, in the tab Batch List: ' + got.fresh + ' new' + (old ? ', ' + old + ' already there' : '') + '. The list now has ' + got.total + (got.total === 1 ? ' classroom.' : ' classrooms.') + (got.built ? ' The Upload Plan is updated too.' : ' The Upload Plan is updated at the next run.'), 'ok');
    } catch (err) { note('The classroom list was not added: ' + err.message + ' Please press Upload CSV again.', 'stop'); }
  }
  $('sample').onclick = () => { const open = $('sample-box').hidden; $('sample-box').hidden = !open; $('sample').setAttribute('aria-expanded', open); };
  $('sample-file').onclick = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([SAMPLE.map(r => r.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' }));
    a.href = url; a.download = 'Classroom list sample.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  $('upload').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    waiting = null; // the new file takes the place of the one before
    $('upload').disabled = $('change').disabled = true;
    try {
      const { rows, bad } = batchList(await f.text());
      if (bad.length) throw new Error(bad.slice(0, 3).join('. ') + (bad.length > 3 ? ' and ' + (bad.length - 3) + ' more rows' : '') + '. Nothing was added.');
      if (!rows.length) throw new Error('This file has no classrooms. Nothing was added.');
      if (!form.hidden) { waiting = rows; note(f.name + ' is checked: ' + rows.length + (rows.length === 1 ? ' classroom.' : ' classrooms.') + ' It goes into your work sheet when you press Save.', 'ok'); } else await addList(rows);
    } catch (err) { note(err.message, 'stop'); }
    $('upload').disabled = $('change').disabled = false;
  };
  $('allow').onclick = async () => { await chrome.runtime.sendMessage('allow'); tell('Allow it in the new tab, then come back and press Connect again.'); };
  $('change').onclick = async () => { const { book } = await chrome.storage.local.get('book'); $('now').hidden = true; form.hidden = false; placeList(true); note(''); await busy(() => connect(book))(); };
  show();
})();
