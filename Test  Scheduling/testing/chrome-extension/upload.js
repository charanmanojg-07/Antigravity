// Works the V-Tools page the way a person does: choose file, Upload, read the review page, Confirm changes.
// Only panel.js calls these, after a click by the owner. `show(element, text)` lets the sample test point at each action before it happens.
// Everything is found by the words that are seen on the page (PARTS in changes.js), because V-Tools changes its hidden names (02-Jan-2027: all of them at once).
// PAGE is filled by panel.js: memory = what the owner answered before, ask = a question to the owner, learn = keeps a new word.
const PAGE = { memory: [], ask: async () => null, learn: async () => {} };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(find, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const x = find(); if (x) return x; }
  return null;
}
// The planner cannot go on by itself, and nothing was changed: the owner gets the file and uploads it by hand.
const byHand = text => Object.assign(new Error(text), { hand: true });
const main = () => document.querySelector('main') || document.body;
const visible = e => e.getClientRects().length > 0;
const all = (root, what) => [...root.querySelectorAll(what)].filter(visible);
const off = b => b.disabled || b.getAttribute('aria-disabled') === 'true';
// What a person reads on the page, line by line
const readLines = () => document.body.innerText.split('\n').map(cut).filter(Boolean);

// All parts of one kind: [{ text, el }]
const KINDS = {
  button: root => all(root, 'button, input[type=submit], input[type=button], [role=button]').filter(b => !b.querySelector('input, button')).map(el => ({ el, text: cut(el.textContent || el.value || el.getAttribute('aria-label') || el.title) })),
  link: root => all(root, 'a[href]').map(el => ({ el, text: cut(el.textContent) })),
  heading: root => all(root, 'h1, h2, h3, h4, h5, h6, [role=heading]').map(el => ({ el, text: cut(el.textContent) })),
  label: root => { // a field with its label. Without a label: the words inside the empty field
    const named = all(root, 'label').filter(l => l.control).map(l => ({ el: l.control, text: cut(l.textContent) }));
    return named.concat(all(root, 'input:not([type=file]), select, textarea').filter(el => !named.some(n => n.el === el)).map(el => ({ el, text: cut(el.getAttribute('aria-label') || el.placeholder) })).filter(x => x.text));
  }
};
// A heading that is not marked as one: any text on the page with exactly these words
const plainText = (key, root) => { const words = wordsOf(key, PAGE.memory); return [...root.querySelectorAll('*')].filter(e => !e.childElementCount && e.textContent.length < 80 && words.includes(plain(e.textContent)) && !e.closest('button, a, th, label, dl, li') && visible(e)).map(el => ({ el, text: cut(el.textContent) })); };

// Only what is certain by its words, otherwise null. Asks nothing.
function seen(key, root = main()) {
  const list = KINDS[PARTS[key][1]](root), { i } = choose(key, list.map(x => x.text), PAGE.memory);
  return (list[i] && wordsOf(key, PAGE.memory).includes(plain(list[i].text)) ? list[i].el : PARTS[key][1] === 'heading' && !fileBox() && plainText(key, root)[0]?.el) || null;
}
// The part, by its words or by its place, otherwise the owner is asked. Never returns nothing.
async function find(key, root = main()) {
  const sure = seen(key, root);
  if (sure) return sure;
  const list = KINDS[PARTS[key][1]](root), got = choose(key, list.map(x => x.text), PAGE.memory);
  if (got.fresh) { await PAGE.learn([nameOfPart(key), PARTS[key][2][0], list[got.i].text, 'Found by its place']); return list[got.i].el; }
  const el = await PAGE.ask(key, list, got.many);
  if (!el) throw byHand(`V-Tools has changed: I cannot find the ${PARTS[key][0]}. Nothing was changed.`);
  return el;
}
// The smallest area around an element that also holds what f looks for
const around = (el, f) => { let box = el.parentElement; while (box && box !== document.body && !f(box)) box = box.parentElement; return box || document.body; };

