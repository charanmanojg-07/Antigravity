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

const tgOpen = {}, tgAnswers = {}, tgForms = {}, tgTyped = {}; let tgPolling = null;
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
// A question with any answers to choose from (owner, 02-Jan-2027: V-Tools has changed, what shall I do?). typed = an answer can also be written as a message.
async function tgChoice({ text, choices, typed, stop }) {
  const key = tgRandom(16), got = await tgSay(text.slice(0, 3800) + (typed ? '\n\nOr write the answer here as a message.' : ''), [...choices.map((c, i) => [{ text: c.slice(0, 60), callback_data: 'q:' + key + ':' + i }]), [{ text: '❌ ' + (stop || 'Stop'), callback_data: 'q:' + key + ':no' }]]);
  return { key, ...got };
}
// The question for the start times, the grace time (owner, 23-Dec-2026) and the exams (owner, 30-Dec-2026). A time is chosen from a list that moves up and down, or typed as a message.
// The result date and time of one exam (owner, 30-Dec-2026): first the day, then the time, or typed.
// view = what is open: nothing, { slot, h } or { exam, h } = a list of times, { res } = the days for a result, { res, day, h } = its times, { page } = the exams, { places } = the centres. The numbers are places in the lists of the form.
const tgDay = date => date.split('-').reverse().slice(0, 2).join('/');
const TG_PAGE = 8, TG_MARK = on => on ? '✅ ' : '⬜ ';
const tgPlaces = form => [...new Set(form.tests.map(t => t.place))].filter(Boolean);
function tgFormText(form, view = {}) {
  const line = t => TG_MARK(!t.skip) + examLine(form, t), chosen = chosenText(form);
  if (view.res !== undefined) { const t = form.tests[view.res]; return [form.title, line(t), view.day === undefined ? 'On which day shall the result come? Press a day, or type day and time here, for example: same day 6 PM, 2 days 10 PM or ' + resultText(resultOf(form, t)) : 'At what time shall the result come on ' + tgDay(view.day) + '? Press a time or type it here, for example: 8:30 PM'].join('\n\n'); }
  if (view.exam !== undefined) { const t = form.tests[view.exam]; return [form.title, line(t), 'Choose the start time for this exam only, or type it here, for example: 9:30 AM'].join('\n\n'); }
  if (view.places !== undefined) return [form.title, chosen, 'Press a centre to schedule or to ignore all its exams.\n✅ = schedule, ⬜ = ignore'].join('\n\n');
  if (view.page !== undefined) {
    const at = view.page * TG_PAGE, list = form.tests.slice(at, at + TG_PAGE).map((t, i) => (at + i + 1) + '. ' + line(t));
    return [form.title, chosen, list.join('\n'), 'Press an exam to schedule or to ignore it: ✅ = schedule, ⬜ = ignore.\nPress 🕘 to change the start time, or 📅 to change the result date and time, of this exam only.'].join('\n\n');
  }
  const text = most => {
    const list = askable(form).map(s => { const mine = form.tests.filter(t => t.slot === s.name); return [slotText(s), ...mine.slice(0, most).map(line), ...(mine.length > most ? ['and ' + (mine.length - most) + ' more, see Exams'] : [])].join('\n'); });
    const rest = form.slots.filter(s => !s.todo).map(slotText), busy = form.busy;
    if (busy.length) rest.push(['ALREADY SCHEDULED IN V-TOOLS, will not be changed (' + busy.length + ')', ...busy.slice(0, most).map(x => '☑️ ' + busyLine(x)), ...(busy.length > most ? ['and ' + (busy.length - most) + ' more'] : [])].join('\n'));
    return [form.title, ...list, ...rest, chosen + '. ✅ = schedule, ⬜ = ignore', 'START TIME AND GRACE TIME\n' + askable(form).map(s => s.name + ': ' + timeText(s) + '\n').join('') + 'Joining Grace Time: ' + form.grace + ' minutes',
      view.slot !== undefined ? 'Choose the start time for the ' + askable(form)[view.slot].name.toLowerCase() + '.' : 'Do you want to change the time? Press a time to choose another one, or type it here, for example: 9:30 AM, 2 PM\nPress Exams to choose which exams are scheduled, and to change the start time or the result date and time of one exam.\nThen press Confirm.'].join('\n\n');
  };
  let most = 12;
  while (most > 1 && text(most).length > 3900) most--;
  return text(most);
}
function tgFormKeys(key, form, view = {}) {
  const b = (text, op) => ({ text, callback_data: 't:' + key + ':' + op }), slots = askable(form), two = n => String(n).padStart(2, '0'), at = time => Math.min(20, Math.max(0, Number(time.slice(0, 2)) - 1));
  const turn = (n, size, page, op) => n > size ? [[...(page > 0 ? [b('◀ Previous', op + (page - 1))] : []), ...((page + 1) * size < n ? [b('Next ▶', op + (page + 1))] : [])]] : [];
  if (view.res !== undefined) { // the day as a number of days after the exam, then four hours at a time. Only times after the end of the exam.
    const id = view.res, t = form.tests[id], now = resultOf(form, t), first = resultFrom(form, t), rows = [], back = b('↩ Back', view.day === undefined ? 'l' + Math.floor(id / TG_PAGE) : 'r' + id);
    if (view.day === undefined) {
      for (let n = 0; n < 8; n++) { const day = plusDays(t.date, n), h = first.startsWith(day) ? Math.max(at(now.slice(11)), Number(first.slice(11, 13))) : at(now.slice(11)); if (day + 'T23:59' >= first) rows.push(b((now.startsWith(day) ? '✅ ' : '') + (n ? n + (n > 1 ? ' days' : ' day') + ' later' : 'Same day') + ' (' + tgDay(day) + ')', 'h' + id + '.' + two(n) + two(Math.min(20, h)))); }
      return [...rows.map((x, i) => i % 2 ? null : rows.slice(i, i + 2)).filter(Boolean), ...(t.res ? [[b('Usual result', 'u' + id)]] : []), [back]];
    }
    const n = two((Date.parse(view.day) - Date.parse(t.date)) / DAY);
    for (let h = view.h; h < view.h + 4; h++) { const row = [0, 15, 30, 45].map(m => two(h) + ':' + two(m)).filter(x => view.day + 'T' + x >= first).map(x => b((view.day + 'T' + x === now ? '✅ ' : '') + clock(x), 'f' + id + '.' + n + x.replace(':', ''))); if (row.length) rows.push(row); }
    return [...(view.h > 0 && view.day + 'T' + two(view.h) + ':00' > first ? [[b('▲ Earlier', 'h' + id + '.' + n + two(Math.max(0, view.h - 4)))]] : []), ...rows, ...(view.h < 20 ? [[b('▼ Later', 'h' + id + '.' + n + two(Math.min(20, view.h + 4)))]] : []), [back]];
  }
  if (view.h !== undefined) { // four hours at a time, every 15 minutes
    const one = form.tests[view.exam], now = one ? timeOf(form, one) : slots[view.slot].time, id = one ? view.exam : view.slot, [open, set] = one ? ['e', 'w'] : ['o', 's'], rows = [];
    for (let h = view.h; h < view.h + 4; h++) rows.push([0, 15, 30, 45].map(m => { const t = two(h) + ':' + two(m); return b((t === now ? '✅ ' : '') + clock(t), set + id + '.' + two(h) + two(m)); }));
    return [...(view.h > 0 ? [[b('▲ Earlier', open + id + '.' + Math.max(0, view.h - 4))]] : []), ...rows, ...(view.h < 20 ? [[b('▼ Later', open + id + '.' + Math.min(20, view.h + 4))]] : []),
      ...(one?.own ? [[b('Same time as the ' + one.slot.toLowerCase(), 'd' + id)]] : []), [b('↩ Back', one ? 'l' + Math.floor(id / TG_PAGE) : 'm')]];
  }
  const all = [b('✅ All', 'a1'), b('⬜ None', 'a0')];
  if (view.places !== undefined) {
    const places = tgPlaces(form), from = view.places * TG_PAGE;
    return [...places.slice(from, from + TG_PAGE).map((place, i) => { const mine = form.tests.filter(t => t.place === place), on = mine.filter(t => !t.skip).length; return [b((on === mine.length ? '✅ ' : on ? '➖ ' : '⬜ ') + place + ': ' + on + ' of ' + exams(mine.length), 'y' + (from + i))]; }),
      ...turn(places.length, TG_PAGE, view.places, 'c'), all, [b('📋 Exams', 'l0'), b('↩ Back', 'm')]];
  }
  if (view.page !== undefined) {
    const from = view.page * TG_PAGE;
    return [...form.tests.slice(from, from + TG_PAGE).map((t, i) => [b(TG_MARK(!t.skip) + (from + i + 1) + '. ' + t.title, 'x' + (from + i)), b('🕘 ' + clock(timeOf(form, t)), 'e' + (from + i) + '.' + at(timeOf(form, t))), b('📅 ' + resultText(resultOf(form, t)), 'r' + (from + i))]),
      ...turn(form.tests.length, TG_PAGE, view.page, 'l'), all, [...(tgPlaces(form).length > 1 ? [b('🏫 Centres', 'c0')] : []), b('↩ Back', 'm')]];
  }
  return [...slots.map((s, i) => [b('🕘 ' + s.name + ': ' + timeText(s), 'o' + i + '.' + at(s.time || form.tests.find(t => t.slot === s.name).at))]),
    [b('📋 Exams: ' + form.tests.filter(t => !t.skip).length + ' of ' + form.tests.length, 'l0'), ...(tgPlaces(form).length > 1 ? [b('🏫 Centres', 'c0')] : [])],
    GRACE.map(g => b((g === form.grace ? '✅ ' : '') + 'Grace ' + g + ' min', 'g' + g)), [b('✅ Confirm', 'ok'), b('❌ Stop', 'no')]];
}
async function tgForm(form) {
  const key = tgRandom(16), got = await tgSay(tgFormText(form), tgFormKeys(key, form));
  return { key, ...got, form: { ...form, at: got.at } };
}
// One press on a button of the question. Returns the words Telegram shows for a moment.
async function tgFormPress(token, owner, key, op) {
  const form = tgForms[key], slots = askable(form), [, what, a, v = ''] = op.match(/^([a-z])(\d+)(?:\.(\d+))?$/) || [], n = Number(a), slot = slots[n], test = form.tests[n], places = tgPlaces(form);
  const time = /^([01]\d|2[0-3])[0-5]\d$/.test(v) && v.slice(0, 2) + ':' + v.slice(2), hour = v && v <= 20;
  let view = {}, say = '';
  if (op === 'no') { tgAnswers[key] = 'no'; return 'Stopped. Nothing will be scheduled.'; }
  if (op === 'ok') { const wrong = timeError(form); if (wrong) return wrong; tgAnswers[key] = 'ok'; return form.tests.some(t => !t.skip) ? 'Confirmed. Now I check and make the CSV.' : 'Confirmed. No exam will be scheduled.'; }
  if (what === 'o' && slot && hour) view = { slot: n, h: Number(v) };
  else if (what === 's' && slot && time) { slot.time = time; say = slot.name + ': ' + clock(time); }
  else if (what === 'g' && GRACE.includes(n)) { form.grace = n; say = 'Grace time: ' + n + ' minutes'; }
  else if (what === 'l' && n * TG_PAGE < form.tests.length) view = { page: n };
  else if (what === 'x' && test) { test.skip = !test.skip; view = { page: Math.floor(n / TG_PAGE) }; say = test.title + (test.skip ? ': will be ignored' : ': will be scheduled'); }
  else if (what === 'e' && test && hour) view = { exam: n, h: Number(v) };
  else if (what === 'w' && test && time) { test.own = time; view = { page: Math.floor(n / TG_PAGE) }; say = test.title + ': ' + clock(time); }
  else if (what === 'd' && test) { test.own = ''; view = { page: Math.floor(n / TG_PAGE) }; say = test.title + ': ' + clock(timeOf(form, test)); }
  else if (what === 'r' && test) view = { res: n };
  else if (what === 'h' && test && /^0[0-7]([01]\d|20)$/.test(v)) view = { res: n, day: plusDays(test.date, Number(v.slice(0, 2))), h: Number(v.slice(2)) };
  else if (what === 'f' && test && /^0[0-7]([01]\d|2[0-3])[0-5]\d$/.test(v)) { const r = plusDays(test.date, Number(v.slice(0, 2))) + 'T' + v.slice(2, 4) + ':' + v.slice(4), wrong = resultError(form, test, r); if (wrong) return wrong; setResult(form, test, r); view = { page: Math.floor(n / TG_PAGE) }; say = test.title + ': result ' + resultText(r); }
  else if (what === 'u' && test) { test.res = ''; view = { page: Math.floor(n / TG_PAGE) }; say = test.title + ': result ' + resultText(resultOf(form, test)); }
  else if (what === 'a' && n < 2) { form.tests.forEach(t => { t.skip = !n; }); view = { page: 0 }; say = n ? 'All exams will be scheduled' : 'All exams will be ignored'; }
  else if (what === 'c' && places.length > 1 && n * TG_PAGE < places.length) view = { places: n };
  else if (what === 'y' && places[n]) { const mine = form.tests.filter(t => t.place === places[n]), off = mine.every(t => !t.skip); mine.forEach(t => { t.skip = off; }); view = { places: Math.floor(n / TG_PAGE) }; say = places[n] + (off ? ': will be ignored' : ': will be scheduled'); }
  else if (op !== 'm') return '';
  form.one = view.exam; form.res = view.res; form.day = view.day; // a typed time belongs to the exam, or to its result, that is open
  await tgCall(token, 'editMessageText', { chat_id: owner, message_id: tgOpen[key], text: tgFormText(form, view).slice(0, 4000), reply_markup: { inline_keyboard: tgFormKeys(key, form, view) } }).catch(() => {});
  return say;
}
// A typed message while a question is open: the times in it. The question is then sent again below it, and the old one goes away.
async function tgFormTyped(token, owner, m) {
  const key = Object.keys(tgForms).filter(k => tgOpen[k] && !tgAnswers[k]).at(-1);
  if (!key || m.chat?.type !== 'private' || m.from?.id !== owner || !m.text || m.date < tgForms[key].at) return;
  const form = tgForms[key], one = form.tests[form.one], due = form.tests[form.res];
  if (due) {
    const r = readResult(m.text, form, due, form.day), wrong = r ? resultError(form, due, r) : 'I could not read this. Please type it like this: same day 6 PM, 2 days 10 PM, or 05/01 8:30 PM';
    if (wrong) return tgSay(wrong);
    const next = { ...form, res: undefined, day: undefined, tests: form.tests.map((t, i) => i === form.res ? { ...t } : t) };
    setResult(next, next.tests[form.res], r);
    return tgFormAgain(token, owner, key, next, { page: Math.floor(form.res / TG_PAGE) });
  }
  if (/result/i.test(m.text)) return tgSay('To change a result, press Exams, then 📅 beside the exam.'); // never taken for a start time
  let got = readTimes(m.text, one ? { ...form, slots: [{ name: one.slot, todo: 1, time: '' }] } : form), view;
  if (one && got) { const time = got.slots[0].time; view = { page: Math.floor(form.one / TG_PAGE) }; got = { ...form, grace: got.grace, one: undefined, tests: form.tests.map((t, i) => i === form.one && time ? { ...t, own: time } : t) }; }
  if (!got) return tgSay('I could not read this. Please type it like this: 9:30 AM, 2 PM. You can also add: grace 30');
  return tgFormAgain(token, owner, key, got, view);
}
async function tgFormAgain(token, owner, key, got, view) {
  const sent = await tgSay(tgFormText(got, view), tgFormKeys(key, got, view)), old = tgOpen[key];
  tgForms[key] = got; tgOpen[key] = sent.id;
  await tgCall(token, 'deleteMessage', { chat_id: owner, message_id: old }).catch(() => {});
}
// A written answer to the last open question that takes one. true = it was for that question.
function tgChoiceTyped(owner, m) {
  const key = Object.keys(tgTyped).filter(k => tgOpen[k] && !tgAnswers[k]).at(-1);
  if (!key || m.chat?.type !== 'private' || m.from?.id !== owner || !String(m.text || '').trim() || m.date < tgTyped[key]) return false;
  tgAnswers[key] = { typed: m.text.trim().slice(0, 200) };
  return true;
}
async function tgPoll() {
  const { token, owner, offset } = await tgLoad();
  if (!owner) return;
  for (const u of await tgCall(token, 'getUpdates', { offset, timeout: 20, allowed_updates: ['callback_query', 'message'] })) {
    await tgSave({ offset: u.update_id + 1 });
    const c = u.callback_query, [, answer, key] = String(c && c.data).match(/^(ok|no):(\w{16})$/) || [], [, form, op] = String(c && c.data).match(/^t:(\w{16}):([\w.]+)$/) || [];
    const [, quiz, pick] = String(c && c.data).match(/^q:(\w{16}):(no|\d{1,2})$/) || [];
    if (u.message && !tgChoiceTyped(owner, u.message)) await tgFormTyped(token, owner, u.message).catch(() => {});
    if (!c) continue;
    let say = 'Not authorized.';
    if (c.from.id === owner && quiz) {
      const fits = tgOpen[quiz] === c.message?.message_id && !tgAnswers[quiz];
      if (fits) tgAnswers[quiz] = pick;
      say = !fits ? 'This question is over.' : pick === 'no' ? 'Stopped. Nothing will be uploaded.' : 'Thank you. I go on.';
    } else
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
async function tgWait({ key, id, form, typed }) {
  tgOpen[key] ??= id;
  if (typed) tgTyped[key] ??= typed; // typed = when the question was sent
  if (form) tgForms[key] ??= form;
  if (!tgAnswers[key]) await (tgPolling ??= tgPoll().finally(() => { tgPolling = null; }));
  return { answer: tgAnswers[key] || null, ...(tgForms[key] && { form: tgForms[key], id: tgOpen[key] }) };
}
// Takes the buttons away and writes what happened.
async function tgEnd({ key, id, text }) {
  id = tgOpen[key] || id;
  delete tgOpen[key]; delete tgForms[key]; delete tgTyped[key];
  const { token, owner } = await tgLoad();
  if (owner && id) await tgCall(token, 'editMessageText', { chat_id: owner, message_id: id, text: text.slice(0, 4000) });
  return {};
}

if (typeof module !== 'undefined') module.exports = { tgCheck, tgPair, tgAsk, tgChoice, tgForm, tgWait, tgEnd, tgSay, tgLoad };
