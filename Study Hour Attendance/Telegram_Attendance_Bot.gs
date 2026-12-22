/**
 * Adilabad Study Hour Attendance — Telegram Bot (Google Apps Script)
 *
 * ZERO hardcoded secrets! Set these in:
 *   Project Settings -> Script Properties:
 *     TELEGRAM_BOT_TOKEN  (required) Token from @BotFather
 *     ALLOWED_CHAT_ID     (required after /id) Your numeric Telegram chat ID
 *     GROQ_API_KEY        (optional, for voice notes - primary) Free key from console.groq.com
 *     GROQ_API_KEYS       (optional) More Groq keys, comma separated; the next is used when one is over its limit
 *     GEMINI_API_KEY      (optional, voice-note fallback + photos) Free key from aistudio.google.com
 *     GEMINI_API_KEYS     (optional) More Gemini keys, comma separated; the next is used when one is over its limit
 *     GEMINI_IMAGE_MODEL  (optional) Model for photos, default gemini-helium
 *     WEBHOOK_SECRET      (optional, recommended) Any random text you choose
 *     WEB_APP_URL         (optional, for setTelegramWebhook()) Your /exec URL
 *     SPREADSHEET_ID      (optional) Defaults to Daily Absentee Remarks_APTS Sheet
 *     SHEET_NAME          (optional) Defaults to "Study Hour attendance"
 *     CENTER_FILTER       (optional) Defaults to "Adilabad"
 *     EMAIL_TIME, REMINDER_TIME, FINISH_TIME  (optional) HH:mm IST, default 18:30, 18:45, 19:30
 *     GROUP_CHAT_ID       (optional) Telegram group (with Topics) the bot also works in
 *     GROUP_TOPIC_ID      (optional) The one topic (message_thread_id) it listens to there.
 *                         Only ALLOWED_CHAT_ID's own messages in that topic are read;
 *                         every other topic and member is ignored without a reply.
 *                         Private chat keeps working; both share one list per day,
 *                         and the 6:45 / 7:30 PM reminders go to the topic.
 *
 * How a day works (one running list per day):
 *   1. Every text message or voice note ADDS its names to today's waiting list.
 *      Names from earlier messages are never dropped or replaced.
 *   2. The preview shows the whole waiting list with a tick per student.
 *      Tap a name to untick it, then tap "Mark N Present".
 *   3. Approving writes ONLY "P". It never writes "A".
 *   4. "A" is written only by "Finish day", which asks for a second
 *      confirmation and only fills students who have no mark yet.
 *   5. Turning an existing "P" into "A" needs an explicit "absent: name"
 *      message and its own confirmation.
 *   6. Strictly filters Center = Adilabad (never touches other centers).
 *   7. Fuzzy-matches names (typos, missing words), prioritising Column F = Yes.
 */

var DEFAULT_SPREADSHEET_ID = '1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU';
var DEFAULT_SHEET_NAME = 'Study Hour attendance';
var DEFAULT_CENTER = 'Adilabad';
var SHEET_GID = '1391994392';
var TIMEZONE = 'Asia/Kolkata';
var MAX_TOGGLE_BUTTONS = 60;
var AUTO_MATCH_MIN = 0.7;    // below this a name is never added by itself: closest students shown as buttons
var MAX_CHOICES_SHOWN = 6;  // unclear names shown as tap-to-choose at once (Telegram allows 100 buttons)
var DEFAULT_EMAIL_TIME = '18:30';    // IST — counts email to the owner
var DEFAULT_REMINDER_TIME = '18:45'; // IST — "send today's names" reminder
var DEFAULT_FINISH_TIME = '19:30';   // IST — "Finish day" reminder

// Set by getConfig_(): lets the send/state helpers below know the group topic
// without threading cfg through every call.
var ROUTE_ = { ownerId: '', groupChatId: '', topicId: '' };

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  ROUTE_ = {
    ownerId: (props.getProperty('ALLOWED_CHAT_ID') || '').trim(),
    groupChatId: (props.getProperty('GROUP_CHAT_ID') || '').trim(),
    topicId: (props.getProperty('GROUP_TOPIC_ID') || '').trim()
  };
  return {
    token: (props.getProperty('TELEGRAM_BOT_TOKEN') || '').trim(),
    allowedChatId: ROUTE_.ownerId,
    groupChatId: ROUTE_.groupChatId,
    groupTopicId: ROUTE_.topicId,
    geminiKeys: geminiKeys_(props),
    imageModel: (props.getProperty('GEMINI_IMAGE_MODEL') || '').trim(),
    groqKeys: groqKeys_(props),
    webhookSecret: (props.getProperty('WEBHOOK_SECRET') || '').trim(),
    webAppUrl: (props.getProperty('WEB_APP_URL') || '').trim(),
    spreadsheetId: (props.getProperty('SPREADSHEET_ID') || DEFAULT_SPREADSHEET_ID).trim(),
    sheetName: (props.getProperty('SHEET_NAME') || DEFAULT_SHEET_NAME).trim(),
    center: (props.getProperty('CENTER_FILTER') || DEFAULT_CENTER).trim()
  };
}

/**
 * Where an update came from:
 *   'private' — the owner's own chat with the bot
 *   'topic'   — the owner, inside the attendance topic of the group
 *   'ignore'  — any other group, topic or member (no reply, nothing written)
 *   'other'   — someone else's private chat (gets "Not authorized")
 */
function updateSource_(cfg, chat, threadId, fromId) {
  var chatId = String(chat && chat.id);
  if (cfg.groupChatId && chatId === cfg.groupChatId) {
    var inTopic = !!cfg.groupTopicId && String(threadId || '') === cfg.groupTopicId;
    var fromOwner = !!cfg.allowedChatId && String(fromId || '') === cfg.allowedChatId;
    return (inTopic && fromOwner) ? 'topic' : 'ignore';
  }
  if (chat && chat.type && chat.type !== 'private') return 'ignore';
  if (cfg.allowedChatId && chatId === cfg.allowedChatId) return 'private';
  return 'other';
}

/** Group topic and private chat share one list per day, kept under the owner's ID. */
function stateOwner_(chatId) {
  chatId = String(chatId);
  if (ROUTE_.groupChatId && chatId === ROUTE_.groupChatId && ROUTE_.ownerId) return ROUTE_.ownerId;
  return chatId;
}

/** Where reminders go: the attendance topic if the group is set up, else the private chat. */
function homeChatId_(cfg) {
  return (cfg.groupChatId && cfg.groupTopicId) ? cfg.groupChatId : cfg.allowedChatId;
}

function doGet(e) {
  var cfg = getConfig_();
  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : '';
  if (action === 'auth_done') {
    var pollKey = (PropertiesService.getScriptProperties().getProperty('AUTH_POLL_KEY') || '').trim();
    if (cfg.webhookSecret || pollKey) {
      var provided = (e && e.parameter && e.parameter.key) ? String(e.parameter.key) : '';
      var okKey = (cfg.webhookSecret && provided === cfg.webhookSecret) || (pollKey && provided === pollKey);
      if (!okKey) {
        return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    var ts = Number(PropertiesService.getScriptProperties().getProperty('AUTH_DONE_AT') || '0');
    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      auth_done_at: ts,
      auth_done_iso: ts ? new Date(ts).toISOString() : ''
    })).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutput('Adilabad Attendance Bot is running.');
}

function doPost(e) {
  var cfg = getConfig_();
  try {
    if (!cfg.token) {
      return HtmlService.createHtmlOutput('Missing TELEGRAM_BOT_TOKEN');
    }
    if (cfg.webhookSecret) {
      var provided = (e && e.parameter && e.parameter.key) ? String(e.parameter.key) : '';
      if (provided !== cfg.webhookSecret) {
        return HtmlService.createHtmlOutput('Unauthorized');
      }
    }

    var body = JSON.parse(e.postData.contents);

    // Deduplicate retries from Telegram using update_id
    if (body.update_id !== undefined) {
      var cache = CacheService.getScriptCache();
      var dedupKey = 'tg_upd_' + String(body.update_id);
      if (cache.get(dedupKey)) {
        return HtmlService.createHtmlOutput('OK');
      }
      cache.put(dedupKey, '1', 600);
    }

    if (body.callback_query) {
      handleCallback_(cfg, body.callback_query);
    } else if (body.message && (body.message.voice || body.message.audio)) {
      handleVoiceMessage_(cfg, body.message);
    } else if (body.message && (body.message.photo || isImageDocument_(body.message.document))) {
      handlePhotoMessage_(cfg, body.message);
    } else if (body.message && body.message.text) {
      handleMessage_(cfg, body.message);
    }
  } catch (err) {
    Logger.log('doPost error: ' + (err && err.stack ? err.stack : err));
    try {
      if (cfg.token && cfg.allowedChatId) {
        sendTelegramMessage_(cfg.token, cfg.allowedChatId, 'Error: ' + escapeHtml_(String(err.message || err)));
      }
    } catch (_) {}
  }
  return HtmlService.createHtmlOutput('OK');
}

// ---------------------------------------------------------------------------
// Incoming messages
// ---------------------------------------------------------------------------

function handleMessage_(cfg, message) {
  var chatId = String(message.chat.id);
  // In groups Telegram may send "/status@BotName"
  var text = String(message.text || '').trim().replace(/^(\/[a-z]+)@\w+/i, '$1');
  if (text === '/uploader' && isAuthPlace_(cfg, message.chat, message.message_thread_id, message.from && message.from.id)) {
    sendUploaderMenu_(cfg, chatId, message.message_thread_id);
    return;
  }
  var source = updateSource_(cfg, message.chat, message.message_thread_id, message.from && message.from.id);
  if (source === 'ignore') return;

  // Always let the user discover their own chat ID during initial setup
  if (text === '/id' || (!cfg.allowedChatId && text === '/start')) {
    sendTelegramMessage_(
      cfg.token,
      chatId,
      'Your Telegram chat ID is: <code>' + chatId + '</code>' +
      (source === 'topic' ? ' (topic <code>' + message.message_thread_id + '</code>)' : '') + '\n\n' +
      'Save it in Apps Script → Project Settings → Script Properties as <b>ALLOWED_CHAT_ID</b>.'
    );
    return;
  }

  // Strictly block everyone except ALLOWED_CHAT_ID (private chat or the attendance topic)
  if (source !== 'private' && source !== 'topic') {
    sendTelegramMessage_(cfg.token, chatId, 'Not authorized. Set ALLOWED_CHAT_ID in Script Properties.');
    return;
  }

  if (text === '/start' || text === '/help') {
    sendTelegramMessage_(cfg.token, chatId, helpText_());
    return;
  }
  if (text === '/status') {
    sendTodayStatus_(cfg, chatId);
    return;
  }
  if (text === '/list') {
    resendWaitingList_(cfg, chatId);
    return;
  }
  if (text === '/finish') {
    startFinish_(cfg, chatId);
    return;
  }

  // Plain-English requests ("mark the blanks A", "how many are blank?")
  var intent = detectIntent_(text);
  if (intent === 'finish') {
    startFinish_(cfg, chatId);
    return;
  }
  if (intent === 'status') {
    sendTodayStatus_(cfg, chatId);
    return;
  }
  if (intent === 'absent') {
    startAbsentCorrection_(cfg, chatId, parseNameList_(stripAbsentWords_(text)));
    return;
  }

  var absentNames = parseCommandNames_(text, /^\s*(?:mark\s+)?absent\b\s*[:\-]?\s*/i);
  if (absentNames) {
    startAbsentCorrection_(cfg, chatId, absentNames);
    return;
  }

  var removeNames = parseCommandNames_(text, /^\s*remove\b\s*[:\-]?\s*/i);
  if (removeNames) {
    removeFromWaiting_(cfg, chatId, removeNames);
    return;
  }

  // Anything else is a list of Present student names ("Mark X as present" works too)
  var inputNames = parseNameList_(stripPresentWords_(text));
  if (inputNames.length === 0) {
    sendTelegramMessage_(cfg.token, chatId, 'No student names detected. Send names separated by commas or new lines.');
    return;
  }
  addNamesAndPreview_(cfg, chatId, inputNames, null, null);
}

