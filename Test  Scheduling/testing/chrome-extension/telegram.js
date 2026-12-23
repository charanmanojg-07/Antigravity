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

const tgOpen = {}, tgAnswers = {}, tgForms = {}; let tgPolling = null;
async function tgSay(text, buttons) {
  const { token, owner } = await tgLoad();
  if (!owner) return { off: true };
  const m = await tgCall(token, 'sendMessage', { chat_id: owner, text: text.slice(0, 4000), ...(buttons && { reply_markup: { inline_keyboard: Array.isArray(buttons[0]) ? buttons : [buttons] } }) });
  return { id: m.message_id, at: m.date };
}
async function tgAsk(text) {
  const key = tgRandom(16);
  return { key, ...await tgSay(text, [{ text: '✅ Approve', callback_data: 'ok:' + key }, { text: '❌ Reject', callback_data: 'no:' + key }]) };
}
// The question for the start times and the grace time (owner, 23-Dec-2026). A time is chosen from a list that moves up and down, or typed as a message.
function tgFormText(form, slot) {
  const list = askable(form).map(s => { const mine = form.tests.filter(t => t.slot === s.name); return [slotText(s), ...mine.slice(0, 12).map(t => '- ' + t.name), ...(mine.length > 12 ? [`and ${mine.length - 12} more`] : [])].join('\n'); });
  const rest = form.slots.filter(s => !s.todo).map(slotText);
  return [form.title, ...list, ...rest, 'START TIME AND GRACE TIME\n' + askable(form).map(s => `${s.name}: ${timeText(s)}\n`).join('') + `Joining Grace Time: ${form.grace} minutes`,
    slot ? `Choose the start time for the ${slot.name.toLowerCase()}.` : 'Do you want to change the time? Press a time to choose another one, or type it here, for example: 9:30 AM, 2 PM\nThen press Confirm.'].join('\n\n');
}
function tgFormKeys(key, form, open) {
  const b = (text, op) => ({ text, callback_data: `t:${key}:${op}` }), slots = askable(form), two = n => String(n).padStart(2, '0');
  if (open) { // four hours at a time, every 15 minutes
    const s = slots[open.i], rows = [];
    for (let h = open.h; h < open.h + 4; h++) rows.push([0, 15, 30, 45].map(m => { const at = two(h) + ':' + two(m); return b((at === s.time ? '✅ ' : '') + clock(at), `s${open.i}.${two(h)}${two(m)}`); }));
    return [...(open.h > 0 ? [[b('▲ Earlier', `o${open.i}.${Math.max(0, open.h - 4)}`)]] : []), ...rows, ...(open.h < 20 ? [[b('▼ Later', `o${open.i}.${Math.min(20, open.h + 4)}`)]] : []), [b('↩ Back', 'm')]];
  }
  return [...slots.map((s, i) => [b(`🕘 ${s.name}: ${timeText(s)}`, `o${i}.${Math.min(20, Math.max(0, Number((s.time || form.tests.find(t => t.slot === s.name).at).slice(0, 2)) - 1))}`)]),
    GRACE.map(g => b(`${g === form.grace ? '✅ ' : ''}Grace ${g} min`, 'g' + g)), [b('✅ Confirm', 'ok'), b('❌ Stop', 'no')]];
}
async function tgForm(form) {
  const key = tgRandom(16), got = await tgSay(tgFormText(form), tgFormKeys(key, form));
  return { key, ...got, form: { ...form, at: got.at } };
}
// One press on a button of the question. Returns the words Telegram shows for a moment.
async function tgFormPress(token, owner, key, op) {
  const form = tgForms[key], slots = askable(form), [, i, v] = op.match(/^[os](\d)\.(\d+)$/) || [], slot = slots[i];
  let open, say = '';
  if (op === 'no') { tgAnswers[key] = 'no'; return 'Stopped. Nothing will be scheduled.'; }
  if (op === 'ok') { const wrong = timeError(form); if (wrong) return wrong; tgAnswers[key] = 'ok'; return 'Confirmed. Now I check and make the CSV.'; }
  if (op[0] === 'o' && slot && v <= 20) open = { i: Number(i), h: Number(v) };
  else if (op[0] === 's' && slot && /^([01]\d|2[0-3])[0-5]\d$/.test(v)) { slot.time = v.slice(0, 2) + ':' + v.slice(2); say = `${slot.name}: ${clock(slot.time)}`; }
  else if (GRACE.includes(Number(op.slice(1))) && op[0] === 'g') { form.grace = Number(op.slice(1)); say = `Grace time: ${form.grace} minutes`; }
  else if (op !== 'm') return '';
  await tgCall(token, 'editMessageText', { chat_id: owner, message_id: tgOpen[key], text: tgFormText(form, open && slot).slice(0, 4000), reply_markup: { inline_keyboard: tgFormKeys(key, form, open) } }).catch(() => {});
  return say;
}
// A typed message while a question is open: the times in it. The question is then sent again below it, and the old one goes away.
async function tgFormTyped(token, owner, m) {
  const key = Object.keys(tgForms).filter(k => tgOpen[k] && !tgAnswers[k]).at(-1);
  if (!key || m.chat?.type !== 'private' || m.from?.id !== owner || !m.text || m.date < tgForms[key].at) return;
  const got = readTimes(m.text, tgForms[key]);
  if (!got) return tgSay('I could not read this. Please type it like this: 9:30 AM, 2 PM. You can also add: grace 30');
  const sent = await tgSay(tgFormText(got), tgFormKeys(key, got)), old = tgOpen[key];
  tgForms[key] = got; tgOpen[key] = sent.id;
  await tgCall(token, 'deleteMessage', { chat_id: owner, message_id: old }).catch(() => {});
}
async function tgPoll() {
  const { token, owner, offset } = await tgLoad();
  if (!owner) return;
  for (const u of await tgCall(token, 'getUpdates', { offset, timeout: 20, allowed_updates: ['callback_query', 'message'] })) {
    await tgSave({ offset: u.update_id + 1 });
    const c = u.callback_query, [, answer, key] = String(c && c.data).match(/^(ok|no):(\w{16})$/) || [], [, form, op] = String(c && c.data).match(/^t:(\w{16}):([\w.]+)$/) || [];
    if (u.message) await tgFormTyped(token, owner, u.message).catch(() => {});
    if (!c) continue;
    let say = 'Not authorized.';
    if (c.from.id === owner && form) say = tgForms[form] && tgOpen[form] === c.message?.message_id && !tgAnswers[form] ? await tgFormPress(token, owner, form, op) : 'This question is over.';
    else if (c.from.id === owner) {
      const fits = key && tgOpen[key] === c.message?.message_id && !tgAnswers[key]; // each request takes one answer, from its own message
      if (fits) tgAnswers[key] = answer;
      say = !fits ? 'This request is over. Nothing was done.' : answer === 'ok' ? 'Approved. Checking once more, then confirming.' : 'Rejected. Nothing will be uploaded.';
    }
    await tgCall(token, 'answerCallbackQuery', { callback_query_id: c.id, text: say.slice(0, 200), ...(form && op === 'ok' && !tgAnswers[form] && { show_alert: true }) }).catch(() => {});
  }
}
// 'ok', 'no' or null (no answer in the last 20 seconds: ask again)
// With a question for the times, form is what is chosen so far. The panel sends it back each time, because Chrome may restart this part.
async function tgWait({ key, id, form }) {
  tgOpen[key] ??= id;
  if (form) tgForms[key] ??= form;
  if (!tgAnswers[key]) await (tgPolling ??= tgPoll().finally(() => { tgPolling = null; }));
  return { answer: tgAnswers[key] || null, ...(tgForms[key] && { form: tgForms[key], id: tgOpen[key] }) };
}
// Takes the buttons away and writes what happened.
async function tgEnd({ key, id, text }) {
  id = tgOpen[key] || id;
  delete tgOpen[key]; delete tgForms[key];
  const { token, owner } = await tgLoad();
  if (owner && id) await tgCall(token, 'editMessageText', { chat_id: owner, message_id: id, text: text.slice(0, 4000) });
  return {};
}

if (typeof module !== 'undefined') module.exports = { tgCheck, tgPair, tgAsk, tgForm, tgWait, tgEnd, tgSay, tgLoad };
