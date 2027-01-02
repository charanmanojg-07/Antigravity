importScripts('decide.js', 'telegram.js');
// writer.js holds the address of the Apps Script web app (WRITER_URL) and, on the owner's laptop only, the owner's own sheet (MINE). It is not in the public repository.
try { importScripts('writer.js'); } catch {}
const WRITER = self.WRITER_URL || '';

// The sheets and the centre from the Set up page: { read, tab, centre (as shown), pick: { zones, centres }, work, control }. Without a set-up: the owner's own sheet, or nothing.
const myBook = async () => (await chrome.storage.local.get('book')).book || self.MINE || null;

// Reads the work sheet with the person's own Google sign-in. This part only reads.
const PLACES = { plan: ['Upload Plan', 'A5:U30000'], choice: ['Automation Control', 'A1:B3'], built: ['Upload Plan', 'C2:C3'], sample: ['Sample Tests', 'A4:T20'] };
async function read(what) {
  const book = await myBook(), [tab, range] = PLACES[what];
  if (!book) throw new Error('Not set up yet. Click the logo, then Sheets and centre.');
  if (what === 'choice' && !book.control) return '"Who uploads","' + NOBODY + '"'; // a work sheet without the tab Automation Control has no other automation
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${book.work}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}&range=${range}`, { credentials: 'include', cache: 'no-store' }).catch(() => null);
  if (!r || !r.ok || !/csv/.test(r.headers.get('content-type') || '')) throw new Error('Cannot read the work sheet. Open it in this Chrome with your Google account, then try again.');
  return r.text();
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!Object.hasOwn(PLACES, msg)) return;
  read(msg).then(csv => reply({ csv }), e => reply({ error: e.message }));
  return true; // the reply comes later
});

// Asks the Apps Script web app. It runs with the person's own Google account. A first call gets a one-time key.
async function sheet(body) {
  if (!WRITER) return { off: true, error: 'This copy has no connection to Google Sheets.' };
  const json = async (...x) => { const r = await fetch(WRITER, ...x); return JSON.parse(await r.text()); };
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(), 20000); // a large sheet takes a while, and Chrome stops a part that looks idle for 30 seconds
  try { return await askSheet(json, body); } finally { clearInterval(awake); }
}
async function askSheet(json, body) {
  let key;
  try { ({ key } = await json({ credentials: 'include', cache: 'no-store' })); } catch { return { allow: true, error: 'Google is not connected yet. Press Allow Google, then try again.' }; }
  try { return await json({ method: 'POST', credentials: 'include', body: JSON.stringify({ key, far: (await chrome.storage.local.get('far')).far, ...body }) }); } catch { return { error: 'The sheet did not answer. Please try again.' }; }
}
// The owner's own script knows its sheet, so MINE is not sent.
const saved = async () => (await chrome.storage.local.get('book')).book;

// Writes the Listing IDs into the VLC_Classroom_* tab and the Test Log.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!Array.isArray(msg?.record)) return;
  saved().then(book => sheet({ book, tests: msg.record, span: msg.span, more: msg.more })).then(reply);
  return true;
});
// Makes the CSV as a tab VLC_Classroom_* in the work sheet, before any upload (owner, 23-Dec-2026).
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!Array.isArray(msg?.rows)) return;
  saved().then(book => sheet({ do: 'csv', book, tests: msg.rows, span: msg.span })).then(reply);
  return true;
});
// Keeps the start times the owner chose (Test Log) and fills the Upload Plan again with them.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!Array.isArray(msg?.times)) return;
  saved().then(book => sheet({ do: 'times', book, tests: msg.times })).then(reply);
  return true;
});
// Fills the Upload Plan again from the test sheet, so that a run at any time works with today's sheet. The owner's own sheet is also filled at 10:00 and 17:00, so there a failed refresh is no reason to stop.
// need = a heading of the test sheet that was not found, with the headings that are there: the panel asks the owner.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg !== 'fresh') return;
  saved().then(async book => { const got = book || self.MINE ? await sheet({ do: 'build', book }) : {}; reply(got.need ? got : book && got.error ? { error: got.error } : { csv: '' }); });
  return true;
});
// The tab "V-Tools Changes" of the work sheet: what changed in V-Tools or in the test sheet, and what the owner answered (owner, 02-Jan-2027). Adds the new rows and returns all of them.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!Array.isArray(msg?.changes)) return;
  saved().then(book => sheet({ do: 'changes', book, add: msg.changes })).then(reply);
  return true;
});
// The Set up page: connect a test sheet, get the work sheet ready, add an uploaded classroom list to it. Only from the extension's own page.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!['connect', 'setup', 'classes'].includes(msg?.do) || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  sheet({ do: msg.do, book: msg.book, list: msg.list }).then(reply);
  return true;
});
// openerTabId: the Back button on that page returns to the V-Tools tab it was opened from.
const openPage = (part, from) => chrome.tabs.create({ url: chrome.runtime.getURL('options.html') + part, ...(from ? { openerTabId: from.id } : {}) });
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg === 'where') { myBook().then(b => reply({ centre: b?.centre || '' })); return true; }
  if (msg === 'setup page') { openPage('', sender.tab).then(() => reply({}), e => reply({ error: e.message })); return true; }
  if (msg === 'allow') { chrome.tabs.create({ url: WRITER + '?page=1' }).then(() => reply({}), e => reply({ error: e.message })); return true; }
});
chrome.runtime.onInstalled.addListener(async ({ reason }) => { if (reason === 'install' && !await myBook()) openPage(''); });

// A message to the owner: in Telegram, or as a Windows notification when Telegram is not connected or does not answer.
async function say(text) {
  let got;
  try { for (const part of parts(text)) got = await tgSay(part); } catch { got = { off: true }; }
  if (got.off) await chrome.notifications.create({ type: 'basic', iconUrl: 'icon128.png', title: 'Test Scheduling Planner', message: text.slice(0, 300) });
  return got;
}

// Telegram, for the panel on the V-Tools page. The panel never gets the token.
const TG = {
  ask: m => tgAsk(m.text), choice: tgChoice, form: m => tgForm(m.form), wait: tgWait, end: tgEnd, say: m => say(m.text),
  state: async () => { const { owner, bot } = await tgLoad(); return { bot: owner ? bot : '' }; },
  settings: async (m, from) => { await openPage('#telegram', from); return {}; }
};
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || !Object.hasOwn(TG, msg.tg)) return;
  TG[msg.tg](msg, sender.tab).then(reply, e => reply({ error: e.message }));
  return true;
});

// 10 minutes after the chosen time: the automatic run is due but no V-Tools page has started it, so tell the owner once.
chrome.alarms.create('late', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(async () => {
  const { auto, told } = await chrome.storage.local.get(['auto', 'told']), today = keyOf(Date.now());
  if (told === today || !autoDue(auto) || autoLate(auto) < 10) return;
  await chrome.storage.local.set({ told: today });
  const [h, m] = autoAt(auto).split(':'), end = h === '23' ? 'midnight' : clock(String(Number(h) + 1).padStart(2, '0') + ':' + m);
  await say(`The ${clock(autoAt(auto))} run has not started. Open or refresh the V-Tools test scheduling page and sign in before ${end}. It then starts by itself.`).catch(() => {});
});
