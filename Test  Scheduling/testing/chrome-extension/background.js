// Reads the planner sheet with the owner's own Google sign-in. Reading is all it does.
const read = (tab, range) => 'https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/gviz/tq?tqx=out:csv&headers=0&sheet=' +
  encodeURIComponent(tab) + '&range=' + range;
const PLACES = { plan: read('TESTING - Upload Plan', 'A5:T500'), choice: read('Automation Control', 'A1:B3'), built: read('TESTING - Upload Plan', 'C2:C3'), sample: read('TESTING - Sample', 'A4:T20') };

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