/**
 * Recognises plain-English requests so they are not looked up as student names.
 *   'finish' — "mark the blanks A", "Black students mark them A", "absent all blanks"
 *              (only opens the Finish confirmation; nothing is written without Yes)
 *   'absent' — "Mark K John Aditya as absent", "Ravi absent", "Ravi A"
 *              (named students → A, after one Yes)
 *   'status' — "how many are blank?", "mark up centre", "summary"
 *   null     — anything else (Present names)
 */
var STATUS_WORDS_RE_ = / (?:status|how many|count|counts|summary|report|check|centre|center|centers|centres|markup|mark up|overview|brief|position) /;

function detectIntent_(text) {
  var raw = String(text || '');
  var t = ' ' + raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  // Questions always get the counts, never a write ("is it marked A or blank? check")
  if (/ (?:want to know|how many|whether|or) /.test(t) || /\?/.test(raw)) {
    return (STATUS_WORDS_RE_.test(t) || / (?:want to know|blank|blanks|marked|whether) /.test(t)) ? 'status' : null;
  }
  var saysPresent = / (?:present|presents) /.test(t);
  var saysAbsent = / (?:absent|absence|absents) /.test(t) ||
    // a lone capital A meaning Absent: at the very end ("Ravi A", "mark them A") or after as/to ("as A")
    /(?:^|\s)A\s*(?:please|pls|now)?\s*[.!]*\s*$/.test(raw) || /\b(?:as|to)\s+A\b/.test(raw) ||
    / (?:as|to|them|mark|marks|marked|with|put|give) a (?:(?:please|pls|now|only|also) )*$/.test(t);
  if (saysAbsent && !saysPresent) {
    var meansTheRest = / (?:blank|blanks|black|blacks|empty|remaining|rest|unmarked|left|others|everyone|everybody|all|them) /.test(t);
    return meansTheRest ? 'finish' : 'absent';
  }
  if (STATUS_WORDS_RE_.test(t)) return 'status';
  return null;
}

/** "Mark K John Aditya as absent." → "K John Aditya" (keeps commas / new lines between names). */
function stripAbsentWords_(text) {
  return String(text || '')
    .replace(/\b(?:mark|marks|marked|make|put|give|please|pls|sir|madam|now|them|him|her|student|students|is|are|was|as|to|absent|absence|absents|attendance)\b/gi, ' ')
    .replace(/(^|\s)A(?=\s*[.!,;]*\s*$|\s*[,;\n])/g, '$1')
    .replace(/\band\b/gi, ',')
    .replace(/[.!:]+/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** "Mark Farhan Ali as present" → "Farhan Ali". */
function stripPresentWords_(text) {
  return String(text || '')
    .replace(/^\s*(?:mark|marks|make|put)\b/i, ' ')
    .replace(/\b(?:as|is|are)\s+(?:present|P)\b/gi, ' ')
    .replace(/\b(?:present|presents)\b/gi, ' ')
    .replace(/(^|\s)P(?=\s*[.!,;]*\s*$)/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function helpText_() {
  return '<b>Adilabad Study Hour Attendance Bot</b>\n\n' +
    '<b>Adding Present students</b>\n' +
    '• Send names as text or a voice note, as many messages as you like.\n' +
    '• Every message is ADDED to today\'s waiting list. Nothing earlier is lost.\n' +
    '• Tap a name in the list to untick it, then tap <b>Mark N Present</b>.\n' +
    '• Approving only writes <b>P</b>. It never marks anyone absent.\n\n' +
    '<b>Absent</b>\n' +
    '• Tap <b>Finish day</b> (or send /finish) when everyone present is in. ' +
    'It shows who will get <b>A</b> and waits for your Yes.\n' +
    '• To mark a student absent send: <code>name absent</code> or <code>Mark name as absent</code> (asks first).\n' +
    '• To mark an absent student present send: <code>name present</code> (or just the name).\n' +
    '• Centre brief (P / A / blank): send <code>centre</code> or /status.\n' +
    '• To drop a name from the waiting list send: <code>remove: name</code>\n\n' +
    '<b>Commands</b>\n' +
    '/list — show today\'s waiting list again\n' +
    '/status — today\'s P / A / blank counts\n' +
    '/finish — mark remaining students absent (asks first)\n' +
    '   (or just type "mark the blanks A")\n' +
    '/id — show your chat ID\n\n' +
    'Voice notes: Groq first, Gemini as backup.\n' +
    'Photo of the sign-in sheet: Gemini reads the names; you still approve.';
}

function handleVoiceMessage_(cfg, message) {
  var chatId = String(message.chat.id);
  var source = updateSource_(cfg, message.chat, message.message_thread_id, message.from && message.from.id);
  if (source === 'ignore') return;
  if (source !== 'private' && source !== 'topic') {
    sendTelegramMessage_(cfg.token, chatId, 'Not authorized. Set ALLOWED_CHAT_ID in Script Properties.');
    return;
  }
  if (!cfg.geminiKeys.length && !cfg.groqKeys.length) {
    sendTelegramMessage_(
      cfg.token,
      chatId,
      'Voice notes need a free <b>GROQ_API_KEY</b> and/or <b>GEMINI_API_KEY</b>.\n\n' +
      '1. Groq: console.groq.com/keys\n' +
      '2. Gemini: aistudio.google.com/apikey\n' +
      '3. Add either (or both) in Apps Script → Project Settings → Script Properties.\n' +
      '4. Send the voice note again!'
    );
    return;
  }

  var media = message.voice || message.audio;
  var fileId = media.file_id;
  var mimeType = media.mime_type || 'audio/ogg';
  if (mimeType === 'audio/oga') mimeType = 'audio/ogg';

  sendTelegramMessage_(cfg.token, chatId, 'Listening to voice note...');

  var sheetInfo = loadCenterRoster_(cfg);
  if (sheetInfo.error) {
    sendTelegramMessage_(cfg.token, chatId, sheetInfo.error);
    return;
  }

  var fileMetaRaw = tgApi_(cfg.token, 'getFile', { file_id: fileId });
  var fileMeta = JSON.parse(fileMetaRaw);
  if (!fileMeta.ok || !fileMeta.result || !fileMeta.result.file_path) {
    sendTelegramMessage_(cfg.token, chatId, 'Could not download the voice note from Telegram.');
    return;
  }
  var filePath = fileMeta.result.file_path;
  var ext = filePath.split('.').pop() || 'ogg';
  if (ext === 'oga') ext = 'ogg'; // Telegram voice notes are OGG/Opus saved as .oga; Groq only accepts .ogg
  var dlUrl = 'https://api.telegram.org/file/bot' + cfg.token + '/' + filePath;
  var audioBlob = UrlFetchApp.fetch(dlUrl, { muteHttpExceptions: true }).getBlob().setName('voice.' + ext);
  var audioB64 = Utilities.base64Encode(audioBlob.getBytes());

  var sortedRoster = sheetInfo.roster
    .slice()
    .sort(function(a, b) { return (b.isYes ? 1 : 0) - (a.isYes ? 1 : 0); });
  var vocab = sortedRoster.map(function(s) { return s.name; }).slice(0, 900);
  var groqPrompt = sortedRoster.filter(function(s) { return s.isYes; }).map(function(s) { return s.name; }).join(', ').slice(0, 600);

  var transcript = '';
  var engineLabel = '';
  var groqError = null;

  // Primary: Groq Whisper-large-v3-turbo (fast)
  if (cfg.groqKeys.length) {
    try {
      transcript = transcribeVoiceWithGroq_(cfg.groqKeys, audioBlob, groqPrompt);
      if (transcript) engineLabel = 'Groq';
    } catch (err) {
      groqError = String(err.message || err);
      Logger.log('Groq failed, trying Gemini fallback: ' + groqError);
    }
  }

  // Fallback (or standalone): Gemini Transcribe 1 (custom_vocabulary with all names)
  if (!transcript && cfg.geminiKeys.length) {
    try {
      transcript = transcribeVoiceWithGemini_(cfg, audioB64, mimeType, vocab);
      if (transcript) engineLabel = groqError ? 'Gemini fallback' : 'Gemini';
    } catch (err2) {
      Logger.log('Gemini transcribe error: ' + String(err2.message || err2));
      if (groqError) {
        throw new Error('Both transcription engines failed. Groq: ' + groqError + ' | Gemini: ' + String(err2.message || err2));
      }
      throw err2;
    }
  }

  if (!transcript) {
    sendTelegramMessage_(cfg.token, chatId, 'Could not transcribe any speech from that voice note. Please try again clearly.');
    return;
  }

  var spokenIntent = detectIntent_(transcript);
  if (spokenIntent) {
    sendTelegramMessage_(cfg.token, chatId, 'Heard (' + escapeHtml_(engineLabel) + '): <i>' + escapeHtml_(transcript) + '</i>');
    if (spokenIntent === 'finish') startFinish_(cfg, chatId);
    else if (spokenIntent === 'absent') startAbsentCorrection_(cfg, chatId, parseSpokenNames_(stripAbsentWords_(transcript), sheetInfo.roster));
    else sendTodayStatus_(cfg, chatId);
    return;
  }

  // A voice note that starts with "absent ..." is a P → A correction request
  if (/^\s*(?:mark\s+)?absent\b/i.test(transcript)) {
    var spokenAbsent = parseSpokenNames_(transcript.replace(/^\s*(?:mark\s+)?absent\b\s*[:\-,]?\s*/i, ''), sheetInfo.roster);
    sendTelegramMessage_(cfg.token, chatId, 'Heard (' + escapeHtml_(engineLabel) + '): <i>' + escapeHtml_(transcript) + '</i>');
    startAbsentCorrection_(cfg, chatId, spokenAbsent);
    return;
  }

  var inputNames = parseSpokenNames_(transcript, sheetInfo.roster);
  if (inputNames.length === 0) {
    sendTelegramMessage_(cfg.token, chatId, 'Heard (' + escapeHtml_(engineLabel) + '): <i>' + escapeHtml_(transcript) + '</i>\n\nNo student names detected.');
    return;
  }

  addNamesAndPreview_(cfg, chatId, inputNames, transcript, engineLabel);
}

// ---------------------------------------------------------------------------
// Photo of the handwritten sign-in sheet → Gemini reads the names → same preview
// ---------------------------------------------------------------------------

function isImageDocument_(doc) {
  return !!(doc && /^image\//i.test(String(doc.mime_type || '')));
}

function handlePhotoMessage_(cfg, message) {
  var chatId = String(message.chat.id);
  var source = updateSource_(cfg, message.chat, message.message_thread_id, message.from && message.from.id);
  if (source === 'ignore') return;
  if (source !== 'private' && source !== 'topic') {
    sendTelegramMessage_(cfg.token, chatId, 'Not authorized. Set ALLOWED_CHAT_ID in Script Properties.');
    return;
  }
  if (!cfg.geminiKeys.length) {
    sendTelegramMessage_(cfg.token, chatId,
      'Reading photos needs a free <b>GEMINI_API_KEY</b> (aistudio.google.com/apikey).\n' +
      'Add it in Apps Script → Project Settings → Script Properties, then send the photo again.\n' +
      'More keys can go in <b>GEMINI_API_KEYS</b>, separated by commas.');
    return;
  }

  // Largest size of a photo, or an image sent as a file
  var file = message.photo ? message.photo[message.photo.length - 1] : message.document;
  if (file.file_size && file.file_size > 19 * 1024 * 1024) {
    sendTelegramMessage_(cfg.token, chatId, 'That image is too big (over 19 MB). Please send it as a normal photo.');
    return;
  }

  sendTelegramMessage_(cfg.token, chatId, '📷 Reading the photo...');

  var sheetInfo = loadCenterRoster_(cfg);
  if (sheetInfo.error) {
    sendTelegramMessage_(cfg.token, chatId, sheetInfo.error);
    return;
  }

  var fileMeta = JSON.parse(tgApi_(cfg.token, 'getFile', { file_id: file.file_id }));
  if (!fileMeta.ok || !fileMeta.result || !fileMeta.result.file_path) {
    sendTelegramMessage_(cfg.token, chatId, 'Could not download the photo from Telegram.');
    return;
  }
  var filePath = fileMeta.result.file_path;
  var mimeType = (message.document && message.document.mime_type) ||
    (/\.png$/i.test(filePath) ? 'image/png' : /\.webp$/i.test(filePath) ? 'image/webp' : 'image/jpeg');
  var dlUrl = 'https://api.telegram.org/file/bot' + cfg.token + '/' + filePath;
  var imageB64 = Utilities.base64Encode(UrlFetchApp.fetch(dlUrl, { muteHttpExceptions: true }).getBlob().getBytes());

  var names = readNamesFromPhoto_(cfg, imageB64, mimeType, sheetInfo.roster);
  if (!names.length) {
    sendTelegramMessage_(cfg.token, chatId,
      'No student names found in that photo. Try again with the whole sheet in frame, straight on, in good light.');
    return;
  }

  // Marks: if any name is marked present, only those count. With no marks at all,
  // every written name counts (a sheet students sign as they arrive).
  var anyPresent = names.some(function(n) { return n.mark === 'present'; });
  var take = names.filter(function(n) { return anyPresent ? n.mark === 'present' : n.mark !== 'absent'; });
  var skipped = names.filter(function(n) { return take.indexOf(n) === -1; });

  var notes = ['📷 <b>Read from the photo:</b> ' + names.length + ' name(s)' +
    (anyPresent ? ', ' + take.length + ' marked present' : '') + '.'];
  if (skipped.length) {
    notes.push('<b>Skipped (not marked present on the sheet):</b> ' +
      skipped.map(function(n) { return escapeHtml_(n.name); }).join(', '));
  }
  addNamesAndPreview_(cfg, chatId, take.map(function(n) { return n.name; }), null, null, notes);
}

/**
 * Ask Gemini for every handwritten name on the sheet and the mark beside it.
 * Returns [{ name, mark: 'present' | 'absent' | 'none' }]. The class list is
 * given only as spelling help; the photo is not stored (store: false).
 */
function readNamesFromPhoto_(cfg, imageB64, mimeType, roster) {
  var classList = roster.map(function(s) { return s.name; }).slice(0, 900).join(', ');
  var prompt =
    'This is a photo of a handwritten study-hour attendance sheet from a coaching centre.\n' +
    'List every student name written on it, top to bottom. For each name give "mark":\n' +
    '- "present" if it has a tick, P, signature or other present mark next to it,\n' +
    '- "absent" if it is marked A, crossed out or otherwise marked absent,\n' +
    '- "none" if the sheet has no marks next to names at all.\n' +
    'When a written name clearly matches a name in the class list below, use the class-list spelling; ' +
    'otherwise copy what is written. Ignore headings, dates, times, serial numbers and teacher names.\n' +
    'Reply with JSON only: {"names":[{"name":"...","mark":"present|absent|none"}]}\n\n' +
    'Class list: ' + classList;
  var payload = {
    model: cfg.imageModel || 'gemini-helium',
    store: false,
    input: [
      { type: 'text', text: prompt },
      { type: 'image', mime_type: mimeType, data: imageB64 }
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          names: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                mark: { type: 'string', enum: ['present', 'absent', 'none'] }
              },
              required: ['name', 'mark']
            }
          }
        },
        required: ['names']
      }
    }
  };

  var json;
  try {
    json = geminiInteract_(cfg, payload);
  } catch (err) {
    var msg = String(err.message || err);
    if (/HTTP (404|429|5\d\d)/.test(msg) && payload.model !== 'gemini-3.5-flash-lite') {
      payload.model = 'gemini-3.5-flash-lite'; // busy, over limit, renamed or retired: try the light one
      json = geminiInteract_(cfg, payload);
    } else if (/HTTP 400/.test(msg)) {
      delete payload.response_format;          // the prompt already asks for JSON
      json = geminiInteract_(cfg, payload);
    } else {
      throw err;
    }
  }
  return parsePhotoNames_(geminiText_(json));
}

