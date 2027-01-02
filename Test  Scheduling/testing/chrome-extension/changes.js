// Ready for changes in V-Tools (owner, 02-Jan-2027): what the planner needs on the page and in the upload template, found by the words a person reads, never by hidden names.
// Fixed rules, no AI and no key. Certain = it goes on. Not certain = the owner is asked. The answers are in the tab "V-Tools Changes" of the work sheet and come back as `memory`.
// memory = [[what, before, now, answer]], the newest last. Nothing in this file touches the page.
const plain = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cut = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 300); // as it is kept in the sheet

// Every part of the page: [name for people, kind, its words, sole]. sole = with other words it is still certain when it is the only one of its kind in its place. Never for Confirm changes.
const PARTS = {
  template: ['link to the upload template', 'link', ['Download reference template']],
  upload: ['Upload button', 'button', ['Upload'], true],
  remove: ['Remove button of the file', 'button', ['Remove', 'Remove file']],
  review: ['heading of the review page', 'heading', ['Review changes', 'Confirmation - Review Changes']],
  wrong: ['heading of the error page', 'heading', ['Validation results', 'Validation errors']],
  confirm: ['Confirm changes button', 'button', ['Confirm changes']],
  back: ['Back button', 'button', ['Back']],
  rowClass: ['column with the classroom ID', 'column', ['Classroom IDs', 'Classroom ID']],
  rowTitle: ['column with the test title', 'column', ['Test title']],
  rowLog: ['column with the change log', 'column', ['Change log', 'Changes']],
  rowErrors: ['column with the errors', 'column', ['Errors', 'Error']],
  classId: ['field for the classroom ID', 'label', ['Classroom ID']],
  from: ['field for the first date', 'label', ['From date', 'From']],
  to: ['field for the last date', 'label', ['To date', 'To']],
  linked: ['field Test linked', 'label', ['Test linked']],
  search: ['Search button', 'button', ['Search'], true],
  id: ['column with the listing ID', 'column', ['Listing ID']],
  start: ['column with the start time', 'column', ['Test start date time']],
  grace: ['column with the joining grace time', 'column', ['Joining grace time (mins)', 'Joining grace time']],
  result: ['column with the result time', 'column', ['Result date time']],
  testId: ['column with the test ID', 'column', ['Test ID']],
  cancelled: ['column Test cancelled', 'column', ['Test cancelled?']],
  next: ['button for the next page of a list', 'button', ['Next', 'Next page']]
};
const nameOfPart = key => 'Page: ' + PARTS[key][0];
const wordsOf = (key, memory) => PARTS[key][2].concat(memory.filter(m => m[0] === nameOfPart(key) && m[2]).map(m => m[2])).map(plain);
// Which of these texts is the part? { i } = certain, { i, fresh } = certain by its place, with new words, { many } = there more than once, {} = ask
// By its place only when nothing else of this kind is there that we do not know, and never when the new words sound like more than one step.
const RISKY = /confirm|schedul|publish|delete|remove|clear|cancel|apply|save|done|finish/i;
function choose(key, texts, memory = []) {
  const words = wordsOf(key, memory), hit = texts.map((t, i) => words.includes(plain(t)) ? i : -1).filter(i => i >= 0);
  if (hit.length) return hit.length === 1 ? { i: hit[0] } : { many: hit.length };
  const others = Object.keys(PARTS).filter(k => k !== key && PARTS[k][1] === PARTS[key][1]).flatMap(k => wordsOf(k, memory));
  const free = texts.map((t, i) => plain(t) && !others.includes(plain(t)) ? i : -1).filter(i => i >= 0);
  return PARTS[key][3] && free.length === 1 && !RISKY.test(texts[free[0]]) ? { i: free[0], fresh: true } : {};
}
// The ones that look most like it come first
const nearest = (texts, word) => { const mine = plain(word).split(' '), score = t => plain(t).split(' ').filter(w => mine.includes(w)).length; return texts.map((t, i) => [t, i, score(t)]).sort((a, b) => b[2] - a[2] || a[1] - b[1]); };

