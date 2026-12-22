// The page where the owner types the bot token and proves which Telegram account may approve.
const $ = id => document.getElementById(id);
const state = (text, cls = '') => { $('state').textContent = text; $('state').className = cls; };
const steps = shown => ['step1', 'step2', 'done'].forEach(id => { $(id).hidden = id !== shown; });

async function start() {
  const tg = await tgLoad();
  steps(tg.owner ? 'done' : 'step1');
  state(tg.owner ? `Connected: @${tg.bot} asks ${tg.name} for approval.` : 'Not connected yet.', tg.owner ? 'ok' : '');
}
$('step1').onsubmit = async e => {
  e.preventDefault();
  const button = e.target.querySelector('button'), token = $('token').value.trim();
  button.disabled = true;
  try {
    state('Checking the token...');
    const bot = await tgCheck(token), code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), at = {};
    $('token').value = ''; $('bot').textContent = '@' + bot; $('code').textContent = code;
    steps('step2'); state('Waiting for the code...');
    let who = null;
    const until = Date.now() + 10 * 60000;
    while (!who && Date.now() < until) who = await tgPair(token, code, at);
    if (!who) throw new Error('No code came in 10 minutes. Please start again.');
    await chrome.storage.local.set({ tg: { token, bot, ...who } });
    await tgSay('Connected. I will ask you here before any test is uploaded.');
    await start();
  } catch (err) { steps('step1'); state(err.message, 'stop'); } finally { button.disabled = false; }
};
$('try').onclick = () => tgSay('Test message. Telegram approval is connected.').then(() => state('Sent. Look in Telegram.', 'ok'), e => state(e.message, 'stop'));
$('off').onclick = async () => { await chrome.storage.local.remove('tg'); start(); };
start();