/** Tolerant reader for Gemini's answer: plain JSON, JSON inside code fences, or a bare array. */
function parsePhotoNames_(text) {
  var s = String(text || '');
  var data = null;
  var tries = [s];
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b > a) tries.push(s.slice(a, b + 1));
  a = s.indexOf('['); b = s.lastIndexOf(']');
  if (a !== -1 && b > a) tries.push(s.slice(a, b + 1));
  for (var i = 0; i < tries.length && data === null; i++) {
    try { data = JSON.parse(tries[i]); } catch (_) {}
  }
  var list = data && (Array.isArray(data) ? data : data.names);
  if (!Array.isArray(list)) return [];
  var out = [];
  list.slice(0, 200).forEach(function(item) {
    var name = typeof item === 'string' ? item : (item && item.name);
    name = String(name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2) return;
    var mark = String((item && item.mark) || 'none').toLowerCase();
    if (mark !== 'present' && mark !== 'absent') mark = 'none';
    out.push({ name: name, mark: mark });
  });
  return out;
}

/**
 * Groq Whisper with every Groq key in turn (GROQ_API_KEY, then GROQ_API_KEYS).
 * Over its limit (429) or bad key (401, 403): the next key at once.
 * Service down (5xx) or a bad request: stop, since every key would get the same answer
 * (the caller then tries Gemini). Throws one readable error that never contains a key.
 */
function transcribeVoiceWithGroq_(keys, audioBlob, promptHint) {
  if (!keys || !keys.length) throw new Error('No Groq key set (GROQ_API_KEY / GROQ_API_KEYS).');
  var url = 'https://api.groq.com/openai/v1/audio/transcriptions';
  var payload = {
    file: audioBlob,
    model: 'whisper-large-v3-turbo',
    language: 'en',
    response_format: 'json'
  };
  if (promptHint) payload.prompt = promptHint;

  var code = 0, text = '';
  for (var i = 0; i < keys.length; i++) {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      headers: { 'Authorization': 'Bearer ' + keys[i] },
      payload: payload,
      muteHttpExceptions: true
    });
    code = res.getResponseCode();
    text = res.getContentText();
    if (code < 400) return String(JSON.parse(text).text || '').trim();
    Logger.log('Groq key #' + (i + 1) + ' error (' + code + '): ' + apiErrorDetail_(text));
    if (!(code === 429 || code === 401 || code === 403)) break; // service down or bad request: another key will not help
  }
  throw new Error('Groq failed (HTTP ' + code + ', ' + keys.length + ' key' + (keys.length === 1 ? '' : 's') +
    ' tried): ' + apiErrorDetail_(text));
}

/** Short, safe reason from an API error body (no keys are ever in these bodies). */
function apiErrorDetail_(body) {
  var msg = '';
  try {
    var j = JSON.parse(body);
    msg = (j.error && (j.error.message || j.error)) || j.message || '';
  } catch (e) {
    msg = body;
  }
  msg = String(msg || 'no details').replace(/\s+/g, ' ').trim();
  return msg.length > 160 ? msg.slice(0, 160) + '…' : msg;
}

function transcribeVoiceWithGemini_(cfg, audioB64, mimeType, customVocab) {
  var json = geminiInteract_(cfg, {
    model: 'gemini-transcribe-1',
    input: [{ type: 'audio', mime_type: mimeType, data: audioB64 }],
    generation_config: {
      transcription_config: { mode: 'smart', custom_vocabulary: customVocab }
    }
  });
  return geminiText_(json);
}

/**
 * Gemini keys in order: GEMINI_API_KEY first, then GEMINI_API_KEYS (comma or newline separated).
 * Duplicates are dropped. Keys are never logged or shown.
 */
function geminiKeys_(props) {
  return keyList_(props, 'GEMINI_API_KEY', 'GEMINI_API_KEYS');
}

/** Groq keys in order: GROQ_API_KEY first, then GROQ_API_KEYS. Same rules as Gemini. */
function groqKeys_(props) {
  return keyList_(props, 'GROQ_API_KEY', 'GROQ_API_KEYS');
}

function keyList_(props, single, many) {
  var list = [String(props.getProperty(single) || '')]
    .concat(String(props.getProperty(many) || '').split(/[\s,;]+/));
  var seen = {}, out = [];
  list.forEach(function(k) {
    k = k.trim();
    if (k && !seen[k]) { seen[k] = true; out.push(k); }
  });
  return out;
}

/**
 * POST to the Gemini Interactions API, trying each key in turn.
 * Over its limit (429): retry once, then the next key. Model busy or down (5xx): retry once,
 * then stop, since every key would get the same answer (the photo reader then tries the light model).
 * Bad or blocked key (401, 403, API_KEY_INVALID): next key at once.
 * Throws one readable error (never containing a key) when every key fails.
 */
function geminiInteract_(cfg, payload) {
  var keys = cfg.geminiKeys || [];
  if (!keys.length) throw new Error('No Gemini key set (GEMINI_API_KEYS / GEMINI_API_KEY).');
  var url = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  var body = JSON.stringify(payload);
  var lastCode = 0, lastText = '';
  for (var i = 0; i < keys.length; i++) {
    var request = {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': keys[i], 'Api-Revision': '2026-05-20' },
      payload: body,
      muteHttpExceptions: true
    };
    for (var attempt = 0; attempt < 2; attempt++) {
      var res = UrlFetchApp.fetch(url, request);
      lastCode = res.getResponseCode();
      lastText = res.getContentText();
      if (lastCode < 400) return JSON.parse(lastText);
      Logger.log('Gemini key #' + (i + 1) + ' error (' + lastCode + '): ' + apiErrorDetail_(lastText));
      if (!(lastCode === 429 || lastCode >= 500) || attempt === 1) break;
      Utilities.sleep(2000);
    }
    var keyProblem = lastCode === 401 || lastCode === 403 || /API_KEY_INVALID|API key not valid/i.test(lastText);
    var quota = lastCode === 429;
    // 5xx = the model itself is overloaded or down: every key gets the same answer, so stop here
    // (the photo reader then tries the light model). 429 = this key is over its limit: next key.
    if (!keyProblem && !quota) break;
  }
  throw new Error('Gemini failed (HTTP ' + lastCode + ', ' + keys.length + ' key' + (keys.length === 1 ? '' : 's') +
    ' tried): ' + apiErrorDetail_(lastText));
}

/** Text from an Interactions API response. */
function geminiText_(json) {
  if (json.output_text) return String(json.output_text).trim();
  var chunks = [];
  (json.steps || []).forEach(function(step) {
    if (step.type === 'model_output' && step.content && step.content.length) {
      step.content.forEach(function(part) {
        if (part.type === 'text' && part.text) chunks.push(part.text);
      });
    }
  });
  return chunks.join(' ').trim();
}

function parseSpokenNames_(transcript, roster) {
  var cleaned = String(transcript || '')
    .replace(/\b(present|attendance|mark|add|please|next|student|students|sir|madam)\b/gi, ' ')
    .replace(/\band\b/gi, ',')
    .replace(/\s+/g, ' ')
    .trim();

  var split = cleaned
    .split(/[\r\n,;.|]+/)
    .map(function(s) { return s.replace(/^\s*[-*•\d.)]+\s*/, '').trim(); })
    .filter(function(s) { return s.length >= 2; });

  if (split.length === 1 && split[0].split(' ').length > 4 && roster && roster.length > 0) {
    var hay = ' ' + normalizeText_(split[0]) + ' ';
    var found = [];
    roster
      .slice()
      .sort(function(a, b) { return (b.isYes ? 1 : 0) - (a.isYes ? 1 : 0); })
      .forEach(function(s) {
        var norm = normalizeText_(s.name);
        if (norm && hay.indexOf(' ' + norm + ' ') !== -1) {
          found.push(s.name);
        }
      });
    if (found.length >= 2) return found;
  }

  return split;
}

// ---------------------------------------------------------------------------
// Today's running list (stored in Script Properties, one key per chat per day)
// ---------------------------------------------------------------------------