/** The tables with their headings: [{ el, heads, rows(), empty() }]. The headings and the rows can be two tables, one below the other. */
function tables(root = main()) {
  const list = all(root, 'table');
  return list.filter(t => t.querySelector('th')).map(el => {
    const line = [...el.querySelectorAll('tr')].filter(r => r.querySelector('th') && r.cells.length > 1).at(-1) || el.querySelector('tr'), heads = [...line.cells].map(c => cut(c.textContent));
    const lines = t => [...t.tBodies].flatMap(b => [...b.rows]).filter(r => r !== line && r.getAttribute('aria-hidden') !== 'true'), next = list[list.indexOf(el) + 1];
    const from = lines(el).length || !next || next.querySelector('th') ? el : next;
    return { el, heads, rows: () => lines(from).filter(r => r.cells.length === heads.length), empty: () => lines(from).some(r => r.cells.length === 1) };
  });
}
const tableWith = key => tables().find(t => choose(key, t.heads, PAGE.memory).i !== undefined);
// { key: number of the column }, by the headings
async function columns(table, keys) {
  const at = {};
  for (const key of keys) {
    let { i, many } = choose(key, table.heads, PAGE.memory);
    if (i === undefined) i = await PAGE.ask(key, table.heads.map((text, el) => ({ text, el })), many);
    if (!(i >= 0)) throw byHand(`V-Tools has changed: I cannot find the ${PARTS[key][0]}. Nothing was changed.`);
    at[key] = i;
  }
  return at;
}
const cellText = td => cut(td.textContent).replace(/^-$/, '');
// The lines of a cell, as a list or as lines of text
const cellLines = td => { const li = [...td.querySelectorAll('li')]; return (li.length ? li.map(l => l.textContent) : td.innerText.split('\n')).map(x => String(x).replace(/\s+/g, ' ').trim()).filter(x => x && x !== '-' && x !== 'No changes' && x !== 'No errors'); };

// The box for the file: the only one on the page, or the only one beside a button Upload
function fileBox() {
  const list = [...main().querySelectorAll('input[type=file]')], near = x => around(x, b => KINDS.button(b).some(y => !wordsOf('remove', PAGE.memory).includes(plain(y.text))));
  const mine = list.length === 1 ? list : list.filter(x => seen('upload', near(x)));
  return mine.length === 1 ? { input: mine[0], box: near(mine[0]) } : null;
}
// Is the page on the review or the error page?
// Its table says it best. Headings count only when the place for the CSV file is gone: the help text of the first step names the other steps too (seen on 02-Jan-2027).
function stepNow() {
  const has = (t, key) => choose(key, t.heads, PAGE.memory).i !== undefined, mine = tables().filter(t => !has(t, 'id'));
  if (mine.some(t => has(t, 'rowErrors'))) return 'wrong';
  if (mine.some(t => has(t, 'rowLog'))) return 'review';
  if (fileBox()) return '';
  const only = f => { const keys = ['wrong', 'review'].filter(f); return keys.length === 1 ? keys[0] : ''; }, texts = KINDS.heading(main()).map(x => x.text);
  return only(key => choose(key, texts, PAGE.memory).i !== undefined) || only(key => seen(key));
}
// Nobody has chosen a file or has an upload open, so an automatic run may start. A page that looks different counts as free: then the run says what is wrong.
const pageFree = () => { const f = fileBox(); return !stepNow() && !(f && (f.input.files.length || seen('remove', f.box))); };

