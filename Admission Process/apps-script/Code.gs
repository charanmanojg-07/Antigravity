/**
 * Vedantu Admission Brain (APTS)
 *
 * Bound to the "Vedantu Admission Brain (APTS)" Google Sheet.
 * Paste this whole file into Extensions > Apps Script, save, and reload the sheet.
 *
 * Everything the agent knows lives in the sheet's tabs (Call Steps, Rules, Language).
 * This code only reads those tabs, reads each admission form with Gemini, fills in the
 * script, translates it, and writes the result. Change the tabs, not this code.
 */

const TAB = {
  steps: 'Call Steps',
  rules: 'Rules',
  language: 'Language',
  settings: 'Settings',
  forms: 'Forms',
  followUps: 'Follow-ups',
};

// Forms tab columns, as 0-based indexes into a row.
const FORM_COL = {
  processedAt: 0, formNo: 1, student: 2, mode: 3, finalFee: 4, checks: 5, status: 6,
  doc: 7, fileId: 8, json: 9, senderName: 10, senderEmail: 11, meetTime: 12, meetLink: 13, emailId: 14, folder: 15,
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Admission Brain')
    .addItem('Process new forms', 'processNewForms')
    .addItem('Rebuild a call script', 'rebuildScriptFromMenu')
    .addItem('Ask the brain', 'askBrainFromMenu')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('API keys')
      .addItem('Gemini (reads the forms)', 'setGeminiKey')
      .addItem('Groq (translation and questions)', 'setGroqKey')
      .addItem('NVIDIA (backup)', 'setNvidiaKey')
      .addItem('OpenRouter (last backup)', 'setOpenRouterKey')
      .addSeparator()
      .addItem('Test all keys', 'testAiKeys'))
    .addItem('Set Telegram bot token', 'setTelegramToken')
    .addItem('Link my Telegram chat', 'linkTelegramChat')
    .addItem('Start listening to Telegram', 'startTelegramPolling')
    .addSeparator()
    .addItem('Create token for the voice agent', 'createBrainToken')
    .addToUi();
}

// ---------------------------------------------------------------- setup

// Each provider can hold several keys, one per line in its script property.
// They are tried in the order they were added; if one fails, the next is used.
function keysOf_(p) {
  return String(PropertiesService.getScriptProperties().getProperty(p.keyProp) || '')
    .split(/[\s,]+/).map(k => k.trim()).filter(Boolean);
}

function keyLabel_(key, i) {
  return `key ${i + 1} (…${key.slice(-4)})`;
}