function todayKey_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

function stateKey_(chatId) {
  return 'DAY_' + stateOwner_(chatId) + '_' + todayKey_();
}

function newState_() {
  return {
    day: todayKey_(),
    ver: 1,
    msgCount: 0,
    waiting: [],       // [{ row, name, avail, input, msg }]
    excluded: {},      // row -> true when unticked in the preview
    notes: [],         // ambiguous / unmatched lines from the latest message
    previewMsgId: null,
    approvedRows: [],  // rows this bot marked P today (never auto-marked A)
    absentDraft: null, // { ver, rows: [{row, name}] }
    finishVer: null,
    finished: false
  };
}

function loadState_(chatId) {
  var raw = PropertiesService.getScriptProperties().getProperty(stateKey_(chatId));
  if (!raw) return newState_();
  try {
    return JSON.parse(raw);
  } catch (err) {
    return newState_();
  }
}

function saveState_(chatId, state) {
  PropertiesService.getScriptProperties().setProperty(stateKey_(chatId), JSON.stringify(state));
}

function cleanupOldStates_(chatId) {
  var props = PropertiesService.getScriptProperties();
  var keep = stateKey_(chatId);
  props.getKeys().forEach(function(k) {
    if ((k.indexOf('DAY_') === 0 && k !== keep && k.indexOf('DAY_' + stateOwner_(chatId) + '_') === 0) ||
        k.indexOf('PENDING_DRAFT_') === 0) {
      props.deleteProperty(k);
    }
  });
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    throw new Error('The bot is busy with another update. Please try again in a few seconds.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Adding names → preview with ticks
// ---------------------------------------------------------------------------

function addNamesAndPreview_(cfg, chatId, inputNames, heardTranscript, engineLabel, extraNotes) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }

  var match = matchNames_(inputNames, info.roster);
  var oldMsgId = null, oldChat = chatId;
  var state = withLock_(function() {
    cleanupOldStates_(chatId);
    var st = loadState_(chatId);
    st.msgCount++;
    var inWaiting = {};
    st.waiting.forEach(function(w) { inWaiting[w.row] = true; });

    var lines = [];
    match.matched.forEach(function(m) {
      var s = m.student;
      var label = escapeHtml_(m.input) + ' → <b>' + escapeHtml_(s.name) + '</b> (' + escapeHtml_(s.availLabel) + ')';
      if (s.currentVal === 'P') {
        lines.push('• ' + label + ' — already Present');
      } else if (inWaiting[s.row]) {
        delete st.excluded[s.row];
        lines.push('• ' + label + ' — already in list');
      } else {
        st.waiting.push({ row: s.row, name: s.name, avail: s.availLabel, input: m.input, msg: st.msgCount });
        inWaiting[s.row] = true;
        lines.push('• ' + label + ' — <b>added</b>' + (s.currentVal === 'A' ? ' (now A → will become P)' : ''));
      }
    });

    var notes = [];
    if (heardTranscript) {
      notes.push('Heard' + (engineLabel ? ' (' + escapeHtml_(engineLabel) + ')' : '') + ': <i>' +
        escapeHtml_(heardTranscript.length > 260 ? heardTranscript.slice(0, 260) + '...' : heardTranscript) + '</i>');
    }
    if (lines.length) notes.push('<b>This message (#' + st.msgCount + '):</b>\n' + lines.join('\n'));
    if (extraNotes && extraNotes.length) notes = notes.concat(extraNotes);
    if (match.lost.length) {
      notes.push('<b>Not found in ' + escapeHtml_(cfg.center) + ' (nobody close):</b>\n' + match.lost.join('\n'));
    }
    // Unclear names wait as tap-to-choose buttons until picked, dropped or cleared
    st.choices = st.choices || [];
    st.nextChoiceId = st.nextChoiceId || 1;
    match.choices.forEach(function(c) {
      var dup = st.choices.some(function(o) { return normalizeText_(o.input) === normalizeText_(c.input); });
      if (dup) return;
      c.id = st.nextChoiceId++;
      c.msg = st.msgCount;
      st.choices.push(c);
    });
    st.notes = notes;
    st.counts = countMarks_(info.roster);
    st.dateLabel = info.dateLabel;
    st.colLetter = colToLetter_(info.colIndex);
    st.absentDraft = null;
    st.finishVer = null;
    st.ver++;
    oldMsgId = st.previewMsgId;
    oldChat = st.previewChat || chatId;
    st.previewMsgId = null;
    saveState_(chatId, st);
    return st;
  });

  if (oldMsgId) {
    editMessageText_(cfg.token, oldChat, oldMsgId, '⤵️ This list was updated — use the newest message below.');
  }
  sendPreview_(cfg, chatId, state);
}

function sendPreview_(cfg, chatId, state) {
  var view = renderPreview_(state);
  var resp = sendTelegramMessage_(cfg.token, chatId, view.text, view.keyboard);
  var msgId = null;
  try {
    var parsed = JSON.parse(resp);
    if (parsed && parsed.ok && parsed.result) msgId = parsed.result.message_id;
  } catch (_) {}
  if (msgId) {
    withLock_(function() {
      var st = loadState_(chatId);
      if (st.ver === state.ver) {
        st.previewMsgId = msgId;
        st.previewChat = String(chatId);
        saveState_(chatId, st);
      }
    });
  }
}

function renderPreview_(state) {
  var selected = state.waiting.filter(function(w) { return !state.excluded[w.row]; });
  var text = '<b>Today\'s list — ' + escapeHtml_(state.dateLabel || '') +
    (state.colLetter ? ' (Col ' + state.colLetter + ')' : '') + '</b>\n';
  if (state.counts) {
    text += 'Sheet now: ' + state.counts.p + ' P | ' + state.counts.a + ' A | ' + state.counts.blank + ' blank\n';
  }
  text += '\n';
  if (state.notes && state.notes.length) text += state.notes.join('\n\n') + '\n\n';

  // Tap-to-choose: one button per possible student + None, for each unclear name
  var rows = [];
  var choices = (state.choices || []).slice(0, MAX_CHOICES_SHOWN);
  if (choices.length) {
    text += '<b>Please choose — tap the right student:</b>\n';
    choices.forEach(function(c, i) {
      var n = i + 1;
      text += n + ') <i>' + escapeHtml_(c.input) + '</i> — ' +
        (c.kind === 'unmatched' ? 'not sure, closest students:' : 'could be:') + '\n';
      var row = [];
      c.options.forEach(function(o) {
        row.push({ text: n + ') ' + shortName_(o.name) + ' (' + o.avail + ')', callback_data: 'pk:' + state.ver + ':' + c.id + ':' + o.row });
        if (row.length === 2) { rows.push(row); row = []; }
      });
      row.push({ text: '❌ ' + n + ') None', callback_data: 'pk:' + state.ver + ':' + c.id + ':0' });
      rows.push(row);
    });
    if (state.choices.length > choices.length) {
      text += '(+' + (state.choices.length - choices.length) + ' more after these)\n';
    }
    text += '\n';
  }

  if (state.waiting.length === 0) {
    if (!choices.length) {
      text += '<b>Waiting list is empty.</b> Nothing to approve.';
      return { text: truncateForTelegram_(text), keyboard: null };
    }
    text += 'Nobody is waiting for approval yet.';
    rows.push([{ text: '🗑 Clear list', callback_data: 'cl:' + state.ver }]);
    return { text: truncateForTelegram_(text), keyboard: { inline_keyboard: rows } };
  }

  text += '<b>Waiting for your approval (' + selected.length + ' of ' + state.waiting.length + ' ticked):</b>\n';
  state.waiting.forEach(function(w) {
    text += (state.excluded[w.row] ? '⬜ ' : '✅ ') + escapeHtml_(w.name) + ' (' + escapeHtml_(w.avail) + ')' +
      ' — msg #' + w.msg + '\n';
  });
  text += '\nNames from ALL your messages are included. Tap a name to untick it. ' +
    'Approve writes only <b>P</b> — nobody is marked absent here.';

  if (state.waiting.length <= MAX_TOGGLE_BUTTONS) {
    var row = [];
    state.waiting.forEach(function(w) {
      row.push({
        text: (state.excluded[w.row] ? '⬜ ' : '✅ ') + shortName_(w.name),
        callback_data: 't:' + state.ver + ':' + w.row
      });
      if (row.length === 2) { rows.push(row); row = []; }
    });
    if (row.length) rows.push(row);
  } else {
    text += '\n(Too many names for tick buttons — send <code>remove: name</code> to drop one.)';
  }
  rows.push([
    { text: '✅ Mark ' + selected.length + ' Present', callback_data: 'ap:' + state.ver },
    { text: '🗑 Clear list', callback_data: 'cl:' + state.ver }
  ]);
  return { text: truncateForTelegram_(text), keyboard: { inline_keyboard: rows } };
}

function resendWaitingList_(cfg, chatId) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var oldMsgId = null, oldChat = chatId;
  var state = withLock_(function() {
    var st = loadState_(chatId);
    st.notes = [];
    st.counts = countMarks_(info.roster);
    st.dateLabel = info.dateLabel;
    st.colLetter = colToLetter_(info.colIndex);
    st.ver++;
    oldMsgId = st.previewMsgId;
    oldChat = st.previewChat || chatId;
    st.previewMsgId = null;
    saveState_(chatId, st);
    return st;
  });
  if (oldMsgId) {
    editMessageText_(cfg.token, oldChat, oldMsgId, '⤵️ This list was updated — use the newest message below.');
  }
  sendPreview_(cfg, chatId, state);
}

function removeFromWaiting_(cfg, chatId, names) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var removed = [];
  var oldMsgId = null, oldChat = chatId;
  var state = withLock_(function() {
    var st = loadState_(chatId);
    var waitingRoster = st.waiting.map(function(w) {
      return { row: w.row, name: w.name, isYes: w.avail === 'Yes', availLabel: w.avail };
    });
    var match = matchNames_(names, waitingRoster);
    var drop = {};
    match.matched.forEach(function(m) { drop[m.student.row] = true; removed.push(m.student.name); });
    st.waiting = st.waiting.filter(function(w) { return !drop[w.row]; });
    Object.keys(drop).forEach(function(r) { delete st.excluded[r]; });
    var notes = [];
    notes.push(removed.length
      ? '<b>Removed from the waiting list:</b> ' + removed.map(escapeHtml_).join(', ')
      : 'None of those names are in the waiting list.');
    if (match.ambiguous.length || match.unmatched.length) {
      notes.push('Not removed: ' + match.ambiguous.concat(match.unmatched).join(' '));
    }
    st.notes = notes;
    st.counts = countMarks_(info.roster);
    st.dateLabel = info.dateLabel;
    st.colLetter = colToLetter_(info.colIndex);
    st.ver++;
    oldMsgId = st.previewMsgId;
    oldChat = st.previewChat || chatId;
    st.previewMsgId = null;
    saveState_(chatId, st);
    return st;
  });
  if (oldMsgId) {
    editMessageText_(cfg.token, oldChat, oldMsgId, '⤵️ This list was updated — use the newest message below.');
  }
  sendPreview_(cfg, chatId, state);
}

// ---------------------------------------------------------------------------
// Test Scheduling: who uploads to V-Tools (buttons in the Google Authentication topic)
// Sets 'Automation Control'!B3 of the test planner; the cloud, Antigravity and Claude read that cell.
// ---------------------------------------------------------------------------

var PLANNER_SPREADSHEET_ID = '1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94';
var CONTROL_SHEET = 'Automation Control';
var CONTROL_CELL = 'B3';
var UPLOADERS = [ // value must match the dropdown in the sheet exactly
  { code: 'ag', value: 'Antigravity', label: 'Antigravity' },
  { code: 'cd', value: 'Claude desktop', label: 'Claude desktop' },
  { code: 'bo', value: 'Antigravity, then Claude backup', label: 'Both (Claude as backup)' },
  { code: 'co', value: 'Cloud only (no upload)', label: 'Cloud only (no upload)' }
];

