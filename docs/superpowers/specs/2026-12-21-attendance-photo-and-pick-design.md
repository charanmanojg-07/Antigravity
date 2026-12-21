# Attendance bot: photo reading, tap-to-choose students, several Gemini keys

Approved by Charan on 21-Dec-2026 (voice call). Short design.

## Why
Charan's study-hour sign-in sheet is handwritten. Typing or speaking every name is slow, and when a
name is unclear the bot today either guesses quietly or says "send the full name". He wants to send a
photo, and to pick the right student with one tap whenever the bot is unsure.

## Goals
1. **Photo:** a photo (or image file) sent in the private chat or attendance topic 8 is read by Gemini.
   Gemini gets the Adilabad roster as spelling help and returns every name plus any mark beside it.
   - Marks present (tick, P, signature, etc.): only names marked present are added.
   - No marks on the sheet: every name counts as present.
   - Names marked absent are listed in the preview as "skipped", never written.
   Names then go through the same matching and the same preview as typed names.
2. **Tap to choose:** whenever a name is unclear the preview shows buttons instead of text:
   - could be 2+ students: one button per candidate ("Kiran Rao (Yes)") plus "❌ None";
   - not found: the 3 closest Adilabad students plus "❌ None".
   Tapping a student adds them to the waiting list; None drops the name. Works for text, voice and photo.
   The quiet "Yes beats No" auto-pick is removed: close Yes/No pairs now ask.
3. **Several Gemini keys:** Script Property `GEMINI_API_KEYS` (comma or newline separated) plus the
   existing `GEMINI_API_KEY`. On 429/5xx a key is retried once, then the next key is used; on
   401/403 the next key is used at once. Used for photos and voice notes.

## Non-goals / anti-goals
- Nothing is written to the sheet without the Approve tap (unchanged hard rule). Never A from a photo.
- No storing photos: the bot downloads, sends to Gemini with `store: false`, and discards.
- Keys never in code, chat or git.

## Approach (chosen)
Gemini Interactions API (`v1beta/interactions`, `Api-Revision: 2026-05-20`, already used for voice),
model `gemini-helium` (override with Script Property `GEMINI_IMAGE_MODEL`), JSON output via
`response_format` schema `{ names: [{ name, mark: present|absent|none }] }`.
Alternatives dropped: classic `generateContent` (legacy, not documented on current pages);
Groq vision (no key for images set up; one provider is enough).

## Builder's calls
- Pending choices live in the day state (`st.choices`, max 8 shown as buttons; callback `pk:<ver>:<i>:<row|0>`).
- Choices survive new messages until picked, dropped, Clear list or the day changes.
- Photo picks the largest Telegram size; image documents up to 20 MB.
- Tests in `Study Hour Attendance/tests/bot_harness.html`; deploy as Version 16.