// The upload template as it was on 02-Jan-2027: 16 columns. The first 15 are those of our CSV (CSV_HEAD), the 16th is only filled for JMMT tests.
const DATE_NOTE = 'format: dd/mm/yy HH24:MM ';
const COLS = [
  ['Listing ID', 'Leave this empty for a new listing that needs to be added'], ['Classroom Ids*', 'Valid batchID or comma separated batchIDs.'], ['Test Title*', 'Let us follow a good naming scheme here'],
  ['Test Type*', 'REGULAR/BENCHMARK-TYPE/MOCK/MISC'],
  ['Test Start Date Time', DATE_NOTE + '(If the test start date time is not given the test would be assumed to be a normal test and would be immediately available for student attempt)'],
  ['Joining Grace Time(mins)*', 'e.g. 10 (This is just another way of inputing the max start timewhich exists in our current CMDS)'],
  ['Result Date Time', DATE_NOTE + '(If this is empty the result would be declared instantly or in case of subjective tests the ResultDateTime need not be defined)'],
  ['Subjects*', 'comma separated list of valid subject names'], ['Syllabus Type*', 'FULL/OPEN'], ['Syllabus', 'For Open Syllabus type, below entry is mandatory'], ['Test Id', 'valid TestID'], ['Test Cancelled?', 'Y/N'],
  ['Number of Days Test is Valid', 'No of days Subjective test will be avaiilable to attempt'], ['tags', ''], ['Jumbling Allowed?', 'Y/N'], ['Exam Integrity Rules?', 'OFF/STANDARD/AI_ASSISTED']];
const SAME = 'The same column', EMPTY = 'Leave it empty', VALUE = 'Value: ', KEEP = 'The same values as before', GONE = 'Gone, we do not need it';
// "OFF/STANDARD/AI_ASSISTED" -> the values that V-Tools allows, or null
const allowed = note => /^[\w-]+(\s*\/\s*[\w-]+)+$/.test(note.trim()) && !/^dd\/mm/i.test(note.trim()) ? note.split('/').map(x => x.trim()) : null;

/**
 * V-Tools' template against what we fill in. rows = our CSV (two heading rows, then the tests), in our own order.
 * { stop } = the owner has to do it by hand. { ask } = one question, ask it, remember the answer and call this again. Otherwise { cols, learn }: cols = the columns of the file to upload, learn = what to remember without asking.
 * A question: { text, choices: [{ text, row }], type, star }. row = what goes into the memory. type = a value can also be typed.
 */