function setKey_(providerId) {
  const p = PROVIDERS[providerId];
  const ui = SpreadsheetApp.getUi();
  const keys = keysOf_(p);
  const saved = keys.length
    ? `Saved now: ${keys.map(keyLabel_).join(', ')}.`
    : 'No key saved yet.';
  const res = ui.prompt(
    `${p.name} API keys`,
    `${saved}\n\nPaste a key to ADD it (paste several separated by commas to add them all). ` +
    'If one key fails or runs out, the next one is used.\nType CLEAR to remove all of them.\n' +
    "Keys are saved in this script's properties, never in the sheet.",
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const text = res.getResponseText().trim();
  const props = PropertiesService.getScriptProperties();
  if (text.toUpperCase() === 'CLEAR') {
    props.deleteProperty(p.keyProp);
    ui.alert(`All ${p.name} keys removed.`);
    return;
  }
  const added = text.split(/[\s,]+/).map(k => k.trim()).filter(k => k && keys.indexOf(k) < 0);
  if (!added.length) {
    ui.alert('Nothing new to add.');
    return;
  }
  const all = keys.concat(added);
  props.setProperty(p.keyProp, all.join('\n'));
  ui.alert(`${added.length} ${p.name} key(s) added. ${p.name} now has ${all.length} key(s).`);
}
function setGeminiKey() { setKey_('gemini'); }
function setGroqKey() { setKey_('groq'); }
function setNvidiaKey() { setKey_('nvidia'); }
function setOpenRouterKey() { setKey_('openrouter'); }

// Menu: API keys > Test all keys. Sends one tiny question with every saved key.
function testAiKeys() {
  const s = settings_();
  const lines = [];
  Object.keys(PROVIDERS).forEach(id => {
    const p = PROVIDERS[id];
    const keys = keysOf_(p);
    if (!keys.length) {
      lines.push(`${p.name}: no key`);
      return;
    }
    keys.forEach((key, i) => {
      try {
        const out = id === 'gemini'
          ? geminiOnce_([{ text: 'Reply with the word OK.' }], false, s.GEMINI_MODEL || 'gemini-2.5-flash', key)
          : chat_(p, 'Reply with the word OK.', false, s, key);
        lines.push(`${p.name} ${keyLabel_(key, i)}: working (${String(out).slice(0, 20)})`);
      } catch (e) {
        lines.push(`${p.name} ${keyLabel_(key, i)}: FAILED, ${e.message.slice(0, 150)}`);
      }
    });
  });
  SpreadsheetApp.getUi().alert('AI keys', lines.join('\n\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

function createBrainToken() {
  const token = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('BRAIN_TOKEN', token);
  SpreadsheetApp.getUi().alert(
    'Token for the voice agent',
    'The voice agent sends this token with every question. Keep it private:\n\n' + token,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

// ---------------------------------------------------------------- reading the brain

function rowsOf_(tabName) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(tabName);
  if (!sheet) throw new Error('Missing tab: ' + tabName);
  return sheet.getDataRange().getValues().slice(1); // drop the header row
}

function settings_() {
  const s = {};
  rowsOf_(TAB.settings).forEach(r => {
    if (r[0]) s[String(r[0]).trim()] = String(r[1]).trim();
  });
  return s;
}

function rules_() {
  const rules = {};
  rowsOf_(TAB.rules).forEach(r => {
    if (r[0]) rules[String(r[0]).trim()] = String(r[2]);
  });
  return rules;
}

function steps_() {
  return rowsOf_(TAB.steps)
    .filter(r => r[0] !== '' && r[0] !== 'Total' && r[0] !== 'Any')
    .map(r => ({ step: r[0], section: String(r[1]), template: String(r[4]), notes: String(r[5]) }));
}

function language_() {
  const lang = { rules: [], keepEnglish: '', phrases: {} };
  rowsOf_(TAB.language).forEach(r => {
    const [type, key, en, te, hi] = r;
    if (type === 'Rule') lang.rules.push({ English: en, Telugu: te, Hindi: hi });
    if (type === 'Keep English') lang.keepEnglish = String(en);
    if (type === 'Phrase') lang.phrases[key] = { English: en, Telugu: te, Hindi: hi };
  });
  return lang;
}

function knowledgeText_() {
  const rules = rowsOf_(TAB.rules)
    .filter(r => r[0])
    .map(r => `- ${r[1]}: ${r[2]}`)
    .join('\n');
  const steps = steps_()
    .map(s => `Step ${s.step} ${s.section}: ${s.template} (Notes: ${s.notes})`)
    .join('\n');
  return `RULES\n${rules}\n\nCALL STEPS\n${steps}`;
}

// ---------------------------------------------------------------- AI providers (all free tiers)
//
// Reading the form PDF: Gemini only (the main model, then the backup model).
// Everything else (translation, parent questions, Telegram messages): the providers in
// TEXT_AI_ORDER on the Settings tab, in that order. If one has no key, is over its limit
// or gives a bad answer, the next one is tried.

const PROVIDERS = {
  groq: {
    name: 'Groq', keyProp: 'GROQ_API_KEY', modelSetting: 'GROQ_MODEL', defaultModel: 'llama-3.3-70b-versatile',
    url: 'https://api.groq.com/openai/v1/chat/completions',
  },
  nvidia: {
    name: 'NVIDIA', keyProp: 'NVIDIA_API_KEY', modelSetting: 'NVIDIA_MODEL', defaultModel: 'meta/llama-3.3-70b-instruct',
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
  },
  openrouter: {
    name: 'OpenRouter', keyProp: 'OPENROUTER_API_KEY', modelSetting: 'OPENROUTER_MODEL', defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    url: 'https://openrouter.ai/api/v1/chat/completions',
  },
  gemini: { name: 'Gemini', keyProp: 'GEMINI_API_KEY' },
};

// Parses JSON from a model reply, even if it is wrapped in ``` fences or has text around it.
function parseJson_(text) {
  const t = String(text).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  try {
    return JSON.parse(t);
  } catch (e) {
    const start = t.search(/[\[{]/);
    const end = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw Object.assign(new Error('The answer was not valid JSON.'), { answerProblem: true });
  }
}

// One call to an OpenAI-style provider (Groq, NVIDIA, OpenRouter).
function chat_(p, prompt, wantJson, s, key) {
  const res = UrlFetchApp.fetch(p.url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + key },
    payload: JSON.stringify({
      model: s[p.modelSetting] || p.defaultModel,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
    }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error(`error ${res.getResponseCode()}: ${res.getContentText().slice(0, 200)}`);
  }
  const data = JSON.parse(res.getContentText());
  const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text) throw new Error('no answer');
  return wantJson ? parseJson_(text) : text.trim();
}

// Text tasks: tries each provider in TEXT_AI_ORDER, and each of its keys, until one works.
// check(result) may throw to reject an answer (e.g. a translation with the wrong length);
// that moves straight on to the next provider, since another key of the same one won't help.
function ai_(prompt, wantJson, check) {
  const s = settings_();
  const order = (s.TEXT_AI_ORDER || 'groq, nvidia, gemini, openrouter')
    .split(',').map(x => x.trim().toLowerCase()).filter(x => PROVIDERS[x]);
  const failures = [];
  for (const id of order) {
    const p = PROVIDERS[id];
    if (!keysOf_(p).length) continue; // no key for this one: skip it
    let out;
    try {
      if (id === 'gemini') {
        out = gemini_([{ text: prompt }], wantJson);
      } else {
        out = withKeys_(p, key => chat_(p, prompt, wantJson, s, key));
      }
    } catch (e) {
      failures.push(`${p.name}: ${e.message}`);
      continue;
    }
    try {
      if (check) check(out);
      return out;
    } catch (e) {
      failures.push(`${p.name}: ${e.message}`);
    }
  }
  throw new Error(failures.length
    ? 'Every AI provider failed. ' + failures.join(' | ')
    : 'No AI key is set. Use Admission Brain > API keys.');
}

// Runs call(key) with each of the provider's keys in turn until one succeeds.
// A key that just failed rests for KEY_SKIP_MINUTES (Settings tab): other keys are tried first.
function restId_(key) {
  return 'rest_' + key.slice(-16);
}

function restKey_(key) {
  const minutes = Number(settings_().KEY_SKIP_MINUTES) || 2;
  CacheService.getScriptCache().put(restId_(key), '1', Math.max(1, Math.round(minutes * 60)));
}

// Indexes of the keys, resting keys last.
function keyOrder_(keys) {
  const cache = CacheService.getScriptCache();
  const all = keys.map((k, i) => i);
  const resting = all.filter(i => cache.get(restId_(keys[i])));
  return all.filter(i => resting.indexOf(i) < 0).concat(resting);
}

function withKeys_(p, call) {
  const keys = keysOf_(p);
  if (!keys.length) throw new Error(`No ${p.name} key. Use Admission Brain > API keys.`);
  const failures = [];
  for (const i of keyOrder_(keys)) {
    try {
      return call(keys[i]);
    } catch (e) {
      if (!e.answerProblem) restKey_(keys[i]);
      failures.push(`${keyLabel_(keys[i], i)}: ${e.message}`);
    }
  }
  throw new Error(failures.join(' | '));
}

// Gemini, used directly for the PDF. Tries the main model with every key,
// then GEMINI_BACKUP_MODEL with every key.
function gemini_(parts, wantJson) {
  const s = settings_();
  const models = [s.GEMINI_MODEL || 'gemini-2.5-flash', s.GEMINI_BACKUP_MODEL].filter(Boolean);
  const failures = [];
  for (const model of models) {
    try {
      return withKeys_(PROVIDERS.gemini, key => geminiOnce_(parts, wantJson, model, key));
    } catch (e) {
      failures.push(`${model}: ${e.message}`);
    }
  }
  throw new Error('Gemini failed. ' + failures.join(' | '));
}

function geminiOnce_(parts, wantJson, model, key) {
  const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: 0 } };
  if (wantJson) body.generationConfig.responseMimeType = 'application/json';

  const res = UrlFetchApp.fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': key },
      payload: JSON.stringify(body),
      muteHttpExceptions: true,
    }
  );
  if (res.getResponseCode() !== 200) {
    throw new Error(`Gemini error ${res.getResponseCode()}: ${res.getContentText().slice(0, 400)}`);
  }
  const data = JSON.parse(res.getContentText());
  if (!data.candidates || !data.candidates[0].content) {
    throw new Error('Gemini returned no answer: ' + res.getContentText().slice(0, 400));
  }
  const text = data.candidates[0].content.parts.map(p => p.text || '').join('').trim();
  return wantJson ? parseJson_(text) : text;
}

// ---------------------------------------------------------------- reading a form

const EXTRACT_PROMPT = `Read this Vedantu admission application form. Return ONLY JSON with exactly these fields.
Copy every value exactly as printed. Amounts are plain numbers, without commas or the rupee sign. Use "" for a blank field and [] for a missing table.
{
  "form_no": "",
  "payment_mode": "VEMI or Fintech or Bulk, from the form title",
  "student_name": "", "mobile": "", "email": "", "board": "",
  "centre": "", "course_name": "", "grade": "", "target": "", "duration": "",
  "batch_start": "", "batch_type": "", "batch_timings": "",
  "mrp": 0, "scholarship": 0, "down_payment": 0, "num_emis": 0,
  "partner_fees": [{"detail": "", "mrp": 0, "final": 0}], "partner_total": 0,
  "one_time_items": [{"detail": "", "final": 0}], "one_time_total": 0,
  "tuition_mrp": 0, "tuition_discount": "", "tuition_final": 0, "vedantu_total": 0,
  "vedantu_emis": [{"date": "", "amount": 0}],
  "partner_emis": [{"date": "", "amount": 0}],
  "offerings": [{"no": 1, "name": "", "detail": ""}]
}
"vedantu_total" is the Vedantu fees "Total Payable". "tuition_mrp" and "tuition_discount" are the MRP and Discount cells of the Tuition row in the Vedantu Fees table, the discount copied as printed (for example "65.25%"). "offerings" is every row of the Academic Offerings table, in order, with "detail" left "" when the cell is blank.`;

function normalise_(d) {
  const num = v => Number(String(v === undefined || v === null ? 0 : v).replace(/[^0-9.]/g, '')) || 0;
  ['mrp', 'scholarship', 'down_payment', 'num_emis', 'partner_total', 'one_time_total', 'tuition_mrp', 'tuition_final', 'vedantu_total']
    .forEach(k => (d[k] = num(d[k])));
  ['vedantu_emis', 'partner_emis']
    .forEach(k => (d[k] = (d[k] || []).map(e => ({ date: String(e.date || ''), amount: num(e.amount) }))));
  ['partner_fees', 'one_time_items']
    .forEach(k => (d[k] = (d[k] || []).map(e => ({ detail: String(e.detail || ''), final: num(e.final) }))));
  d.offerings = (d.offerings || []).map(o => ({
    no: num(o.no), name: String(o.name || ''), detail: String(o.detail || '').trim(),
  }));
  ['form_no', 'payment_mode', 'student_name', 'mobile', 'email', 'board', 'centre', 'course_name',
    'grade', 'target', 'duration', 'batch_start', 'batch_type', 'batch_timings', 'tuition_discount']
    .forEach(k => (d[k] = String(d[k] === undefined || d[k] === null ? '' : d[k]).trim()));
  return d;
}

// Tuition discount % as the form works it out: scholarship / tuition MRP (course fee without the one-time items).
function calcDiscount_(d) {
  const base = d.tuition_mrp > 0 ? d.tuition_mrp : d.mrp - d.one_time_total > 0 ? d.mrp - d.one_time_total : d.mrp;
  return base > 0 ? Number((100 * d.scholarship / base).toFixed(2)) : 0;
}

// The discount the parent hears: the one printed on the form; worked out only if the form has none.
function discountText_(d) {
  const printed = String(d.tuition_discount || '').replace(/[^0-9.]/g, '');
  return printed ? String(Number(printed)) : calcDiscount_(d) ? String(calcDiscount_(d)) : '';
}

// Arithmetic and completeness checks. Anything listed here must be checked before the call.
function checks_(d) {
  const issues = [];
  const near = (a, b) => Math.abs(a - b) <= 1;
  const sumOf = (arr, field) => (arr || []).reduce((t, x) => t + x[field], 0);

  if (!near(d.one_time_total + d.tuition_final, d.vedantu_total)) issues.push('One-time payment + tuition does not equal the Vedantu total');
  if (!near(d.mrp - d.scholarship, d.vedantu_total)) issues.push('MRP minus scholarship does not equal the Vedantu total');
  if (d.vedantu_emis.length && !near(sumOf(d.vedantu_emis, 'amount'), d.vedantu_total)) issues.push('Vedantu installments do not add up to the Vedantu total');
  if (d.partner_emis.length && !near(sumOf(d.partner_emis, 'amount'), d.partner_total)) issues.push('Partner installments do not add up to the partner total');
  if (d.partner_fees.length && !near(sumOf(d.partner_fees, 'final'), d.partner_total)) issues.push('Partner fee lines do not add up to the partner total');
  if (['VEMI', 'FINTECH', 'BULK'].indexOf(d.payment_mode.toUpperCase()) < 0) issues.push('Unknown payment mode: ' + d.payment_mode);
  ['student_name', 'mobile', 'email', 'centre', 'course_name', 'batch_start']
    .forEach(f => { if (!d[f]) issues.push('Missing ' + f); });
  if (d.offerings.length !== 22) issues.push(`Expected 22 academic offerings, found ${d.offerings.length}`);
  if (d.tuition_discount && Math.abs(Number(String(d.tuition_discount).replace(/[^0-9.]/g, '')) - calcDiscount_(d)) > 0.05) issues.push('Printed tuition discount ' + d.tuition_discount + ' does not match the scholarship (' + calcDiscount_(d) + '%)');
  return issues;
}

// ---------------------------------------------------------------- building the script

// Indian number format: 172500 -> 1,72,500 ; 70348.65 -> 70,348.65
function inr_(n) {
  const [whole, dec] = Number(n).toFixed(2).split('.');
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3;
  return dec === '00' ? grouped : `${grouped}.${dec}`;
}

const DAYS = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };

// Form codes in words a parent hears: TWO_YEARS -> two years, MORNING -> morning,
// MON, TUE, WED, THU, FRI, SAT -> Monday to Saturday. Other text stays as it is.
function spoken_(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  const order = Object.keys(DAYS);
  const idx = s.split(/\s*,\s*/).map(x => order.indexOf(x.toUpperCase()));
  if (s && idx.every(n => n >= 0)) {
    const run = idx.length > 2 && idx.every((n, i) => !i || n === idx[i - 1] + 1);
    return run ? DAYS[order[idx[0]]] + ' to ' + DAYS[order[idx[idx.length - 1]]] : idx.map(n => DAYS[order[n]]).join(', ');
  }
  return !/[^A-Z_]/.test(s) && (s.length >= 5 || s.indexOf('_') >= 0) ? s.toLowerCase().replace(/_/g, ' ') : s;
}

// jee_advanced -> JEE Advanced ; JEE_Main, JEE_Advanced -> JEE Main and JEE Advanced
function targetName_(t) {
  const caps = ['JEE', 'NEET', 'EAMCET', 'EAPCET', 'CET', 'KCET', 'BITSAT', 'IIT', 'NDA', 'CBSE', 'ICSE', 'NTSE', 'KVPY'];
  return String(t).split(',').map(p => p.split(/[_\s]+/).filter(Boolean)
    .map(w => caps.indexOf(w.toUpperCase()) >= 0 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')).filter(Boolean).join(' and ');
}

function offeringLine_(o, rules) {
  const detail = spoken_(o.detail);
  const special = rules['OFFERING_' + o.no];
  if (special) return special.replace(/\{detail\}/g, detail);
  return detail ? o.name + ': ' + detail + '.' : o.name + ': blank on the form, check with Charan.';
}

function templateData_(d, rules) {
  const mode = d.payment_mode.toUpperCase();
  const modeName = m => (m === 'FINTECH' ? 'Fintech' : m === 'BULK' ? 'Bulk' : 'VEMI');
  const emiList = arr => arr.map((e, i) => (i + 1) + ') ' + e.date + ': ₹' + inr_(e.amount)).join('; ') || 'none';
  const final = inr_(d.vedantu_total + d.partner_total);
  // No partner fee on the form: the word "partner" is never said.
  const hasPartner = d.partner_total > 0 || d.partner_emis.some(e => e.amount > 0);
  // The form lists the down payment as the first Vedantu row; say it as the down payment, then the EMIs.
  const emis = d.vedantu_emis;
  const down = d.down_payment > 0 && emis.length > 1 && Math.abs(emis[0].amount - d.down_payment) <= 1;
  const vedantuPlan = down
    ? 'first the down payment of ₹' + inr_(emis[0].amount) + ' on ' + emis[0].date + ', then ' + (emis.length - 1) +
      ' installments: ' + emiList(emis.slice(1)) + '.'
    : emiList(emis) + '.';
  const mode3 = mode === 'FINTECH' || mode === 'BULK' ? mode : 'VEMI';
  return Object.assign({}, d, {
    final_fee_line: hasPartner
      ? 'Along with this, the partner fee is ₹' + inr_(d.partner_total) + '. So your final fee is ₹' + final +
        '. It has two parts: ₹' + inr_(d.vedantu_total) + ' to Vedantu and ₹' + inr_(d.partner_total) + ' to the partner.'
      : 'So your final fee is ₹' + final + '.',
    emi_lines: hasPartner
      ? 'Your Vedantu payments are: ' + vedantuPlan + ' Your partner installments are: ' + emiList(d.partner_emis) + '.'
      : 'Your payments are: ' + vedantuPlan,
    payment_mode: modeName(mode),
    duration: spoken_(d.duration),
    batch_type: spoken_(d.batch_type),
    batch_timings: spoken_(d.batch_timings),
    target_name: targetName_(d.target) || 'selected',
    course_code: d.course_name.replace(/\s*\|\s*/g, ' '),
    mrp: inr_(d.mrp),
    scholarship: inr_(d.scholarship),
    scholarship_percent: discountText_(d), // printed on the form (Tuition row, Discount), else worked out
    fee_after_scholarship: inr_(d.mrp - d.scholarship),
    vedantu_total: inr_(d.vedantu_total),
    partner_total: inr_(d.partner_total),
    final_fee: final,
    one_time_total: inr_(d.one_time_total),
    vedantu_emi_list: emiList(d.vedantu_emis),
    partner_emi_list: emiList(d.partner_emis),
    payment_mode_explainer: rules['PAYMENT_' + mode3] || '',
    all_payment_modes: ['VEMI', 'FINTECH', 'BULK'].map(m => rules['PAYMENT_' + m]).join(' '),
    // The chosen mode is explained first, so this lists only the other two.
    other_payment_modes: ['VEMI', 'FINTECH', 'BULK'].filter(m => m !== mode3).map(m => rules['PAYMENT_' + m]).join(' '),
    refund_by_mode: rules['REFUND_' + mode3] || '',
    stream_change_line: d.grade === '11' ? rules.STREAM_11 : rules.STREAM_12,
    offerings_list: d.offerings.map(o => offeringLine_(o, rules)).join(' '),
  });
}

function fill_(template, data) {
  return template.replace(/\{(\w+)\}/g, (m, k) =>
    data[k] !== undefined && data[k] !== '' ? String(data[k]) : `[missing: ${k}]`);
}

function translate_(englishTexts, language, lang) {
  const style = lang.rules.map(r => `- ${r[language]}`).join('\n');
  const examples = Object.keys(lang.phrases)
    .map(k => `English: ${lang.phrases[k].English}\n${language}: ${lang.phrases[k][language]}`)
    .join('\n\n');
  const prompt = `Translate each item of this JSON array of call-script sections into ${language}. It is spoken to a parent on a verification call.
Style rules:
${style}
Words that always stay in English, in English letters: ${lang.keepEnglish}
Never change any number, amount, date, name, email or phone number.
Examples of the exact style:
${examples}

Return ONLY a JSON array of strings, with the same length and order as the input.
INPUT:
${JSON.stringify(englishTexts)}`;
  return ai_(prompt, true, out => {
    if (!Array.isArray(out) || out.length !== englishTexts.length) {
      throw new Error(`${language} translation came back with the wrong number of sections.`);
    }
  });
}

// Numbers in the English text that are missing from the translation.
function lostNumbers_(english, translated) {
  const nums = english.match(/\d[\d,.]*\d|\d/g) || [];
  return nums.filter(n => translated.indexOf(n) < 0);
}

function writeDoc_(d, issues, scripts, outFolderId) {
  const doc = DocumentApp.create(`Verification script - Form ${d.form_no} - ${d.student_name}`);
  const body = doc.getBody();
  body.appendParagraph(`Verification script: Form ${d.form_no}`).setHeading(DocumentApp.ParagraphHeading.TITLE);
  body.appendParagraph(issues.length ? 'CHECK BEFORE THE CALL:\n' + issues.join('\n') : 'All checks passed.');
  Object.keys(scripts).forEach(language => {
    body.appendParagraph(language).setHeading(DocumentApp.ParagraphHeading.HEADING1);
    scripts[language].forEach(s => {
      body.appendParagraph(`Step ${s.step}: ${s.section}`).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      body.appendParagraph(s.text);
    });
  });
  doc.saveAndClose();
  if (outFolderId) DriveApp.getFileById(doc.getId()).moveTo(DriveApp.getFolderById(outFolderId));
  return doc.getUrl();
}

function processForm_(file, s) {
  const pdf = Utilities.base64Encode(file.getBlob().getBytes());
  const d = normalise_(gemini_([
    { inlineData: { mimeType: 'application/pdf', data: pdf } },
    { text: EXTRACT_PROMPT },
  ], true));

  const { issues, url } = buildScript_(d, s);
  const folder = fileForm_(file, d, url, s);
  return { d, issues, url, folderUrl: folder.getUrl() };
}

// Writes the call-script Doc for one form's data: English plus each language on the Settings tab.
function buildScript_(d, s) {
  const issues = checks_(d);
  const data = templateData_(d, rules_());
  const steps = steps_();
  const english = steps.map(st => fill_(st.template, data));
  english.forEach((t, i) => { if (t.indexOf('[missing:') >= 0) issues.push(`Step ${steps[i].step} has a missing value`); });

  const scripts = { English: steps.map((st, i) => ({ step: st.step, section: st.section, text: english[i] })) };
  const lang = language_();
  (s.LANGUAGES || '').split(',').map(x => x.trim()).filter(Boolean).forEach(language => {
    const translated = translate_(english, language, lang);
    translated.forEach((t, i) => {
      const lost = lostNumbers_(english[i], t);
      if (lost.length) issues.push(`${language} step ${steps[i].step} is missing ${lost.join(', ')}`);
    });
    scripts[language] = steps.map((st, i) => ({ step: st.step, section: st.section, text: translated[i] }));
  });

  return { issues, url: writeDoc_(d, issues, scripts, '') };
}

// Menu: Admission Brain > Rebuild a call script. Writes a fresh script from the data already on the
// Forms tab (the form is not read again), puts it in the student's folder and moves the old one to the bin.
function rebuildScriptFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Rebuild a call script', 'Form number:', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const formNo = res.getResponseText().trim();
  const sheet = SpreadsheetApp.getActive().getSheetByName(TAB.forms);
  const rows = sheet.getDataRange().getValues();
  let i = rows.length - 1;
  while (i >= 1 && !(String(rows[i][FORM_COL.formNo]) === formNo && rows[i][FORM_COL.json])) i--;
  if (i < 1) return ui.alert('Form ' + formNo + ' is not on the Forms tab.');
  const row = rows[i];
  const d = normalise_(JSON.parse(row[FORM_COL.json]));
  const r = buildScript_(d, settings_());
  const idOf = url => (String(url).match(/id=([\w-]+)|\/d\/([\w-]+)|folders\/([\w-]+)/) || []).slice(1).find(Boolean);
  const folderId = idOf(row[FORM_COL.folder]);
  if (folderId) DriveApp.getFileById(idOf(r.url)).moveTo(DriveApp.getFolderById(folderId));
  const oldId = idOf(row[FORM_COL.doc]);
  sheet.getRange(i + 1, FORM_COL.doc + 1).setValue(r.url);
  sheet.getRange(i + 1, FORM_COL.checks + 1).setValue(r.issues.join('; ') || 'OK');
  SpreadsheetApp.flush(); // saved before the message box, in case the run can't resume after it
  if (oldId && oldId !== idOf(r.url)) try { DriveApp.getFileById(oldId).setTrashed(true); } catch (e) { /* old script already gone */ }
  ui.alert('New script for form ' + formNo + ':\n' + r.url + (r.issues.length ? '\n\nCheck: ' + r.issues.join('; ') : ''));
}

// The Drive folder that holds every admission form. Made on first use and saved on the Settings tab.
function formsRoot_(s) {
  if (s.INBOX_FOLDER_ID) return DriveApp.getFolderById(s.INBOX_FOLDER_ID);
  const folder = DriveApp.createFolder('Vedantu Admission Forms (APTS)');
  setSetting_('INBOX_FOLDER_ID', folder.getId());
  s.INBOX_FOLDER_ID = folder.getId();
  return folder;
}

function setSetting_(key, value) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(TAB.settings);
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) {
      sheet.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sheet.appendRow([key, value, '']);
}

// Puts the form PDF and its call script into a folder named after the student.
function fileForm_(file, d, docUrl, s) {
  const name = (d.student_name || 'Unknown student') + ' - Form ' + (d.form_no || 'no number');
  const folder = formsRoot_(s).createFolder(name);
  file.setName(name + '.pdf');
  file.moveTo(folder);
  DriveApp.getFileById(DocumentApp.openByUrl(docUrl).getId()).moveTo(folder);
  return folder;
}

// Adds one row to the Forms tab for a processed form.
function recordForm_(r, fileId, status, senderName, senderEmail, emailId) {
  SpreadsheetApp.getActive().getSheetByName(TAB.forms).appendRow([
    new Date(), r.d.form_no, r.d.student_name, r.d.payment_mode,
    r.d.vedantu_total + r.d.partner_total,
    r.issues.join('; ') || 'OK', status, r.url, fileId, JSON.stringify(r.d),
    senderName, senderEmail, '', '', emailId || '', r.folderUrl || '',
  ]);
}

// Menu: Admission Brain > Process new forms
function processNewForms() {
  const s = settings_();
  if (!PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY')) {
    throw new Error('No Gemini API key. Use Admission Brain > API keys > Gemini.');
  }
  const formsSheet = SpreadsheetApp.getActive().getSheetByName(TAB.forms);
  const done = new Set(rowsOf_(TAB.forms).map(r => String(r[FORM_COL.fileId])));
  const files = formsRoot_(s).getFilesByType(MimeType.PDF);

  let count = 0;
  while (files.hasNext()) {
    const file = files.next();
    if (done.has(file.getId())) continue;
    try {
      const r = processForm_(file, s);
      recordForm_(r, file.getId(), r.issues.length ? 'Check needed' : 'Ready', '', '');
    } catch (e) {
      // No file ID on failure, so the form is tried again next time.
      formsSheet.appendRow([new Date(), '', file.getName(), '', '', String(e.message), 'Failed', '', '', '']);
    }
    count++;
  }
  SpreadsheetApp.getActive().toast(`${count} form(s) processed. See the Forms tab.`);
}

// ---------------------------------------------------------------- answering questions

function askBrain(formNo, question, language) {
  const L = ['English', 'Telugu', 'Hindi'].find(x => x.toLowerCase() === String(language).toLowerCase()) || 'English';
  const row = rowsOf_(TAB.forms).find(r => String(r[FORM_COL.formNo]) === String(formNo) && r[FORM_COL.json]);
  const formData = row ? row[FORM_COL.json] : 'No form data found for this form number.';
  const lang = language_();
  const style = L === 'English' ? '' :
    `Answer in ${L}. ${lang.rules.map(r => r[L]).join(' ')} Words that stay in English: ${lang.keepEnglish}.`;

  const prompt = `You are Charan Manoj, an academic associate at Vedantu, on a verification call with a parent (APTS zone).
Answer the parent's question in 1 to 3 short spoken sentences, using ONLY the knowledge and form data below.
Never mention any amount for the examination and lab fee or for caution money.
If the answer is not in the knowledge or the form data, reply with exactly: NOT_FOUND
${style}

KNOWLEDGE
${knowledgeText_()}

FORM DATA
${formData}

PARENT'S QUESTION
${question}`;

  const answer = ai_(prompt, false);
  if (answer.indexOf('NOT_FOUND') >= 0) {
    const callback = (lang.phrases.CALLBACK || {})[L] || (lang.phrases.CALLBACK || {}).English;
    SpreadsheetApp.getActive().getSheetByName(TAB.followUps)
      .appendRow([new Date(), formNo, L, question, 'Charan / academic counselor', 'Open', callback]);
    return { answer: callback, followUp: true };
  }
  return { answer, followUp: false };
}

// Menu: Admission Brain > Ask the brain
function askBrainFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const ask = (msg) => {
    const r = ui.prompt('Ask the brain', msg, ui.ButtonSet.OK_CANCEL);
    return r.getSelectedButton() === ui.Button.OK ? r.getResponseText().trim() : null;
  };
  const formNo = ask('Form No:'); if (formNo === null) return;
  const question = ask("Parent's question:"); if (question === null) return;
  const language = ask('Answer in which language? English, Telugu or Hindi'); if (language === null) return;

  const r = askBrain(formNo, question, language || 'English');
  ui.alert(r.followUp ? 'Not in the brain: callback logged in Follow-ups' : 'Answer', r.answer, ui.ButtonSet.OK);
}

// Web endpoint for the voice agent (stage 3). Deploy > New deployment > Web app.
// POST JSON: {"token": "...", "formNo": "100001", "question": "...", "language": "Telugu"}
function doPost(e) {
  const req = JSON.parse(e.postData.contents);
  const token = PropertiesService.getScriptProperties().getProperty('BRAIN_TOKEN');
  if (!token || req.token !== token) return json_({ error: 'unauthorised' });
  return json_(askBrain(String(req.formNo), String(req.question), String(req.language || 'English')));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