/** True only for the owner, in the group's authentication topic or in the private chat. */
function isAuthPlace_(cfg, chat, threadId, fromId) {
  if (!cfg.allowedChatId || String(fromId || '') !== cfg.allowedChatId) return false;
  if (chat && chat.type === 'private') return true;
  var authTopicId = (PropertiesService.getScriptProperties().getProperty('AUTH_TOPIC_ID') || '6').trim();
  return !!cfg.groupChatId && String(chat && chat.id) === cfg.groupChatId && String(threadId || '') === authTopicId;
}

function controlCell_() {
  var sheet = SpreadsheetApp.openById(PLANNER_SPREADSHEET_ID).getSheetByName(CONTROL_SHEET);
  if (!sheet) throw new Error('The "' + CONTROL_SHEET + '" tab is missing in the test planner.');
  return sheet.getRange(CONTROL_CELL);
}

/** Two rows of two buttons; the current choice gets a tick. */
function uploaderRows_(current) {
  var buttons = UPLOADERS.map(function(u) {
    return { text: (u.value === current ? '✅ ' : '') + u.label, callback_data: 'up:' + u.code };
  });
  return [buttons.slice(0, 2), buttons.slice(2, 4)];
}

/** /uploader — shows the choice buttons at any time (no sign-in message needed). */
function sendUploaderMenu_(cfg, chatId, threadId) {
  var current = String(controlCell_().getValue() || '').trim();
  var payload = {
    chat_id: chatId,
    text: '🎛 <b>Who uploads the tests to V-Tools?</b>\nNow: <b>' + escapeHtml_(current || 'not chosen') + '</b>\nTap to change. The cloud always prepares the sheet.',
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: uploaderRows_(current) }
  };
  if (threadId) payload.message_thread_id = Number(threadId);
  tgApi_(cfg.token, 'sendMessage', payload);
}

/** EDITOR TOOL: posts the choice buttons in the authentication topic (same as typing /uploader there). */
function showUploaderMenu() {
  var cfg = getConfig_();
  var topic = (PropertiesService.getScriptProperties().getProperty('AUTH_TOPIC_ID') || '6').trim();
  if (cfg.groupChatId) sendUploaderMenu_(cfg, cfg.groupChatId, topic);
  else sendUploaderMenu_(cfg, cfg.allowedChatId, null);
}

function handleUploaderChoice_(cfg, cb, code) {
  if (!isAuthPlace_(cfg, cb.message.chat, cb.message.message_thread_id, cb.from && cb.from.id)) {
    answerCallback_(cfg.token, cb.id, 'Not authorized.');
    return;
  }
  var choice = UPLOADERS.filter(function(u) { return u.code === code; })[0];
  if (!choice) {
    answerCallback_(cfg.token, cb.id, 'Unknown choice. Nothing changed.');
    return;
  }
  var saved = '';
  try {
    var cell = controlCell_();
    cell.setValue(choice.value);
    SpreadsheetApp.flush();
    saved = String(cell.getValue() || '').trim();
  } catch (err) {
    Logger.log('uploader choice error: ' + err);
  }
  if (saved !== choice.value) {
    answerCallback_(cfg.token, cb.id, 'Could not save. Change it in the Automation Control tab of the test planner.');
    return;
  }
  answerCallback_(cfg.token, cb.id, choice.code === 'co' ? 'Saved: nobody uploads. The cloud still prepares the sheet.' : 'Saved: ' + choice.value);
  // Move the tick; keep the other buttons of the message (Open V-Tools, Done)
  var others = ((cb.message.reply_markup && cb.message.reply_markup.inline_keyboard) || []).filter(function(row) {
    return !row.some(function(b) { return String(b.callback_data || '').indexOf('up:') === 0; });
  });
  tgApi_(cfg.token, 'editMessageReplyMarkup', {
    chat_id: String(cb.message.chat.id),
    message_id: cb.message.message_id,
    reply_markup: { inline_keyboard: others.concat(uploaderRows_(choice.value)) }
  });
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

function handleCallback_(cfg, cb) {
  var chatId = String(cb.message.chat.id);
  var messageId = cb.message.message_id;
  var data = String(cb.data || '');

  // Handle "Done" button from the Google Authentication topic (Adilabad Test Scheduling)
  if (data === 'auth_done') {
    var fromId = String((cb.from && cb.from.id) || '');
    var threadId = String((cb.message && cb.message.message_thread_id) || '');
    var authTopicId = (PropertiesService.getScriptProperties().getProperty('AUTH_TOPIC_ID') || '6').trim();
    var isOwner = !!cfg.allowedChatId && fromId === cfg.allowedChatId;
    var inAuthChat = (cfg.groupChatId && chatId === cfg.groupChatId && threadId === authTopicId) ||
                     (cb.message.chat && cb.message.chat.type === 'private');
    if (!isOwner || !inAuthChat) {
      answerCallback_(cfg.token, cb.id, 'Not authorized.');
      return;
    }
    PropertiesService.getScriptProperties().setProperty('AUTH_DONE_AT', String(Date.now()));
    answerCallback_(cfg.token, cb.id, 'Done received! Checking Vedantu sign-in now...');
    var ackPayload = {
      chat_id: chatId,
      text: '\u2705 <b>Done received</b> — checking V-Tools sign-in now...',
      parse_mode: 'HTML'
    };
    if (threadId) ackPayload.message_thread_id = Number(threadId);
    try { tgApi_(cfg.token, 'sendMessage', ackPayload); } catch (_) {}
    return;
  }

  // Who uploads the tests (Adilabad Test Scheduling)
  if (data.indexOf('up:') === 0) {
    handleUploaderChoice_(cfg, cb, data.slice(3));
    return;
  }

  var source = updateSource_(cfg, cb.message.chat, cb.message.message_thread_id, cb.from && cb.from.id);
  if (source !== 'private' && source !== 'topic') {
    answerCallback_(cfg.token, cb.id, 'Not authorized.');
    return;
  }

  var parts = data.split(':');
  var action = parts[0];
  var ver = Number(parts[1] || 0);
  var arg = parts[2];

  // Buttons from the old (pre-running-list) bot version
  if (action === 'approve' || action === 'cancel') {
    answerCallback_(cfg.token, cb.id, 'Old preview — send the names again.');
    editMessageText_(cfg.token, chatId, messageId, 'This preview is from an older bot version. No changes were made. Send the names again.');
    return;
  }

  if (action === 'fi') {
    answerCallback_(cfg.token, cb.id, 'Checking who has no mark...');
    startFinish_(cfg, chatId);
    return;
  }

  var state = loadState_(chatId);
  if (state.ver !== ver) {
    answerCallback_(cfg.token, cb.id, 'This message is outdated — use the newest one.');
    return;
  }

  if (action === 't') {
    var toggled = withLock_(function() {
      var st = loadState_(chatId);
      if (st.ver !== ver) return null;
      var row = Number(arg);
      if (st.excluded[row]) delete st.excluded[row];
      else st.excluded[row] = true;
      st.ver++;
      saveState_(chatId, st);
      return st;
    });
    if (!toggled) {
      answerCallback_(cfg.token, cb.id, 'This message is outdated — use the newest one.');
      return;
    }
    answerCallback_(cfg.token, cb.id, '');
    var view = renderPreview_(toggled);
    editMessageText_(cfg.token, chatId, messageId, view.text, view.keyboard);
    return;
  }

  if (action === 'pk') {
    pickChoice_(cfg, cb, chatId, messageId, ver, Number(arg), Number(parts[3] || 0));
    return;
  }

  if (action === 'cl') {
    withLock_(function() {
      var st = loadState_(chatId);
      st.waiting = [];
      st.choices = [];
      st.excluded = {};
      st.notes = [];
      st.previewMsgId = null;
      st.ver++;
      saveState_(chatId, st);
    });
    answerCallback_(cfg.token, cb.id, 'Cleared — no changes made.');
    editMessageText_(cfg.token, chatId, messageId, 'Waiting list cleared. Nothing was written to the sheet.');
    return;
  }

  if (action === 'ap') {
    answerCallback_(cfg.token, cb.id, 'Updating sheet...');
    approveWaiting_(cfg, chatId, messageId, ver);
    return;
  }

  if (action === 'fy') {
    answerCallback_(cfg.token, cb.id, 'Marking absent...');
    applyFinish_(cfg, chatId, messageId, ver);
    return;
  }

  if (action === 'ay') {
    answerCallback_(cfg.token, cb.id, 'Changing to absent...');
    applyAbsentCorrection_(cfg, chatId, messageId, ver);
    return;
  }

  if (action === 'fn' || action === 'an') {
    withLock_(function() {
      var st = loadState_(chatId);
      st.finishVer = null;
      st.absentDraft = null;
      st.ver++;
      saveState_(chatId, st);
    });
    answerCallback_(cfg.token, cb.id, 'OK — nothing changed.');
    editMessageText_(cfg.token, chatId, messageId, 'Cancelled. No changes were made to the sheet.');
    return;
  }

  answerCallback_(cfg.token, cb.id, 'Unknown button.');
}

/**
 * A tap on a tap-to-choose button: row > 0 adds that student to the waiting list
 * (never writes the sheet), row 0 ("None") drops the unclear name.
 */
function pickChoice_(cfg, cb, chatId, messageId, ver, choiceId, row) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    answerCallback_(cfg.token, cb.id, 'Could not read the sheet.');
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var byRow = {};
  info.roster.forEach(function(s) { byRow[s.row] = s; });

  var out = withLock_(function() {
    var st = loadState_(chatId);
    if (st.ver !== ver) return { outdated: true };
    var idx = -1;
    (st.choices || []).forEach(function(c, i) { if (c.id === choiceId) idx = i; });
    if (idx === -1) return { outdated: true };
    var choice = st.choices[idx];
    var answer;
    if (row === 0) {
      answer = 'Dropped "' + choice.input + '"';
      st.notes = ['Dropped <i>' + escapeHtml_(choice.input) + '</i> — nobody added.'];
    } else {
      var ok = choice.options.some(function(o) { return o.row === row; });
      var s = byRow[row];
      if (!ok || !s) return { outdated: true };
      var label = escapeHtml_(choice.input) + ' → <b>' + escapeHtml_(s.name) + '</b> (' + escapeHtml_(s.availLabel) + ')';
      var inWaiting = st.waiting.some(function(w) { return w.row === row; });
      if (s.currentVal === 'P') {
        answer = s.name + ' is already Present';
        st.notes = ['• ' + label + ' — already Present, nothing to add.'];
      } else if (inWaiting) {
        delete st.excluded[row];
        answer = s.name + ' is already in the list';
        st.notes = ['• ' + label + ' — already in list'];
      } else {
        st.waiting.push({ row: s.row, name: s.name, avail: s.availLabel, input: choice.input, msg: choice.msg || st.msgCount });
        answer = 'Added ' + s.name;
        st.notes = ['• ' + label + ' — <b>added</b>' + (s.currentVal === 'A' ? ' (now A → will become P)' : '')];
      }
    }
    st.choices.splice(idx, 1);
    st.counts = countMarks_(info.roster);
    st.ver++;
    saveState_(chatId, st);
    return { state: st, answer: answer };
  });

  if (out.outdated) {
    answerCallback_(cfg.token, cb.id, 'This message is outdated — use the newest one.');
    return;
  }
  answerCallback_(cfg.token, cb.id, out.answer);
  var view = renderPreview_(out.state);
  editMessageText_(cfg.token, chatId, messageId, view.text, view.keyboard);
}

