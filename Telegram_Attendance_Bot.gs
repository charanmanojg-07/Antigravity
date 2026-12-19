/**
 * Adilabad Study Hour Attendance — Telegram Bot (Google Apps Script)
 *
 * ZERO hardcoded secrets! Set these in:
 *   Project Settings -> Script Properties:
 *     TELEGRAM_BOT_TOKEN  (required) Token from @BotFather
 *     ALLOWED_CHAT_ID     (required after /id) Your numeric Telegram chat ID
 *     GEMINI_API_KEY      (optional, for voice notes - primary) Free key from aistudio.google.com
 *     GROQ_API_KEY        (optional, for voice notes - fast fallback) Free key from console.groq.com
 *     WEBHOOK_SECRET      (optional, recommended) Any random text you choose
 *     WEB_APP_URL         (optional, for setTelegramWebhook()) Your /exec URL
 *     SPREADSHEET_ID      (optional) Defaults to Daily Absentee Remarks_APTS Sheet
 *     SHEET_NAME          (optional) Defaults to "Study Hour attendance"
 *     CENTER_FILTER       (optional) Defaults to "Adilabad"
 *
 * SOP Rules Enforced:
 *   1. Strictly filters Center = Adilabad (never touches other centers).
 *   2. Fuzzy-matches typed/voice-dictated student names (typos, missing words).
 *   3. Prioritizes Column F ("Student Availability for Study hour") = "Yes".
 *   4. NEVER edits the sheet until you tap "Approve & Update".
 *   5. If today's column is blank: marks matched = P, remaining Adilabad = A.
 *   6. If today's column already has marks: ONLY flips matched rows to P (never overwrites existing P).
 */

var DEFAULT_SPREADSHEET_ID = '1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU';
var DEFAULT_SHEET_NAME = 'Study Hour attendance';
var DEFAULT_CENTER = 'Adilabad';
var TIMEZONE = 'Asia/Kolkata';

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  return {
    token: (props.getProperty('TELEGRAM_BOT_TOKEN') || '').trim(),
    allowedChatId: (props.getProperty('ALLOWED_CHAT_ID') || '').trim(),
    geminiApiKey: (props.getProperty('GEMINI_API_KEY') || '').trim(),
    groqApiKey: (props.getProperty('GROQ_API_KEY') || '').trim(),
    webhookSecret: (props.getProperty('WEBHOOK_SECRET') || '').trim(),
    webAppUrl: (props.getProperty('WEB_APP_URL') || '').trim(),
    spreadsheetId: (props.getProperty('SPREADSHEET_ID') || DEFAULT_SPREADSHEET_ID).trim(),
    sheetName: (props.getProperty('SHEET_NAME') || DEFAULT_SHEET_NAME).trim(),
    center: (props.getProperty('CENTER_FILTER') || DEFAULT_CENTER).trim()
  };
}

function doGet() {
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
    } else if (body.message && body.message.text) {
      handleMessage_(cfg, body.message);
    }
  } catch (err) {
    Logger.log('doPost error: ' + err.stack);
    try {
      if (cfg.token && cfg.allowedChatId) {
        sendTelegramMessage_(cfg.token, cfg.allowedChatId, 'Error: ' + String(err.message || err));
      }
    } catch (_) {}
  }
  return HtmlService.createHtmlOutput('OK');
}

function handleMessage_(cfg, message) {
  var chatId = String(message.chat.id);
  var text = String(message.text || '').trim();

  // Always let the user discover their own chat ID during initial setup
  if (text === '/id' || (!cfg.allowedChatId && text === '/start')) {
    sendTelegramMessage_(
      cfg.token,
      chatId,
      'Your Telegram chat ID is: <code>' + chatId + '</code>\n\n' +
      'Save it in Apps Script → Project Settings → Script Properties as <b>ALLOWED_CHAT_ID</b>.'
    );
    return;
  }

  // Strictly block everyone except ALLOWED_CHAT_ID
  if (!cfg.allowedChatId || chatId !== cfg.allowedChatId) {
    sendTelegramMessage_(cfg.token, chatId, 'Not authorized. Set ALLOWED_CHAT_ID in Script Properties.');
    return;
  }

  if (text === '/start' || text === '/help') {
    sendTelegramMessage_(
      cfg.token,
      chatId,
      '<b>Adilabad Study Hour Attendance Bot</b>\n\n' +
      '• Send a <b>text list</b> OR a <b>voice note</b> of <b>Present</b> student names.\n' +
      '• I will transcribe voice notes (using Gemini), fuzzy-match names (prioritizing Col F = Yes), and send a preview.\n' +
      '• Nothing is edited until you tap <b>Approve &amp; Update</b>.\n\n' +
      'Commands:\n' +
      '/status — Check today\'s P / A / blank counts\n' +
      '/id — Show your chat ID'
    );
    return;
  }

  if (text === '/status') {
    sendTodayStatus_(cfg, chatId);
    return;
  }

  // Treat any other message as a list of Present student names
  var inputNames = parseNameList_(text);
  if (inputNames.length === 0) {
    sendTelegramMessage_(cfg.token, chatId, 'No student names detected. Send names separated by commas or new lines.');
    return;
  }

  buildAndSendPreview_(cfg, chatId, inputNames, null, null);
}

