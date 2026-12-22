// Telegram approval with the owner's own bot for test scheduling (not the attendance bot). Runs only inside the extension.
// The token stays in this Chrome (chrome.storage), never in the code, the sheet or on the V-Tools page.
const TG_KEYS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const tgRandom = n => [...crypto.getRandomValues(new Uint32Array(n))].map(x => TG_KEYS[x % TG_KEYS.length]).join('');
const tgLoad = async () => (await chrome.storage.local.get('tg')).tg || {};
const tgSave = async more => { const tg = { ...await tgLoad(), ...more }; await chrome.storage.local.set({ tg }); return tg; };

async function tgCall(token, method, body = {}) {
  let r, j;
  try {
    r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    j = await r.json();
  } catch { throw new Error('Telegram cannot be reached. Check the internet.'); } // never show the address: the token is in it
  if (j.ok) return j.result;
  if (r.status === 401 || r.status === 404) throw new Error('Telegram does not accept this token.');
  if (r.status === 409) throw new Error('This bot is being used somewhere else at the same time.');
  throw new Error('Telegram refused the message.');
}

// Step 1 of connecting: is the token right, and is the bot free? Changes nothing on the bot.
async function tgCheck(token) {
  if (!/^\d{6,}:[\w-]{30,}$/.test(token)) throw new Error('This does not look like a bot token. Copy the whole line from BotFather.');
  const me = await tgCall(token, 'getMe');
  if ((await tgCall(token, 'getWebhookInfo')).url) throw new Error(`@${me.username} already works for another automation (the attendance bot does). Please use the new bot.`);
  return me.username;
}
// Step 2: only the person who sends this code to the bot becomes the owner. null = not yet.
async function tgPair(token, code, at) {
  const got = await tgCall(token, 'getUpdates', { offset: at.offset, timeout: 20, allowed_updates: ['message'] });
  for (const u of got) {
    at.offset = u.update_id + 1;
    const m = u.message;
    if (m && m.chat.type === 'private' && String(m.text).trim() === code) return { owner: m.from.id, name: m.from.first_name || 'you', offset: at.offset };
  }
  return null;
}

const tgOpen = {}, tgAnswers = {}; let tgPolling = null;
async function tgSay(text, buttons) {
  const { token, owner } = await tgLoad();
  if (!owner) return { off: true };
  const m = await tgCall(token, 'sendMessage', { chat_id: owner, text: text.slice(0, 4000), ...(buttons && { reply_markup: { inline_keyboard: [buttons] } }) });
  return { id: m.message_id };
}
async function tgAsk(text) {
  const key = tgRandom(16);
  return { key, ...await tgSay(text, [{ text: '✅ Approve', callback_data: 'ok:' + key }, { text: '❌ Reject', callback_data: 'no:' + key }]) };
}
async function tgPoll() {
  const { token, owner, offset } = await tgLoad();
  if (!owner) return;
  for (const u of await tgCall(token, 'getUpdates', { offset, timeout: 20, allowed_updates: ['callback_query'] })) {
    await tgSave({ offset: u.update_id + 1 });
    const c = u.callback_query, [, answer, key] = String(c && c.data).match(/^(ok|no):(\w{16})$/) || [];
    if (!c) continue;
    let say = 'Not authorized.';
    if (c.from.id === owner) {
      const fits = key && tgOpen[key] === c.message?.message_id && !tgAnswers[key]; // each request takes one answer, from its own message
      if (fits) tgAnswers[key] = answer;
      say = !fits ? 'This request is over. Nothing was done.' : answer === 'ok' ? 'Approved. Checking once more, then confirming.' : 'Rejected. Nothing will be uploaded.';
    }
    await tgCall(token, 'answerCallbackQuery', { callback_query_id: c.id, text: say }).catch(() => {});
  }
}
// 'ok', 'no' or null (no answer in the last 20 seconds: ask again)
async function tgWait({ key, id }) {
  tgOpen[key] = id;
  if (!tgAnswers[key]) await (tgPolling ??= tgPoll().finally(() => { tgPolling = null; }));
  return { answer: tgAnswers[key] || null };
}
// Takes the buttons away and writes what happened.
async function tgEnd({ key, id, text }) {
  delete tgOpen[key];
  const { token, owner } = await tgLoad();
  if (owner && id) await tgCall(token, 'editMessageText', { chat_id: owner, message_id: id, text: text.slice(0, 4000) });
  return {};
}

if (typeof module !== 'undefined') module.exports = { tgCheck, tgPair, tgAsk, tgWait, tgEnd, tgSay, tgLoad };