function approveWaiting_(cfg, chatId, messageId, ver) {
  var result = withLock_(function() {
    var st = loadState_(chatId);
    if (st.ver !== ver) return { outdated: true };
    var selected = st.waiting.filter(function(w) { return !st.excluded[w.row]; });
    var dropped = st.waiting.filter(function(w) { return st.excluded[w.row]; });
    if (selected.length === 0) return { empty: true };

    var targetRows = {};
    selected.forEach(function(w) { targetRows[w.row] = true; });
    // Write P only — never A — and only where the cell is not already P
    var write = writeMarks_(cfg, function(student) {
      return (targetRows[student.row] && student.currentVal !== 'P') ? 'P' : null;
    });
    if (write.error) return { error: write.error };

    var approved = {};
    (st.approvedRows || []).forEach(function(r) { approved[r] = true; });
    selected.forEach(function(w) { approved[w.row] = true; });
    st.approvedRows = Object.keys(approved).map(Number);
    st.waiting = [];
    st.excluded = {};
    st.notes = [];
    st.previewMsgId = null;
    st.ver++;
    saveState_(chatId, st);
    return { write: write, selected: selected, dropped: dropped, ver: st.ver, choicesLeft: (st.choices || []).length };
  });

  if (result.outdated) {
    sendTelegramMessage_(cfg.token, chatId, 'That list is outdated — use the newest message.');
    return;
  }
  if (result.empty) {
    sendTelegramMessage_(cfg.token, chatId, 'No names are ticked, so nothing was written.');
    return;
  }
  if (result.error) {
    sendTelegramMessage_(cfg.token, chatId, escapeHtml_(result.error));
    return;
  }

  var w = result.write;
  var msg = '<b>Updated ' + escapeHtml_(w.dateLabel) + ' (Col ' + colToLetter_(w.colIndex) + ')</b>\n' +
    '• Marked P now: <b>' + w.changed + '</b>' +
    (result.selected.length - w.changed > 0 ? ' (' + (result.selected.length - w.changed) + ' were already P)' : '') + '\n' +
    (result.dropped.length ? '• Unticked, not marked: ' + result.dropped.map(function(d) { return escapeHtml_(d.name); }).join(', ') + '\n' : '') +
    '• Totals for ' + escapeHtml_(cfg.center) + ': <b>' + w.totals.p + ' P</b> | <b>' + w.totals.a + ' A</b> | ' + w.totals.blank + ' blank\n\n' +
    'Nobody was marked absent. More names? Just send them.\n' +
    'When everyone present is in, tap <b>Finish day</b>.';
  var keyboard = { inline_keyboard: [[{ text: '🏁 Finish day — mark remaining absent', callback_data: 'fi:' + result.ver }]] };
  editMessageText_(cfg.token, chatId, messageId, msg, keyboard);
  if (result.choicesLeft) resendWaitingList_(cfg, chatId); // unclear names still to choose
}

// ---------------------------------------------------------------------------
// Finish day: the ONLY place remaining students get "A"
// ---------------------------------------------------------------------------

function startFinish_(cfg, chatId) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var out = withLock_(function() {
    var st = loadState_(chatId);
    if (st.waiting.length > 0) return { waiting: st.waiting.length };
    if (st.choices && st.choices.length) return { choosing: st.choices.length };
    var approved = {};
    (st.approvedRows || []).forEach(function(r) { approved[r] = true; });
    var blanks = info.roster.filter(function(s) { return s.currentVal === '' && !approved[s.row]; });
    if (blanks.length === 0) return { none: true };
    st.ver++;
    st.finishVer = st.ver;
    st.absentDraft = null;
    saveState_(chatId, st);
    return { blanks: blanks, ver: st.ver };
  });

  if (out.waiting) {
    sendTelegramMessage_(cfg.token, chatId,
      'You still have <b>' + out.waiting + '</b> name(s) waiting for approval. ' +
      'Approve or clear them first (/list shows them), then finish.');
    return;
  }
  if (out.choosing) {
    sendTelegramMessage_(cfg.token, chatId,
      '<b>' + out.choosing + '</b> unclear name(s) still need you to choose the student. ' +
      'Tap the right student or None first (/list shows them), then finish.');
    return;
  }
  if (out.none) {
    sendTelegramMessage_(cfg.token, chatId, 'Nothing to mark — every ' + escapeHtml_(cfg.center) + ' student already has P or A today.');
    return;
  }

  var counts = countMarks_(info.roster);
  var yesBlank = out.blanks.filter(function(s) { return s.isYes; });
  var msg = '<b>Finish ' + escapeHtml_(info.dateLabel) + '?</b>\n' +
    'Will mark <b>A</b> for <b>' + out.blanks.length + '</b> students who have no mark yet.\n' +
    'Already P: ' + counts.p + ' (unchanged) | Already A: ' + counts.a + '\n';
  if (yesBlank.length) {
    msg += '\n<b>Expected students (Col F = Yes) who will become A (' + yesBlank.length + '):</b>\n' +
      yesBlank.map(function(s) { return '• ' + escapeHtml_(s.name); }).join('\n') + '\n';
  }
  msg += '\nIf any of them were present, tap <b>Not yet</b> and send their names first.';
  var keyboard = { inline_keyboard: [[
    { text: '✅ Yes, mark ' + out.blanks.length + ' Absent', callback_data: 'fy:' + out.ver },
    { text: 'Not yet', callback_data: 'fn:' + out.ver }
  ]] };
  sendTelegramMessage_(cfg.token, chatId, truncateForTelegram_(msg), keyboard);
}

function applyFinish_(cfg, chatId, messageId, ver) {
  var result = withLock_(function() {
    var st = loadState_(chatId);
    if (st.ver !== ver || st.finishVer !== ver) return { outdated: true };
    if (st.waiting.length > 0) return { waiting: true };
    var approved = {};
    (st.approvedRows || []).forEach(function(r) { approved[r] = true; });
    // Only blank cells become A — never overwrite P (or anything else)
    var write = writeMarks_(cfg, function(student) {
      return (student.currentVal === '' && !approved[student.row]) ? 'A' : null;
    });
    if (write.error) return { error: write.error };
    st.finished = true;
    st.finishVer = null;
    st.ver++;
    saveState_(chatId, st);
    return { write: write };
  });

  if (result.outdated) {
    sendTelegramMessage_(cfg.token, chatId, 'That Finish message is outdated — send /finish again.');
    return;
  }
  if (result.waiting) {
    sendTelegramMessage_(cfg.token, chatId, 'New names are waiting for approval. Approve or clear them, then /finish again.');
    return;
  }
  if (result.error) {
    sendTelegramMessage_(cfg.token, chatId, escapeHtml_(result.error));
    return;
  }
  var w = result.write;
  editMessageText_(cfg.token, chatId, messageId,
    '<b>Day finished — ' + escapeHtml_(w.dateLabel) + ' (Col ' + colToLetter_(w.colIndex) + ')</b>\n' +
    '• Marked A now: <b>' + w.changed + '</b>\n' +
    '• Totals for ' + escapeHtml_(cfg.center) + ': <b>' + w.totals.p + ' P</b> | <b>' + w.totals.a + ' A</b> | ' + w.totals.blank + ' blank\n\n' +
    'Late arrival? Just send the name — it will change A → P after you approve.');
}

// ---------------------------------------------------------------------------
// "absent: name" — the ONLY way an existing P becomes A
// ---------------------------------------------------------------------------

function startAbsentCorrection_(cfg, chatId, names) {
  if (!names || names.length === 0) {
    sendTelegramMessage_(cfg.token, chatId, 'Send it like: <code>absent: name1, name2</code>');
    return;
  }
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var match = matchNames_(names, info.roster);
  var out = withLock_(function() {
    var st = loadState_(chatId);
    var inWaiting = {};
    st.waiting.forEach(function(w) { inWaiting[w.row] = true; });
    var toA = [];
    var droppedFromList = [];
    var notP = [];
    match.matched.forEach(function(m) {
      var s = m.student;
      if (inWaiting[s.row]) {
        droppedFromList.push(s.name);
        st.waiting = st.waiting.filter(function(w) { return w.row !== s.row; });
        delete st.excluded[s.row];
      }
      if (s.currentVal === 'P' || s.currentVal === '') {
        toA.push({ row: s.row, name: s.name, was: s.currentVal || 'blank' });
      } else {
        notP.push(s.name + ' (already ' + s.currentVal + ')');
      }
    });
    st.ver++;
    st.absentDraft = toA.length ? { ver: st.ver, rows: toA } : null;
    st.finishVer = null;
    if (droppedFromList.length) st.previewMsgId = null;
    saveState_(chatId, st);
    return { toA: toA, dropped: droppedFromList, notP: notP, ver: st.ver };
  });

  var msg = '';
  if (out.dropped.length) {
    msg += '<b>Removed from the waiting list (not written):</b> ' + out.dropped.map(escapeHtml_).join(', ') + '\n\n';
  }
  if (out.notP.length) {
    msg += '<b>Nothing to change:</b> ' + out.notP.map(escapeHtml_).join(', ') + '\n\n';
  }
  if (match.ambiguous.length) msg += '<b>Which one did you mean?</b> Send the full name:\n' + match.ambiguous.join('\n') + '\n\n';
  if (match.unmatched.length) msg += '<b>Not found:</b>\n' + match.unmatched.join('\n') + '\n\n';

  if (!out.toA.length) {
    sendTelegramMessage_(cfg.token, chatId, (msg || 'Nothing to change.').trim());
    return;
  }
  msg += '<b>Mark these Absent (A)?</b>\n' + out.toA.map(function(r) { return '• ' + escapeHtml_(r.name) + ' (now ' + r.was + ')'; }).join('\n');
  var keyboard = { inline_keyboard: [[
    { text: '✅ Yes, change ' + out.toA.length + ' to A', callback_data: 'ay:' + out.ver },
    { text: 'Cancel', callback_data: 'an:' + out.ver }
  ]] };
  sendTelegramMessage_(cfg.token, chatId, truncateForTelegram_(msg), keyboard);
}

function applyAbsentCorrection_(cfg, chatId, messageId, ver) {
  var result = withLock_(function() {
    var st = loadState_(chatId);
    if (st.ver !== ver || !st.absentDraft || st.absentDraft.ver !== ver) return { outdated: true };
    var target = {};
    st.absentDraft.rows.forEach(function(r) { target[r.row] = true; });
    var write = writeMarks_(cfg, function(student) {
      return (target[student.row] && (student.currentVal === 'P' || student.currentVal === '')) ? 'A' : null;
    });
    if (write.error) return { error: write.error };
    st.approvedRows = (st.approvedRows || []).filter(function(r) { return !target[r]; });
    var names = st.absentDraft.rows.map(function(r) { return r.name; });
    st.absentDraft = null;
    st.ver++;
    saveState_(chatId, st);
    return { write: write, names: names };
  });

  if (result.outdated) {
    sendTelegramMessage_(cfg.token, chatId, 'That message is outdated — send the absent request again.');
    return;
  }
  if (result.error) {
    sendTelegramMessage_(cfg.token, chatId, escapeHtml_(result.error));
    return;
  }
  var w = result.write;
  editMessageText_(cfg.token, chatId, messageId,
    '<b>Marked A (' + w.changed + '):</b> ' + result.names.map(escapeHtml_).join(', ') + '\n' +
    'Totals for ' + escapeHtml_(cfg.center) + ': <b>' + w.totals.p + ' P</b> | <b>' + w.totals.a + ' A</b> | ' + w.totals.blank + ' blank');
}

// ---------------------------------------------------------------------------
// Sheet access
// ---------------------------------------------------------------------------

/**
 * Re-reads today's column right now (never trusts an old preview) and writes
 * the value decideFn(student) returns for each Adilabad student, skipping null.
 */
function writeMarks_(cfg, decideFn) {
  var info = loadCenterRoster_(cfg);
  if (info.error) return { error: info.error };
  var sheet = SpreadsheetApp.openById(cfg.spreadsheetId).getSheetByName(cfg.sheetName);

  var updates = [];
  info.roster.forEach(function(student) {
    var val = decideFn(student);
    if (val) updates.push({ row: student.row, val: val });
  });
  writeContiguousSpans_(sheet, info.colIndex, updates);

  var after = loadCenterRoster_(cfg);
  return {
    changed: updates.length,
    colIndex: info.colIndex,
    dateLabel: info.dateLabel,
    totals: countMarks_(after.error ? info.roster : after.roster)
  };
}

