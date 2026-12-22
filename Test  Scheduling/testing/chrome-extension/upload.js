// Works the V-Tools page the way a person does: choose file, Upload, read the review page, Confirm changes.
// Only panel.js calls these, after a click by the owner.
async function until(find, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) { const x = find(); if (x) return x; }
  return null;
}
const pageButton = (box, text) => [...document.querySelectorAll(box + ' button')].find(b => b.textContent.trim() === text && !b.disabled);

// Sends the file to the review page. V-Tools changes nothing until Confirm. Returns the rows it shows.
async function sendToReview(csv, name) {
  const input = document.querySelector('.bulk-upload-container input[type=file]');
  if (!input) throw new Error('V-Tools is not on its first step. Refresh the page and start again.');
  const files = new DataTransfer();
  files.items.add(new File([csv], name, { type: 'text/csv' }));
  input.files = files.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  const up = await until(() => document.querySelector('.bulk-upload-container').textContent.includes(name) && pageButton('.upload-button', 'Upload'), 5000);
  if (!up) throw new Error('V-Tools did not take the file. Nothing was changed.');
  up.click();
  const page = await until(() => document.querySelector('.confirm-changes-container, .validate-upload-container'), 45000);
  if (!page) throw new Error('V-Tools did not show the review page. Nothing was changed.');
  if (page.matches('.validate-upload-container')) throw new Error('V-Tools found errors, nothing was changed: ' + [...page.querySelectorAll('.error-list li')].map(l => l.textContent).join('; '));
  return [...page.querySelectorAll('tbody tr.custom-table-row')].map(tr => ({
    cls: tr.cells[1].textContent.trim(), title: tr.cells[2].textContent.trim(), lines: [...tr.cells[3].querySelectorAll('li')].map(l => l.textContent.trim()) }));
}

// Pressed once only. false = no success message seen, so search V-Tools before doing anything else.
async function pressConfirm() {
  const b = /Confirmation - Review Changes/.test(document.querySelector('.confirm-changes-container')?.textContent) && pageButton('.confirm-changes-container', 'Confirm changes');
  if (!b) throw new Error('The review page is no longer open. Nothing was confirmed.');
  b.click();
  return !!await until(() => /Changes confirmed successfully/.test(document.querySelector('.ant-message')?.textContent), 45000);
}

// Goes back from the review or error page to the first step without confirming. true = V-Tools is on its first step.
async function leaveReview() {
  const first = () => document.querySelector('.bulk-upload-container');
  for (let i = 0; i < 3 && !first(); i++) {
    const back = pageButton('.confirm-changes-container', 'Back') || pageButton('.validate-upload-container', 'Back');
    if (back) back.click();
    await until(first, 1000);
  }
  return !!first();
}