// Sends the file to the review page. V-Tools changes nothing until Confirm. Returns the rows it shows.
async function sendToReview(csv, name, show = async () => {}) {
  if (stepNow()) throw new Error('V-Tools is not on its first step. Refresh the page and start again.');
  const first = fileBox();
  if (!first) throw byHand('V-Tools has changed: I cannot find the place for the CSV file. Nothing was changed.');
  const word = cut((await find('upload', first.box)).textContent), files = new DataTransfer(); // found before the file is chosen, because then other buttons come
  files.items.add(new File([csv], name, { type: 'text/csv' }));
  first.input.files = files.files;
  first.input.dispatchEvent(new Event('change', { bubbles: true }));
  const upload = () => KINDS.button(first.box.isConnected ? first.box : main()).find(b => plain(b.text) === plain(word) && !off(b.el))?.el;
  const up = await until(() => main().innerText.includes(name) && upload(), 5000);
  if (!up) throw byHand('V-Tools did not take the file. Nothing was changed.');
  await show(up, `Pressing ${word}`);
  const before = new Set(readLines());
  up.click();
  await wait(500);
  let back = 0, other = 0, step = '';
  const went = await until(() => {
    step = stepNow();
    back = fileBox() && upload() ? back + 1 : 0;
    other = !fileBox() && tables().length ? other + 1 : 0;
    return step || back > 15 || other > 30;
  }, 90000);
  if (!went || !step && back) {
    const said = readLines().filter(x => !before.has(x) && !/uploading/i.test(x)).slice(0, 3).join(' ');
    throw byHand(`V-Tools did not show the review page. Nothing was changed.${said ? ' V-Tools says: ' + said : ''}`);
  }
  if (!step) await find('review'); // a page with a table, but with another heading: the owner says if this is the review page
  if (step === 'wrong') {
    const errors = (await readTable('rowErrors')).map(r => ({ cls: r.cls, title: r.title, errors: r.lines }));
    throw Object.assign(new Error('V-Tools found errors, nothing was changed: ' + errors.flatMap(e => e.errors).join('; ')), { errors });
  }
  await find('review');
  return readTable('rowLog');
}

// All rows of the review or the error table, also when it has several pages: [{ cls, title, lines }]
async function readTable(key) {
  const table = tableWith(key) || tables()[0], out = [];
  if (!table) throw byHand('V-Tools has changed: the review page has no table. Nothing was changed.');
  const at = await columns(table, ['rowClass', 'rowTitle', key]), again = () => tables().find(t => t.heads.join() === table.heads.join());
  for (let page = 0; page < 200; page++) {
    const rows = again()?.rows() || [], first = rows[0]?.innerText;
    out.push(...rows.map(tr => ({ cls: cellText(tr.cells[at.rowClass]), title: cellText(tr.cells[at.rowTitle]), lines: cellLines(tr.cells[at[key]]) })));
    const next = seen('next');
    if (!next || off(next)) return out;
    next.click();
    if (!await until(() => { const now = again()?.rows()[0]; return now && now.innerText !== first; }, 5000)) break;
  }
  throw byHand('I could not read all pages of the review table. Nothing was changed.');
}

