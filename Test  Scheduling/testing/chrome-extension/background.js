importScripts('decide.js', 'telegram.js');

// Reads the planner sheet with the owner's own Google sign-in. This part only reads.
const read = (tab, range) => 'https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/gviz/tq?tqx=out:csv&headers=0&sheet=' +
  encodeURIComponent(tab) + '&range=' + range;
const PLACES = { plan: read('Upload Plan', 'A5:T500'), choice: read('Automation Control', 'A1:B3'), built: read('Upload Plan', 'C2:C3'), sample: read('Sample Tests', 'A4:T20') };

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!PLACES[msg]) return;
  fetch(PLACES[msg], { credentials: 'include', cache: 'no-store' })
    .then(async r => {
      if (!r.ok || !/csv/.test(r.headers.get('content-type') || '')) throw new Error('sheet');
      reply({ csv: await r.text() });
    })
    .catch(() => reply({ error: 'Cannot read the planner sheet. Open it in this Chrome with your Vedantu account, then try again.' }));
  return true; // the reply comes later
});

// Writes the Listing IDs into the VLC_Classroom_* tab and the Test Log through the Test Scheduling Planner Apps Script (only the owner's account can open it).
// Its address is in writer.js, which stays on this laptop and out of the public repository. Without that file, writing is off.
try { importScripts('writer.js'); } catch {}
const WRITER = self.WRITER_URL || '';
async function record({ record: tests }) {
  if (!WRITER) return { off: true };
  try {
    const { key } = await (await fetch(WRITER, { credentials: 'include', cache: 'no-store' })).json();
    return await (await fetch(WRITER, { method: 'POST', credentials: 'include', body: JSON.stringify({ key, tests }) })).json();
  } catch { return { error: 'The sheet could not be reached. Sign in to Google with your Vedantu account in this Chrome.' }; }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!Array.isArray(msg?.record)) return;
  record(msg).then(reply);
  return true;
});

// Telegram, for the panel on the V-Tools page. The panel never gets the token.
const TG = {
  ask: m => tgAsk(m.text), wait: tgWait, end: tgEnd, say: m => tgSay(m.text),
  state: async () => { const { owner, bot } = await tgLoad(); return { bot: owner ? bot : '' }; },
  settings: async () => { await chrome.runtime.openOptionsPage(); return {}; }
};
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || !Object.hasOwn(TG, msg.tg)) return;
  TG[msg.tg](msg).then(reply, e => reply({ error: e.message }));
  return true;
});

// From 18:10: the automatic run is due but no V-Tools page has started it, so tell the owner once.
chrome.alarms.create('late', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(async () => {
  const { auto, told } = await chrome.storage.local.get(['auto', 'told']), today = keyOf(Date.now());
  if (told === today || !autoDue(auto) || new Date(Date.now() + 198e5).getUTCMinutes() < 10) return;
  await chrome.storage.local.set({ told: today });
  await tgSay('The 6 PM run has not started. Open or refresh the V-Tools test scheduling page and sign in before 7 PM. It then starts by itself.').catch(() => {});
});