function writeContiguousSpans_(sheet, colIndex, updates) {
  if (updates.length === 0) return;
  updates.sort(function(a, b) { return a.row - b.row; });

  var start = updates[0].row;
  var buf = [[updates[0].val]];

  for (var i = 1; i < updates.length; i++) {
    if (updates[i].row === updates[i - 1].row + 1) {
      buf.push([updates[i].val]);
    } else {
      sheet.getRange(start, colIndex, buf.length, 1).setValues(buf);
      start = updates[i].row;
      buf = [[updates[i].val]];
    }
  }
  sheet.getRange(start, colIndex, buf.length, 1).setValues(buf);
}

function countMarks_(roster) {
  var c = { p: 0, a: 0, blank: 0, total: roster.length, yes: 0 };
  roster.forEach(function(r) {
    if (r.isYes) c.yes++;
    if (r.currentVal === 'P') c.p++;
    else if (r.currentVal === 'A') c.a++;
    else c.blank++;
  });
  return c;
}

function sendTodayStatus_(cfg, chatId) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var c = countMarks_(info.roster);
  var st = loadState_(chatId);
  sendTelegramMessage_(
    cfg.token,
    chatId,
    '<b>' + escapeHtml_(cfg.center) + ' — ' + escapeHtml_(info.dateLabel) + ' (Col ' + colToLetter_(info.colIndex) + ')</b>\n' +
    'Total students: ' + c.total + ' (Col F = Yes: ' + c.yes + ')\n' +
    '• Present (P): <b>' + c.p + '</b>\n' +
    '• Absent (A): <b>' + c.a + '</b>\n' +
    '• Blank: <b>' + c.blank + '</b>\n' +
    '• Waiting for your approval: <b>' + st.waiting.length + '</b>' + (st.waiting.length ? ' (/list)' : '') +
    (st.finished ? '\n• Day finished ✅' : '') +
    '\n\n<b>To change one student</b>, send: <code>name absent</code> or <code>name present</code>' +
    (c.blank ? '\n<b>Blanks:</b> tap the button to mark all ' + c.blank + ' Absent (it asks once more).' : ''),
    c.blank && !st.waiting.length
      ? { inline_keyboard: [[{ text: '🏁 Mark ' + c.blank + ' blanks Absent', callback_data: 'fi:0' }]] }
      : undefined
  );
}

function loadCenterRoster_(cfg) {
  var ss = SpreadsheetApp.openById(cfg.spreadsheetId);
  var sheet = ss.getSheetByName(cfg.sheetName);
  if (!sheet) return { error: 'Sheet tab not found: ' + cfg.sheetName };

  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  var today = new Date();
  var targetKey = normalizeDateHeader_(today);
  var dateLabel = Utilities.formatDate(today, TIMEZONE, 'dd-MMM');
  var matches = [];

  for (var c = 0; c < headers.length; c++) {
    if (normalizeDateHeader_(headers[c]) === targetKey) matches.push(c + 1);
  }

  if (matches.length === 0) {
    return { error: 'Could not find today\'s date column (' + dateLabel + ') in row 1 of "' + cfg.sheetName + '".' };
  }
  if (matches.length > 1) {
    return { error: 'Found ' + matches.length + ' columns for ' + dateLabel + ' (' +
      matches.map(colToLetter_).join(', ') + '). Please keep only one, then try again. Nothing was changed.' };
  }
  var colIndex = matches[0];

  var data = sheet.getRange(2, 1, lastRow - 1, Math.max(colIndex, 6)).getValues();
  var centerLower = cfg.center.toLowerCase();
  var roster = [];

  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    if (String(row[1] || '').trim().toLowerCase() !== centerLower) continue;

    var name = String(row[3] || '').trim();
    if (!name) continue;

    var availRaw = String(row[5] || '').trim();
    var isYes = availRaw.toLowerCase().indexOf('yes') === 0;
    roster.push({
      row: i + 2,
      name: name,
      batch: String(row[4] || '').trim(),
      availLabel: isYes ? 'Yes' : (availRaw || 'No'),
      isYes: isYes,
      currentVal: String(row[colIndex - 1] || '').trim().toUpperCase()
    });
  }

  return { colIndex: colIndex, dateLabel: dateLabel, roster: roster };
}

function normalizeDateHeader_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TIMEZONE, 'd-MMM').toLowerCase();
  }
  var s = String(val || '').trim().replace(/^0+/, '');
  return s.toLowerCase();
}

// ---------------------------------------------------------------------------
// Name parsing & fuzzy matching
// ---------------------------------------------------------------------------

function parseNameList_(text) {
  return text
    .split(/[\r\n,;]+/)
    .map(function(line) {
      return line.replace(/^\s*[-*•\d.)]+\s*/, '').trim();
    })
    .filter(function(name) { return name.length >= 2; });
}

/** Returns the names after a command prefix (e.g. "absent:"), or null if the prefix is absent. */
function parseCommandNames_(text, prefixRe) {
  if (!prefixRe.test(text)) return null;
  return parseNameList_(text.replace(prefixRe, ''));
}

function matchNames_(inputNames, roster) {
  var matched = [];
  var ambiguous = [];
  var unmatched = [];
  var choices = []; // [{ input, kind: 'ambiguous'|'unmatched', options: [{row, name, avail}] }]
  var lost = [];    // not found and nobody close enough to offer
  var seen = {};

  inputNames.forEach(function(rawName) {
    var scored = roster.map(function(student) {
      return { student: student, score: matchScore_(rawName, student) };
    }).sort(function(a, b) {
      return b.score - a.score;
    });

    var top = scored[0];
    var option = function(x) { return { row: x.student.row, name: x.student.name, avail: x.student.availLabel }; };
    // Confidence is judged WITHOUT the Column F "Yes" bonus, so a Yes student never
    // silently wins a weak or near-tie match: the owner taps the right one instead.
    var raw = function(x) { return x.score - (x.student.isYes ? 0.12 : 0); };
    var bestRaw = scored.length ? Math.max.apply(null, scored.map(raw)) : 0;

    if (!top || bestRaw < AUTO_MATCH_MIN) {
      unmatched.push('• <i>' + escapeHtml_(rawName) + '</i>');
      // Offer the closest students as buttons instead of "not found"
      var near = scored.filter(function(x) { return x.score >= 0.2; }).slice(0, 3);
      if (near.length) choices.push({ input: rawName, kind: 'unmatched', options: near.map(option) });
      else lost.push('• <i>' + escapeHtml_(rawName) + '</i>');
      return;
    }

    var exact = scored.filter(function(x) { return normalizeText_(x.student.name) === normalizeText_(rawName); });
    var close = exact.length === 1 ? [] : scored.filter(function(x) {
      return raw(x) >= 0.55 && bestRaw - raw(x) < 0.08;
    }).slice(0, 4);

    if (close.length >= 2) {
      ambiguous.push(
        '• <i>' + escapeHtml_(rawName) + '</i> → ' + close.map(function(x) {
          return escapeHtml_(x.student.name) + ' (' + x.student.availLabel + ')';
        }).join(' OR ')
      );
      choices.push({ input: rawName, kind: 'ambiguous', options: close.map(option) });
      return;
    }
    if (exact.length === 1) top = exact[0]; // "Aarav Kumar" never becomes "Aarav Kumar Reddy"

    if (!seen[top.student.row]) {
      seen[top.student.row] = true;
      matched.push({ input: rawName, student: top.student });
    }
  });

  return { matched: matched, ambiguous: ambiguous, unmatched: unmatched, choices: choices, lost: lost };
}

function normalizeText_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchScore_(rawInput, student) {
  var inp = normalizeText_(rawInput);
  var cand = normalizeText_(student.name);
  if (!inp || !cand) return 0;

  var score = 0;
  if (inp === cand) {
    score = 1.0;
  } else {
    var inpTokens = inp.split(' ');
    var candTokens = cand.split(' ');

    var tokenSum = 0;
    inpTokens.forEach(function(it) {
      var best = 0;
      candTokens.forEach(function(ct) {
        if (it === ct) {
          best = 1.0;
        } else if (ct.indexOf(it) === 0 || it.indexOf(ct) === 0) {
          best = Math.max(best, Math.min(it.length, ct.length) / Math.max(it.length, ct.length));
        } else {
          best = Math.max(best, similarity_(it, ct));
        }
      });
      tokenSum += best;
    });

    var tokenAvg = tokenSum / inpTokens.length;
    var wholeSim = similarity_(inp, cand);
    var substrBonus = (cand.indexOf(inp) !== -1) ? 0.1 : 0;

    score = Math.max(tokenAvg * 0.92, wholeSim) + substrBonus;
  }

  // Prioritize Column F = Yes as requested
  if (student.isYes) {
    score += 0.12;
  }

  return score;
}

function similarity_(a, b) {
  var maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1.0;
  return 1.0 - (levenshtein_(a, b) / maxLen);
}

function levenshtein_(a, b) {
  var m = a.length, n = b.length;
  var dp = [];
  for (var i = 0; i <= m; i++) {
    dp[i] = [i];
  }
  for (var j = 0; j <= n; j++) {
    dp[0][j] = j;
  }
  for (var i2 = 1; i2 <= m; i2++) {
    for (var j2 = 1; j2 <= n; j2++) {
      var cost = a[i2 - 1] === b[j2 - 1] ? 0 : 1;
      dp[i2][j2] = Math.min(
        dp[i2 - 1][j2] + 1,
        dp[i2][j2 - 1] + 1,
        dp[i2 - 1][j2 - 1] + cost
      );
    }
  }
  return dp[m][n];
}

// ---------------------------------------------------------------------------
// Small helpers & Telegram API
// ---------------------------------------------------------------------------

function shortName_(name) {
  var s = String(name || '');
  return s.length > 24 ? s.slice(0, 23) + '…' : s;
}

function truncateForTelegram_(msg) {
  if (msg.length <= 3900) return msg;
  return msg.slice(0, 3850) + '\n...\n<i>(Message shortened — counts above are complete.)</i>';
}