const sameDay = (value, day) => { const n = value.match(/\d+/g) || [], [y, m, d] = day.split('-'); return n.length === 3 && (n[0] === y ? n[1] === m && n[2] === d : n[2] === y && n[1] === m && n[0] === d); };
// Types into V-Tools' own search and returns the rows it shows, as listings with their cells on the page.
// want = Test linked: 'Show all' or 'Yes'.
async function searchOnPage(classId, from, to, want, show) {
  const press = (e, ...types) => types.forEach(t => e.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })));
  const field = await find('classId'), form = around(field, b => KINDS.label(b).length > 2 && KINDS.button(b).length);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, classId);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await show(field, 'Typing the Classroom ID');

  for (const [key, day, text] of [['from', from, 'From: 7 days before the exam'], ['to', to, 'To: 7 days after the exam']]) {
    const input = await find(key, form);
    if (!sameDay(input.value, day)) {
      press(input, 'mousedown', 'mouseup'); input.focus(); press(input, 'click');
      const open = () => all(document, '.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').at(-1); // the calendar of the library that V-Tools uses, the same on the old and the new page
      await until(open, 3000);
      for (let i = 0; i < 36 && open(); i++) { // turn the month pages until the day is there
        const cell = open().querySelector(`td.ant-picker-cell-in-view[title="${day}"]`);
        if (cell) { press(cell.firstElementChild, 'click'); break; }
        press(open().querySelector(open().querySelector('td.ant-picker-cell-in-view').title > day ? '.ant-picker-header-prev-btn' : '.ant-picker-header-next-btn'), 'click');
        await wait(150);
      }
      if (!await until(() => sameDay(input.value, day), 2000)) throw new Error(`V-Tools did not take the date ${day}. Refresh the page and try again.`);
    }
    await show(input, text);
  }

  const pick = await find('linked', form), frame = pick.closest('.ant-select') || pick, chosen = () => plain(pick.tagName === 'SELECT' ? pick.selectedOptions[0]?.textContent : frame.textContent);
  if (chosen() !== plain(want)) {
    if (pick.tagName === 'SELECT') { const o = [...pick.options].find(x => plain(x.textContent) === plain(want)); if (o) { pick.value = o.value; pick.dispatchEvent(new Event('change', { bubbles: true })); } }
    else {
      press(frame.querySelector('.ant-select-selector') || pick, 'mousedown', 'mouseup', 'click');
      const option = await until(() => all(document, '.ant-select-item-option').find(o => plain(o.textContent) === plain(want)), 3000);
      if (option) press(option, 'click');
    }
    if (!await until(() => chosen() === plain(want), 2000)) throw new Error(`V-Tools did not take Test linked = ${want}. Refresh the page and try again.`);
  }
  await show(frame, 'Test linked: ' + want);

  const go = await find('search', form);
  await show(go, 'Pressing Search');
  press(go, 'click');
  await wait(1000);
  const table = tableWith('id'), keys = ['id', 'rowClass', 'rowTitle', 'start', 'grace', 'result', 'testId', 'cancelled'];
  if (!table) throw new Error('V-Tools did not show the search result. Try again.');
  const at = await columns(table, keys), text = (tr, key) => cellText(tr.cells[at[key]]), time = s => ist(s.length === 16 ? s + ':00' : s);
  const mine = tr => { const day = text(tr, 'start').slice(0, 10).split('/').reverse().join('-'); return text(tr, 'rowClass').includes(classId) && day >= from && day <= to && (want !== 'Yes' || text(tr, 'testId')); };
  const rows = await until(() => { // until the old results are gone
    const now = tables().find(t => t.heads.join() === table.heads.join()), list = now?.rows() || [];
    return now && !all(main(), '.ant-spin-spinning, [aria-busy=true]').length && list.every(mine) && (list.length || now.empty()) && list;
  }, 20000);
  if (!rows) throw new Error('V-Tools did not show the search result. Try again.');
  return rows.map(tr => { // the joining grace time is in minutes on the new page, and a date with time on the old one
    const start = time(text(tr, 'start')), grace = text(tr, 'grace');
    return { at: key => tr.cells[at[key]], id: text(tr, 'id'), testTitle: text(tr, 'rowTitle'), testStartTime: start, joiningGraceTime: /^\d+$/.test(grace) ? start + grace * 6e4 : time(grace), resultDateTime: time(text(tr, 'result')),
      testId: text(tr, 'testId'), isTestCancelled: /^(yes|y|true)$/i.test(text(tr, 'cancelled')), entityState: 'ACTIVE' };
  });
}

// The button Confirm changes, ready to be pressed. Its words must be exact or approved by the owner, and the review heading must be there: the error page has a button with the same words.
async function confirmButton() {
  if (stepNow() !== 'review' || !seen('review')) throw new Error('The review page is no longer open. Nothing was confirmed.');
  const b = await find('confirm');
  if (off(b)) throw new Error('V-Tools does not allow Confirm changes. Nothing was confirmed.');
  return b;
}
// Pressed once only. Returns { ok, said }: what V-Tools says. Without ok, search V-Tools before doing anything else.
async function pressConfirm() {
  const b = await confirmButton(), before = new Set(readLines());
  b.click();
  let said = '';
  const fresh = () => { said = readLines().filter(x => !before.has(x)).join(' ').slice(0, 300); return said; };
  const ok = await until(() => /confirmed successfully/i.test(fresh()) ? 'yes' : /fail|unknown|no token|try again|error/i.test(said) && 'no', 60000);
  return { ok: ok === 'yes', said };
}

// Goes back from the review or error page to the first step without confirming, and takes the file out so nobody uploads it by accident. true = V-Tools is on its first step.
async function leaveReview() {
  const first = () => !stepNow() && fileBox();
  for (let i = 0; i < 3 && !first(); i++) {
    const back = seen('back');
    if (back && !off(back)) back.click();
    await until(first, 1500);
  }
  await wait(300);
  const now = first();
  if (now) seen('remove', now.box)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return !!now;
}