function matchTemplate(text, rows, memory = []) {
  const [heads = [], notes = []] = parseCsv(String(text).replace(/^\ufeff/, '').slice(0, 200000)).map(r => r.map(c => c.trim())), tests = rows.slice(2), what = 'Template column';
  while (heads.length && !heads.at(-1)) heads.pop();
  if (heads.length < 5 || heads.some(h => !h || h.length > 120 || /[<>]/.test(h)) || !notes.some(Boolean)) return { stop: 'The upload template of V-Tools looks completely different, so I cannot fill it in.' };
  if (new Set(heads.map(plain)).size < heads.length) return { stop: 'The upload template of V-Tools has the same column twice.' };
  const said = h => memory.findLast(m => m[0] === what && m[2] && plain(m[2]) === plain(cut(h)));
  const at = heads.map(h => { const i = COLS.findIndex(c => plain(c[0]) === plain(h)), m = i < 0 && said(h); return m && m[3] === SAME ? COLS.findIndex(c => c[0] === m[1]) : i; });
  const used = at.filter(i => i >= 0), gone = COLS.map((c, i) => i).filter(i => !used.includes(i));
  if (new Set(used).size < used.length) return { stop: 'Two columns of the upload template would get the same values. Delete the wrong line in the tab V-Tools Changes.' };
  for (const [j, h] of heads.entries()) {
    const note = notes[j] || '', i = at[j], list = allowed(note), star = /\*/.test(h);
    if (i < 0 && !said(h)) {
      const lost = nearest(gone.map(g => COLS[g][0]), h).map(x => x[0]), choices = lost.map(g => ({ text: 'It is the old column ' + g, row: [what, g, cut(h), SAME] }));
      if (!star) choices.push({ text: EMPTY, row: [what, '', cut(h), EMPTY] });
      for (const v of list || []) choices.push({ text: v, row: [what, '', cut(h), VALUE + v] });
      return { ask: { text: [`The upload file of V-Tools has a column that I do not know: "${h}".`, note && `V-Tools says about it: ${cut(note)}`, lost.length && `No longer there: ${lost.join(', ')}.`, star && 'The * means that it must be filled in.', 'What shall I do with it? The answer counts for all exams.'].filter(Boolean).join('\n'), choices, type: !list, typed: v => [what, '', cut(h), VALUE + cut(v)] } };
    }
    if (i >= 0 && plain(note) !== plain(COLS[i][1])) {
      const mine = [...new Set(tests.map(r => r[i] || '').filter(Boolean))], note_ = 'Template note: ' + COLS[i][0];
      if (list && mine.every(v => list.includes(v)) || memory.some(m => m[0] === note_ && m[2] === cut(note))) continue;
      return { ask: { text: [`V-Tools has changed its note about the column "${h}".`, `Before: ${cut(COLS[i][1]) || 'nothing'}`, `Now: ${cut(note) || 'nothing'}`, mine.length ? `We would send, for example: ${cut(mine[0])}` : 'We leave this column empty.', 'Is that still right?'].join('\n'), choices: [{ text: KEEP, row: [note_, cut(COLS[i][1]), cut(note), KEEP] }] } };
    }
  }
  const must = 'Template column must be filled', filled = h => memory.findLast(m => m[0] === must && plain(m[2]) === plain(cut(h)) && String(m[3]).startsWith(VALUE));
  for (const [j, h] of heads.entries()) {
    const i = at[j], list = allowed(notes[j] || '');
    if (i < 0 || !/\*/.test(h) || /\*/.test(COLS[i][0]) || filled(h) || tests.every(r => r[i])) continue;
    const row = v => [must, COLS[i][0], cut(h), VALUE + cut(v)];
    return { ask: { text: [`The column "${h}" of the upload file must now be filled in. We leave it empty for some exams.`, notes[j] && `V-Tools says about it: ${cut(notes[j])}`, 'What shall I write there? The answer counts for all exams that have nothing in it.'].filter(Boolean).join('\n'), choices: (list || []).map(v => ({ text: v, row: row(v) })), type: !list, typed: row } };
  }
  const need = gone.filter(i => tests.some(r => r[i]));
  if (need.length) return { stop: `The upload template of V-Tools no longer has the column ${need.map(i => COLS[i][0]).join(', ')}, and we need it.` };
  return { cols: heads.map((h, j) => ({ head: h, note: notes[j] || '', i: at[j], value: String((at[j] < 0 ? said(h) : filled(h))?.[3] || '').replace(/^(Value: )?([^]*)$/, (m, v, x) => v ? x : '') })),
    learn: gone.filter(i => !memory.some(m => m[0] === what && m[1] === COLS[i][0] && !m[2])).map(i => [what, COLS[i][0], '', GONE]) };
}
// Our CSV, written again with the columns of the template
const fillTemplate = (csv, cols) => csvText([cols.map(c => c.head), cols.map(c => c.note)].concat(parseCsv(csv).slice(2).map(r => cols.map(c => c.i >= 0 ? r[c.i] || c.value : c.value))));
// One line of the memory in words
const changeText = ([what, before, now, answer]) => `${what}: ${before ? `"${before}"` : 'new'} -> ${now ? `"${now}"` : 'gone'}. ${answer}`;

if (typeof module !== 'undefined') module.exports = { PARTS, COLS, choose, PAGE_WORDS: wordsOf, nearest, allowed, matchTemplate, fillTemplate, changeText, nameOfPart, plain, cut };