function colToLetter_(col) {
  var s = '';
  var n = col;
  while (n > 0) {
    var rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function escapeHtml_(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function tgApi_(token, method, payload) {
  var url = 'https://api.telegram.org/bot' + token + '/' + method;
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code >= 400) {
    Logger.log('Telegram API error (' + method + ' ' + code + '): ' + text);
  }
  return text;
}

function sendTelegramMessage_(token, chatId, htmlText, replyMarkup) {
  var payload = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  if (ROUTE_.groupChatId && ROUTE_.topicId && String(chatId) === ROUTE_.groupChatId) {
    payload.message_thread_id = Number(ROUTE_.topicId); // keep replies inside the attendance topic
  }
  return tgApi_(token, 'sendMessage', payload);
}

/** Editing without replyMarkup also removes the old buttons. */
function editMessageText_(token, chatId, messageId, htmlText, replyMarkup) {
  var payload = {
    chat_id: chatId,
    message_id: messageId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return tgApi_(token, 'editMessageText', payload);
}

function answerCallback_(token, callbackId, text) {
  return tgApi_(token, 'answerCallbackQuery', {
    callback_query_id: callbackId,
    text: text
  });
}

/**
 * Run manually ONCE from Apps Script editor after setting WEB_APP_URL
 * (and optional WEBHOOK_SECRET) in Script Properties.
 */
function setTelegramWebhook() {
  var cfg = getConfig_();
  if (!cfg.token || !cfg.webAppUrl) {
    throw new Error('Set TELEGRAM_BOT_TOKEN and WEB_APP_URL in Script Properties first.');
  }
  var hookUrl = cfg.webAppUrl + (cfg.webhookSecret ? ('?key=' + encodeURIComponent(cfg.webhookSecret)) : '');
  var resp = tgApi_(cfg.token, 'setWebhook', { url: hookUrl });
  Logger.log('setWebhook response: ' + resp);
}

/**
 * EDITOR TOOL: pick "checkApiKeys" in the function list and press Run.
 * Tests every Gemini key (GEMINI_API_KEY, then GEMINI_API_KEYS) and every Groq key (GROQ_API_KEY, then GROQ_API_KEYS), and
 * prints one line per key in the Execution log. Keys are never shown, only their last 4 characters.
 * Changes nothing. Each working Gemini key spends one tiny request.
 * To ADD keys: Project Settings -> Script Properties -> GEMINI_API_KEYS, comma separated.
 */
function checkApiKeys() {
  var props = PropertiesService.getScriptProperties();
  var cfg = getConfig_();
  var lines = [];
  var keys = geminiKeys_(props);
  var main = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  var working = 0;
  if (!keys.length) {
    lines.push('No Gemini key set. Add GEMINI_API_KEY (and more in GEMINI_API_KEYS) in Project Settings -> Script Properties.');
  }
  keys.forEach(function(key, i) {
    var label = 'Gemini key ' + (i + 1) + ' of ' + keys.length + ' (' +
      (key === main ? 'GEMINI_API_KEY' : 'GEMINI_API_KEYS') + ', ends ' + keyHint_(key) + '): ';
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      method: 'get', headers: { 'x-goog-api-key': key }, muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    if (code >= 400) {
      lines.push(label + (code === 429
        ? '⚠️ over its limit right now (HTTP 429). Try again later.'
        : '❌ not valid (HTTP ' + code + '): ' + apiErrorDetail_(res.getContentText()) + '. Check it was copied fully.'));
      return;
    }
    var note = '';
    try {
      var ids = (JSON.parse(res.getContentText()).models || []).map(function(m) { return String(m.name).replace('models/', ''); });
      var photoModel = cfg.imageModel || 'gemini-helium';
      if (ids.length && ids.indexOf(photoModel) === -1) note = ' (note: photo model ' + photoModel + ' is not offered to this key)';
    } catch (e) {}
    try {
      geminiInteract_({ geminiKeys: [key] }, {
        model: 'gemini-3.5-flash-lite', store: false,
        input: [{ type: 'text', text: 'Reply with the word OK.' }]
      });
      working++;
      lines.push(label + '✅ working' + note);
    } catch (err) {
      var m = String(err.message || err);
      var c = (m.match(/HTTP (\d+)/) || [])[1];
      lines.push(label + (c === '429'
        ? '⚠️ valid, but over its limit right now (HTTP 429). The bot moves on to the next key.'
        : '⚠️ valid, but the test request failed: ' + m));
    }
  });
  if (keys.length) lines.push('=> ' + working + ' of ' + keys.length + ' Gemini keys working now.');

  var gKeys = groqKeys_(props);
  var gMain = String(props.getProperty('GROQ_API_KEY') || '').trim();
  var gWorking = 0;
  if (!gKeys.length) {
    lines.push('No Groq key set (GROQ_API_KEY / GROQ_API_KEYS). Voice notes then use Gemini only.');
  }
  gKeys.forEach(function(key, i) {
    var g = UrlFetchApp.fetch('https://api.groq.com/openai/v1/models', {
      method: 'get', headers: { 'Authorization': 'Bearer ' + key }, muteHttpExceptions: true
    });
    var gc = g.getResponseCode();
    if (gc < 400) gWorking++;
    lines.push('Groq key ' + (i + 1) + ' of ' + gKeys.length + ' (' +
      (key === gMain ? 'GROQ_API_KEY' : 'GROQ_API_KEYS') + ', ends ' + keyHint_(key) + '): ' +
      (gc < 400 ? '✅ working'
        : gc === 429 ? '⚠️ over its limit right now (HTTP 429). The bot moves on to the next key.'
        : '❌ not valid (HTTP ' + gc + '): ' + apiErrorDetail_(g.getContentText())));
  });
  if (gKeys.length) lines.push('=> ' + gWorking + ' of ' + gKeys.length + ' Groq keys working now.');
  var text = lines.join('\n');
  Logger.log(text);
  return text;
}

/** Last 4 characters only, so you can tell keys apart without showing them. */
function keyHint_(key) {
  return '…' + String(key).slice(-4);
}

/**
 * Daily counts email at EMAIL_TIME (default 6:30 PM IST) to the Google account
 * that owns this script. Counts only, never names; it never writes to the sheet.
 * Replaces the Claude cloud task that used to send it.
 */
function sendStatusEmail() {
  if (isSundayIst_()) return;
  var cfg = getConfig_();
  var todayLabel = Utilities.formatDate(new Date(), TIMEZONE, 'dd-MMM');
  var sheetUrl = 'https://docs.google.com/spreadsheets/d/' + cfg.spreadsheetId + '/edit?gid=' + SHEET_GID + '#gid=' + SHEET_GID;
  try {
    var info = loadCenterRoster_(cfg);
    var body;
    if (info.error) {
      body = 'The attendance check could not read today\'s counts.\n' + info.error + '\n';
    } else {
      var n = { p: 0, a: 0, blank: 0, yesBlank: 0, other: 0 };
      info.roster.forEach(function(r) {
        if (r.currentVal === 'P') n.p++;
        else if (r.currentVal === 'A') n.a++;
        else if (r.currentVal) n.other++;
        else { n.blank++; if (r.isYes) n.yesBlank++; }
      });
      body = cfg.center + ' study hour attendance, ' + info.dateLabel + ' (column ' + colToLetter_(info.colIndex) + ')\n\n' +
        cfg.center + ' students: ' + info.roster.length + '\n' +
        'Present (P): ' + n.p + '\n' +
        'Absent (A): ' + n.a + '\n' +
        'Other marks: ' + n.other + '\n' +
        'Blank: ' + n.blank + '\n' +
        'Blank with Availability "Yes": ' + n.yesBlank + '\n';
    }
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      cfg.center + ' study hour - ' + todayLabel + ' 6:30 PM check',
      body + '\nSheet: ' + sheetUrl + '\n\nSent by the Adilabad Attendance Bot. The Telegram reminders follow at 6:45 PM and 7:30 PM.');
  } catch (err) {
    sendTelegramMessage_(cfg.token, homeChatId_(cfg),
      '⚠️ The attendance email could not be sent today.\n' + escapeHtml_(String(err && err.message || err)));
  }
}

/**
 * Daily "send today's names" reminder. Scheduled at REMINDER_TIME (default
 * 6:45 PM IST) by installAttendanceSchedule() / planTodayReminders().
 */
function sendDailyReminder() {
  var cfg = getConfig_();
  if (isSundayIst_()) return; // no study hour on Sunday (covers reminders booked before a change)
  if (!cfg.token || !cfg.allowedChatId) {
    throw new Error('Set TELEGRAM_BOT_TOKEN and ALLOWED_CHAT_ID in Script Properties first.');
  }
  var todayLabel = Utilities.formatDate(new Date(), TIMEZONE, 'dd-MMM');
  var sheetUrl = 'https://docs.google.com/spreadsheets/d/' + cfg.spreadsheetId + '/edit?gid=' + SHEET_GID + '#gid=' + SHEET_GID;
  sendTelegramMessage_(
    cfg.token,
    homeChatId_(cfg),
    '<b>Adilabad Study Hour Attendance — ' + todayLabel + '</b>\n\n' +
    'Send today\'s <b>Present</b> student names — text or voice, in as many messages as you like. ' +
    'Each message is added to one list for today.\n' +
    'When everyone present is in, tap <b>Finish day</b> to mark the rest absent.\n\n' +
    '<a href="' + sheetUrl + '">Open Study Hour attendance sheet</a>'
  );
}

/**
 * Daily "Finish day" reminder at FINISH_TIME (default 7:30 PM IST): if today
 * still has unmarked students, sends the counts and a Finish button. It never
 * marks anyone absent by itself.
 */
function sendFinishReminder() {
  var cfg = getConfig_();
  if (isSundayIst_()) return; // no study hour on Sunday (covers reminders booked before a change)
  if (!cfg.token || !cfg.allowedChatId) {
    throw new Error('Set TELEGRAM_BOT_TOKEN and ALLOWED_CHAT_ID in Script Properties first.');
  }
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, homeChatId_(cfg), info.error);
    return;
  }
  var c = countMarks_(info.roster);
  if (c.blank === 0) return;
  var st = loadState_(cfg.allowedChatId);
  sendTelegramMessage_(
    cfg.token,
    homeChatId_(cfg),
    '<b>Attendance not finished — ' + escapeHtml_(info.dateLabel) + '</b>\n' +
    c.p + ' P | ' + c.a + ' A | <b>' + c.blank + ' blank</b>' +
    (st.waiting.length ? '\n' + st.waiting.length + ' name(s) still waiting for approval (/list).' : '') +
    '\n\nSend any missing names first, then tap Finish. Nobody is marked absent until you confirm.',
    { inline_keyboard: [[{ text: '🏁 Finish day — mark remaining absent', callback_data: 'fi:0' }]] }
  );
}

// ---------------------------------------------------------------------------
// Exact-time daily schedule (Apps Script day timers only offer 1-hour windows)
// ---------------------------------------------------------------------------

var SCHEDULED_FUNCTIONS_ = ['sendStatusEmail', 'sendDailyReminder', 'sendFinishReminder'];

/**
 * RUN THIS ONCE from the Apps Script editor (and approve the permission popup).
 * Replaces any old reminder triggers with:
 *   - planTodayReminders every day at 1am–2am IST, which books
 *   - sendStatusEmail at EMAIL_TIME (default 18:30 IST),
 *   - sendDailyReminder at REMINDER_TIME (default 18:45 IST) and
 *   - sendFinishReminder at FINISH_TIME (default 19:30 IST).
 * Change the times with Script Properties EMAIL_TIME / REMINDER_TIME / FINISH_TIME ("HH:mm"),
 * then run this again.
 */
function installAttendanceSchedule() {
  removeTriggersFor_(SCHEDULED_FUNCTIONS_.concat(['planTodayReminders']));
  ScriptApp.newTrigger('planTodayReminders')
    .timeBased()
    .everyDays(1)
    .atHour(1)
    .inTimezone(TIMEZONE)
    .create();
  var booked = planTodayReminders();
  Logger.log('Schedule installed. Booked for today: ' + JSON.stringify(booked));
  return booked;
}

/** Runs daily (~1am IST): books today's one-time triggers at exact times. */
/** Study hour runs Monday to Saturday: no reminders on Sunday (India time). */
function isSundayIst_(d) {
  return Utilities.formatDate(d || new Date(), TIMEZONE, 'u') === '7';
}

function planTodayReminders() {
  var times = getScheduleTimes_();
  removeTriggersFor_(SCHEDULED_FUNCTIONS_);
  if (isSundayIst_()) {
    return { sendStatusEmail: 'skipped (Sunday)', sendDailyReminder: 'skipped (Sunday)', sendFinishReminder: 'skipped (Sunday)' };
  }
  var booked = {};
  [['sendStatusEmail', times.email], ['sendDailyReminder', times.reminder], ['sendFinishReminder', times.finish]].forEach(function(p) {
    var when = istTimeToday_(p[1]);
    if (when.getTime() > new Date().getTime() + 60 * 1000) {
      ScriptApp.newTrigger(p[0]).timeBased().at(when).create();
      booked[p[0]] = Utilities.formatDate(when, TIMEZONE, 'dd-MMM HH:mm');
    } else {
      booked[p[0]] = 'skipped (time already passed today)';
    }
  });
  return booked;
}

function getScheduleTimes_() {
  var props = PropertiesService.getScriptProperties();
  return {
    email: validHhmm_(props.getProperty('EMAIL_TIME')) || DEFAULT_EMAIL_TIME,
    reminder: validHhmm_(props.getProperty('REMINDER_TIME')) || DEFAULT_REMINDER_TIME,
    finish: validHhmm_(props.getProperty('FINISH_TIME')) || DEFAULT_FINISH_TIME
  };
}

function validHhmm_(s) {
  var m = /^\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/.exec(String(s || ''));
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : null;
}

/** "HH:mm" today in India time (IST has no daylight saving, so +05:30 is fixed). */
function istTimeToday_(hhmm) {
  var ymd = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  return new Date(ymd + 'T' + hhmm + ':00+05:30');
}

function removeTriggersFor_(functionNames) {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (functionNames.indexOf(t.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(t);
    }
  });
}