function handleVoiceMessage_(cfg, message) {
  var chatId = String(message.chat.id);
  if (!cfg.allowedChatId || chatId !== cfg.allowedChatId) {
    sendTelegramMessage_(cfg.token, chatId, 'Not authorized. Set ALLOWED_CHAT_ID in Script Properties.');
    return;
  }
  if (!cfg.geminiApiKey && !cfg.groqApiKey) {
    sendTelegramMessage_(
      cfg.token,
      chatId,
      'Voice notes need a free <b>GEMINI_API_KEY</b> and/or <b>GROQ_API_KEY</b>.\n\n' +
      '1. Gemini: aistudio.google.com/apikey\n' +
      '2. Groq: console.groq.com/keys\n' +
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
  var geminiError = null;

  // Primary: Gemini Transcribe 1 (best accuracy via custom_vocabulary for all 197 names)
  if (cfg.geminiApiKey) {
    try {
      transcript = transcribeVoiceWithGemini_(cfg.geminiApiKey, audioB64, mimeType, vocab);
      if (transcript) engineLabel = 'Gemini';
    } catch (err) {
      geminiError = String(err.message || err);
      Logger.log('Gemini failed, trying Groq fallback: ' + geminiError);
    }
  }

  // Fallback (or standalone): Groq Whisper-large-v3-turbo (blazing fast)
  if (!transcript && cfg.groqApiKey) {
    try {
      transcript = transcribeVoiceWithGroq_(cfg.groqApiKey, audioBlob, groqPrompt);
      if (transcript) engineLabel = geminiError ? 'Groq fallback' : 'Groq';
    } catch (err2) {
      Logger.log('Groq transcribe error: ' + String(err2.message || err2));
      if (geminiError) {
        throw new Error('Both transcription engines failed. Gemini: ' + geminiError + ' | Groq: ' + String(err2.message || err2));
      }
      throw err2;
    }
  }

  if (!transcript) {
    sendTelegramMessage_(cfg.token, chatId, 'Could not transcribe any speech from that voice note. Please try again clearly.');
    return;
  }

  var inputNames = parseSpokenNames_(transcript, sheetInfo.roster);
  if (inputNames.length === 0) {
    sendTelegramMessage_(cfg.token, chatId, 'Heard (' + engineLabel + '): <i>' + escapeHtml_(transcript) + '</i>\n\nNo student names detected.');
    return;
  }

  buildAndSendPreview_(cfg, chatId, inputNames, transcript, engineLabel);
}

function transcribeVoiceWithGroq_(apiKey, audioBlob, promptHint) {
  var url = 'https://api.groq.com/openai/v1/audio/transcriptions';
  var payload = {
    file: audioBlob,
    model: 'whisper-large-v3-turbo',
    language: 'en',
    response_format: 'json'
  };
  if (promptHint) payload.prompt = promptHint;

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    headers: {
      'Authorization': 'Bearer ' + apiKey
    },
    payload: payload,
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code >= 400) {
    Logger.log('Groq transcribe error (' + code + '): ' + text);
    throw new Error('Groq failed (HTTP ' + code + '). Check GROQ_API_KEY.');
  }

  var json = JSON.parse(text);
  return String(json.text || '').trim();
}

function transcribeVoiceWithGemini_(apiKey, audioB64, mimeType, customVocab) {
  var url = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  var payload = {
    model: 'gemini-transcribe-1',
    input: [
      {
        type: 'audio',
        mime_type: mimeType,
        data: audioB64
      }
    ],
    generation_config: {
      transcription_config: {
        mode: 'smart',
        custom_vocabulary: customVocab
      }
    }
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      'x-goog-api-key': apiKey,
      'Api-Revision': '2026-05-20'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code >= 400) {
    Logger.log('Gemini transcribe error (' + code + '): ' + text);
    throw new Error('Transcription failed (HTTP ' + code + '). Check GEMINI_API_KEY.');
  }

  var json = JSON.parse(text);
  if (json.output_text) return String(json.output_text).trim();

  var chunks = [];
  if (json.steps && json.steps.length) {
    json.steps.forEach(function(step) {
      if (step.type === 'model_output' && step.content && step.content.length) {
        step.content.forEach(function(part) {
          if (part.type === 'text' && part.text) chunks.push(part.text);
        });
      }
    });
  }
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

function handleCallback_(cfg, cb) {
  var chatId = String(cb.message.chat.id);
  var messageId = cb.message.message_id;
  var data = String(cb.data || '');

  if (!cfg.allowedChatId || chatId !== cfg.allowedChatId) {
    answerCallback_(cfg.token, cb.id, 'Not authorized.');
    return;
  }

  var parts = data.split(':');
  var action = parts[0];
  var draftId = parts[1] || '';

  var props = PropertiesService.getScriptProperties();
  var key = 'PENDING_DRAFT_' + chatId;
  var raw = props.getProperty(key);

  if (!raw) {
    answerCallback_(cfg.token, cb.id, 'No pending draft found.');
    editMessageButtons_(cfg.token, chatId, messageId, cb.message.text + '\n\n(Expired or already handled)');
    return;
  }

  var draft = JSON.parse(raw);
  if (draft.draftId !== draftId) {
    answerCallback_(cfg.token, cb.id, 'This preview is outdated. Use the latest one.');
    return;
  }

  if (action === 'cancel') {
    props.deleteProperty(key);
    answerCallback_(cfg.token, cb.id, 'Cancelled — no changes made.');
    editMessageText_(cfg.token, chatId, messageId, 'Cancelled. No edits were made to the sheet.');
    return;
  }

  if (action === 'approve') {
    answerCallback_(cfg.token, cb.id, 'Updating sheet...');
    var result = applyAttendanceDraft_(cfg, draft);
    props.deleteProperty(key);

    var summary =
      '<b>Updated ' + escapeHtml_(draft.dateLabel) + ' (Col ' + colToLetter_(draft.colIndex) + ')</b>\n' +
      'Mode: ' + (draft.mode === 'FULL_MARK' ? 'Full Mark (P + remaining A)' : 'Add Missed Only (A → P)') + '\n' +
      '• Marked P now: <b>' + result.markedPNow + '</b>\n' +
      (draft.mode === 'FULL_MARK' ? '• Marked A now: <b>' + result.markedANow + '</b>\n' : '') +
      '• Totals for ' + escapeHtml_(cfg.center) + ': <b>' + result.totalP + ' P</b> | <b>' + result.totalA + ' A</b>' +
      (result.totalBlank > 0 ? ' | ' + result.totalBlank + ' blank' : '');

    editMessageText_(cfg.token, chatId, messageId, summary);
  }
}

function buildAndSendPreview_(cfg, chatId, inputNames, heardTranscript, engineLabel) {
  var sheetInfo = loadCenterRoster_(cfg);
  if (sheetInfo.error) {
    sendTelegramMessage_(cfg.token, chatId, sheetInfo.error);
    return;
  }

  var roster = sheetInfo.roster;
  var existingP = 0;
  var existingA = 0;
  roster.forEach(function(r) {
    if (r.currentVal === 'P') existingP++;
    else if (r.currentVal === 'A') existingA++;
  });

  var mode = (existingP === 0 && existingA === 0) ? 'FULL_MARK' : 'ADD_MISSED';
  var matchedMap = {}; // sheetRow -> { student, inputs, score }
  var matchedLines = [];
  var ambiguousLines = [];
  var unmatchedLines = [];

  inputNames.forEach(function(rawName) {
    var scored = roster.map(function(student) {
      return { student: student, score: matchScore_(rawName, student) };
    }).sort(function(a, b) {
      return b.score - a.score;
    });

    var top = scored[0];
    var second = scored[1];

    if (!top || top.score < 0.48) {
      unmatchedLines.push('• <i>' + escapeHtml_(rawName) + '</i>');
      return;
    }

    var isAmbiguous = second && second.score >= 0.55 && (top.score - second.score) < 0.08 &&
      !(top.student.isYes && !second.student.isYes);

    if (isAmbiguous) {
      ambiguousLines.push(
        '• <i>' + escapeHtml_(rawName) + '</i> → ' +
        escapeHtml_(top.student.name) + ' (' + top.student.availLabel + ') OR ' +
        escapeHtml_(second.student.name) + ' (' + second.student.availLabel + ')'
      );
      return;
    }

    var s = top.student;
    if (!matchedMap[s.row]) {
      matchedMap[s.row] = s;
      var tag = s.currentVal === 'P' ? ' [already P]' : '';
      matchedLines.push(
        '• ' + escapeHtml_(rawName) + ' → <b>' + escapeHtml_(s.name) + '</b> (' +
        escapeHtml_(s.availLabel) + ')' + tag
      );
    }
  });

  var rowsToMarkP = Object.keys(matchedMap).map(function(k) { return Number(k); });
  var alreadyPCount = 0;
  var willFlipToP = 0;
  rowsToMarkP.forEach(function(rowNum) {
    var s = matchedMap[rowNum];
    if (s.currentVal === 'P') alreadyPCount++;
    else willFlipToP++;
  });

  var draftId = String(new Date().getTime()).slice(-8);
  var draft = {
    draftId: draftId,
    dateLabel: sheetInfo.dateLabel,
    colIndex: sheetInfo.colIndex,
    mode: mode,
    rowsToMarkP: rowsToMarkP,
    createdAt: new Date().toISOString()
  };

  PropertiesService.getScriptProperties().setProperty('PENDING_DRAFT_' + chatId, JSON.stringify(draft));

  var willMarkA = (mode === 'FULL_MARK') ? (roster.length - rowsToMarkP.length) : 0;
  var msg =
    '<b>Preview — ' + escapeHtml_(sheetInfo.dateLabel) + ' (Col ' + colToLetter_(sheetInfo.colIndex) + ')</b>\n' +
    (heardTranscript ? 'Heard' + (engineLabel ? ' (' + escapeHtml_(engineLabel) + ')' : '') + ': <i>' + escapeHtml_(heardTranscript.length > 260 ? heardTranscript.slice(0, 260) + '...' : heardTranscript) + '</i>\n' : '') +
    'Mode: <b>' + (mode === 'FULL_MARK' ? 'Full Mark (P + remaining A)' : 'Add Missed Only (A → P)') + '</b>\n' +
    'Matched: <b>' + rowsToMarkP.length + '</b>' +
    (mode === 'FULL_MARK' ? ' | Remaining A: <b>' + willMarkA + '</b>' : ' | New P flips: <b>' + willFlipToP + '</b> | Existing P kept: ' + existingP) +
    '\n\n';

  if (matchedLines.length > 0) {
    msg += '<b>Will mark P:</b>\n' + matchedLines.join('\n') + '\n\n';
  }
  if (ambiguousLines.length > 0) {
    msg += '<b>Needs confirmation (skipped for now):</b>\n' + ambiguousLines.join('\n') + '\n\n';
  }
  if (unmatchedLines.length > 0) {
    msg += '<b>Unmatched:</b>\n' + unmatchedLines.join('\n') + '\n\n';
  }

  msg += '<i>No edits made yet. Tap Approve only when this looks right.</i>';
  if (msg.length > 3900) {
    msg = msg.slice(0, 3850) + '\n...\n<i>(Preview truncated — check counts above.)</i>';
  }

  var keyboard = {
    inline_keyboard: [[
      { text: 'Approve & Update', callback_data: 'approve:' + draftId },
      { text: 'Cancel', callback_data: 'cancel:' + draftId }
    ]]
  };

  sendTelegramMessage_(cfg.token, chatId, msg, keyboard);
}

function applyAttendanceDraft_(cfg, draft) {
  var ss = SpreadsheetApp.openById(cfg.spreadsheetId);
  var sheet = ss.getSheetByName(cfg.sheetName);
  if (!sheet) throw new Error('Tab not found: ' + cfg.sheetName);

  var lastRow = sheet.getLastRow();
  var colIndex = draft.colIndex;
  var centerVals = sheet.getRange(1, 2, lastRow, 1).getValues();
  var attVals = sheet.getRange(1, colIndex, lastRow, 1).getValues();

  var targetP = {};
  draft.rowsToMarkP.forEach(function(r) { targetP[r] = true; });

  var centerLower = cfg.center.toLowerCase();
  var updates = []; // { row, val }
  var markedPNow = 0;
  var markedANow = 0;

  for (var i = 1; i < lastRow; i++) {
    var c = String(centerVals[i][0] || '').trim().toLowerCase();
    if (c !== centerLower) continue;

    var rowNum = i + 1;
    var cur = String(attVals[i][0] || '').trim().toUpperCase();

    if (draft.mode === 'FULL_MARK') {
      var newVal = targetP[rowNum] ? 'P' : 'A';
      updates.push({ row: rowNum, val: newVal });
      if (newVal === 'P') markedPNow++;
      else markedANow++;
    } else {
      // ADD_MISSED: NEVER overwrite existing P
      if (targetP[rowNum] && cur !== 'P') {
        updates.push({ row: rowNum, val: 'P' });
        markedPNow++;
      }
    }
  }

  // Write contiguous row spans only (never touches other centers!)
  writeContiguousSpans_(sheet, colIndex, updates);

  // Recount totals for confirmation
  var finalAtt = sheet.getRange(1, colIndex, lastRow, 1).getValues();
  var totalP = 0, totalA = 0, totalBlank = 0;
  for (var j = 1; j < lastRow; j++) {
    if (String(centerVals[j][0] || '').trim().toLowerCase() !== centerLower) continue;
    var v = String(finalAtt[j][0] || '').trim().toUpperCase();
    if (v === 'P') totalP++;
    else if (v === 'A') totalA++;
    else totalBlank++;
  }

  return {
    markedPNow: markedPNow,
    markedANow: markedANow,
    totalP: totalP,
    totalA: totalA,
    totalBlank: totalBlank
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

function sendTodayStatus_(cfg, chatId) {
  var info = loadCenterRoster_(cfg);
  if (info.error) {
    sendTelegramMessage_(cfg.token, chatId, info.error);
    return;
  }
  var p = 0, a = 0, blank = 0, yesTotal = 0;
  info.roster.forEach(function(r) {
    if (r.isYes) yesTotal++;
    if (r.currentVal === 'P') p++;
    else if (r.currentVal === 'A') a++;
    else blank++;
  });
  sendTelegramMessage_(
    cfg.token,
    chatId,
    '<b>' + escapeHtml_(cfg.center) + ' — ' + escapeHtml_(info.dateLabel) + ' (Col ' + colToLetter_(info.colIndex) + ')</b>\n' +
    'Total students: ' + info.roster.length + ' (Col F = Yes: ' + yesTotal + ')\n' +
    '• Present (P): <b>' + p + '</b>\n' +
    '• Absent (A): <b>' + a + '</b>\n' +
    '• Blank: <b>' + blank + '</b>'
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
  var colIndex = -1;

  for (var c = 0; c < headers.length; c++) {
    if (normalizeDateHeader_(headers[c]) === targetKey) {
      colIndex = c + 1;
      break;
    }
  }

  if (colIndex === -1) {
    return { error: 'Could not find today\'s date column (' + dateLabel + ') in row 1 of "' + cfg.sheetName + '".' };
  }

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

function parseNameList_(text) {
  return text
    .split(/[\r\n,;]+/)
    .map(function(line) {
      return line.replace(/^\s*[-*•\d.)]+\s*/, '').trim();
    })
    .filter(function(name) { return name.length >= 2; });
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
  return tgApi_(token, 'sendMessage', payload);
}

function editMessageText_(token, chatId, messageId, htmlText) {
  return tgApi_(token, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  });
}

function editMessageButtons_(token, chatId, messageId, text) {
  return tgApi_(token, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: text
  });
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
 * Run via a daily 7:00 PM IST Time-driven Trigger in Apps Script!
 */
function sendDailyReminder() {
  var cfg = getConfig_();
  if (!cfg.token || !cfg.allowedChatId) {
    throw new Error('Set TELEGRAM_BOT_TOKEN and ALLOWED_CHAT_ID in Script Properties first.');
  }
  var todayLabel = Utilities.formatDate(new Date(), TIMEZONE, 'dd-MMM');
  var sheetUrl = 'https://docs.google.com/spreadsheets/d/' + cfg.spreadsheetId + '/edit?gid=1391994392#gid=1391994392';
  sendTelegramMessage_(
    cfg.token,
    cfg.allowedChatId,
    '<b>Adilabad Study Hour Attendance — ' + todayLabel + '</b>\n\n' +
    'Reply with today\'s <b>Present</b> student names (comma-separated or one per line).\n' +
    'I\'ll send you a preview with <b>Approve &amp; Update</b> / <b>Cancel</b> buttons.\n\n' +
    '<a href="' + sheetUrl + '">Open Study Hour attendance sheet</a>'
  );
}
