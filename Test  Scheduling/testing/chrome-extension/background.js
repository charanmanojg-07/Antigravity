// Reads the TESTING tab of the planner sheet with the owner's own Google sign-in. Reading is all it does.
const PLAN = 'https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/gviz/tq?tqx=out:csv&headers=0&sheet=' +
  encodeURIComponent('TESTING - Upload Plan') + '&range=A5:T500';

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg !== 'plan') return;
  fetch(PLAN, { credentials: 'include', cache: 'no-store' })
    .then(async r => {
      if (!r.ok || !/csv/.test(r.headers.get('content-type') || '')) throw new Error('sheet');
      reply({ csv: await r.text() });
    })
    .catch(() => reply({ error: 'Cannot read the planner sheet. Open it in this Chrome with your Vedantu account, then try again.' }));
  return true; // the reply comes later
});
