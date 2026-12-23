// Works the V-Tools page the way a person does: choose file, Upload, read the review page, Confirm changes.
// Only panel.js calls these, after a click by the owner. `show(element, text)` lets the sample test point at each action before it happens.
async function until(find, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) { const x = find(); if (x) return x; }
  return null;
}
const pageButton = (box, text) => [...document.querySelectorAll(box + ' button')].find(b => b.textContent.trim() === text && !b.disabled);

// Sends the file to the review page. V-Tools changes nothing until Confirm. Returns the rows it shows.
async function sendToReview(csv, name, show = async () => {}) {
  const input = document.querySelector('.bulk-upload-container input[type=file]');
  if (!input) throw new Error('V-Tools is not on its first step. Refresh the page and start again.');
  const files = new DataTransfer();
  files.items.add(new File([csv], name, { type: 'text/csv' }));
  input.files = files.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  const up = await until(() => document.querySelector('.bulk-upload-container').textContent.includes(name) && pageButton('.upload-button', 'Upload'), 5000);
  if (!up) throw new Error('V-Tools did not take the file. Nothing was changed.');
  await show(up, 'Pressing Upload');
  up.click();
  const page = await until(() => document.querySelector('.confirm-changes-container, .validate-upload-container'), 45000);
  if (!page) throw new Error('V-Tools did not show the review page. Nothing was changed.');
  if (page.matches('.validate-upload-container')) {
    const errors = [...page.querySelectorAll('tr.validation-table-row')].map(tr => ({ cls: tr.cells[2].textContent.trim(), title: tr.cells[3].textContent.trim(), errors: [...tr.querySelectorAll('.error-list li')].map(l => l.textContent.trim()) }));
    throw Object.assign(new Error('V-Tools found errors, nothing was changed: ' + errors.flatMap(e => e.errors).join('; ')), { errors });
  }
  return [...page.querySelectorAll('tbody tr.custom-table-row')].map(tr => ({
    cls: tr.cells[1].textContent.trim(), title: tr.cells[2].textContent.trim(), lines: [...tr.cells[3].querySelectorAll('li')].map(l => l.textContent.trim()) }));
}

// Types into V-Tools' own search ("Download the test details") and returns the rows it shows, as listings with their table row.
// want = Test Linked: 'Show All' or 'Yes'.
async function searchOnPage(classId, from, to, want, show) {
  const form = document.querySelector('.download-section');
  if (!form) throw new Error('V-Tools is not on its first step. Refresh the page and start again.');
  const press = (e, ...types) => types.forEach(t => e.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })));
  const field = form.querySelector('input[name=classroomId]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, classId);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await show(field, 'Typing the Classroom ID');

  for (const [hint, day, text] of [['From', from, '7 days before the exam'], ['To', to, '7 days after the exam']]) {
    const input = form.querySelector(`input[placeholder=${hint}]`);
    if (input.value !== day) {
      press(input, 'mousedown', 'mouseup'); input.focus(); press(input, 'click');
      const open = () => [...document.querySelectorAll('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')].at(-1);
      await until(open, 3000);
      for (let i = 0; i < 36 && open(); i++) { // turn the month pages until the day is there
        const cell = open().querySelector(`td.ant-picker-cell-in-view[title="${day}"]`);
        if (cell) { press(cell.firstElementChild, 'click'); break; }
        press(open().querySelector(open().querySelector('td.ant-picker-cell-in-view').title > day ? '.ant-picker-header-prev-btn' : '.ant-picker-header-next-btn'), 'click');
        await new Promise(r => setTimeout(r, 150));
      }
      if (!await until(() => input.value === day, 2000)) throw new Error(`V-Tools did not take the date ${day}. Refresh the page and try again.`);
    }
    await show(input, `${hint}: ${text}`);
  }

  const linked = () => form.querySelector('.ant-select-selection-item');
  if (linked().textContent !== want) {
    press(form.querySelector('.ant-select-selector'), 'mousedown', 'mouseup', 'click');
    const option = await until(() => [...document.querySelectorAll('.ant-select-item-option')].find(o => o.textContent === want), 3000);
    if (option) press(option, 'click');
    if (!await until(() => linked().textContent === want, 2000)) throw new Error(`V-Tools did not take Test Linked = ${want}. Refresh the page and try again.`);
  }
  await show(linked(), 'Test Linked: ' + want);

  const go = pageButton('.search-button', 'Search');
  await show(go, 'Pressing Search');
  press(go, 'click');
  await new Promise(r => setTimeout(r, 1000));
  const area = document.querySelector('.search-results'), text = (tr, i) => tr.cells[i].textContent.trim().replace(/^-$/, '');
  const mine = tr => { const day = text(tr, 4).slice(0, 10).split('/').reverse().join('-'); return text(tr, 1).includes(classId) && day >= from && day <= to && (want !== 'Yes' || text(tr, 11)); };
  const rows = await until(() => { // until the old results are gone
    const now = [...area.querySelectorAll('tr.validation-table-row')];
    return !area.querySelector('.ant-spin-spinning') && now.every(mine) && (now.length || area.querySelector('.ant-empty, .ant-table-placeholder')) && now;
  }, 20000);
  if (!rows) throw new Error('V-Tools did not show the search result. Try again.');
  return rows.map(tr => ({ tr, id: text(tr, 0), testTitle: text(tr, 2), testStartTime: ist(text(tr, 4) + ':00'), joiningGraceTime: ist(text(tr, 5) + ':00'), resultDateTime: ist(text(tr, 6) + ':00'),
    testId: text(tr, 11), isTestCancelled: text(tr, 12) === 'Yes', entityState: 'ACTIVE' }));
}

// Pressed once only. false = no success message seen, so search V-Tools before doing anything else.
async function pressConfirm() {
  const b = /Confirmation - Review Changes/.test(document.querySelector('.confirm-changes-container')?.textContent) && pageButton('.confirm-changes-container', 'Confirm changes');
  if (!b) throw new Error('The review page is no longer open. Nothing was confirmed.');
  b.click();
  return !!await until(() => /Changes confirmed successfully/.test(document.querySelector('.ant-message')?.textContent), 45000);
}

// Goes back from the review or error page to the first step without confirming, and takes the file out so nobody uploads it by accident. true = V-Tools is on its first step.
async function leaveReview() {
  const first = () => document.querySelector('.bulk-upload-container');
  for (let i = 0; i < 3 && !first(); i++) {
    const back = pageButton('.confirm-changes-container', 'Back') || pageButton('.validate-upload-container', 'Back');
    if (back) back.click();
    await until(first, 1000);
  }
  await new Promise(r => setTimeout(r, 300));
  first()?.querySelector('button[title="Remove file"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return !!first();
}
