# Attendance bot: photo, tap-to-choose, several Gemini keys — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Version 16 of the Adilabad attendance bot: read handwritten sheets from photos, let Charan tap the right student when a name is unclear, and fall back across several Gemini keys.

**Architecture:** All changes in the single Apps Script file. Matching gains candidate lists; the day state gains `choices`; the preview renders choice buttons; a `pk` callback resolves them. Gemini calls go through one key-rotating fetch helper used by voice and photo.

**Tech Stack:** Google Apps Script (V8), Telegram Bot API, Gemini Interactions API.

**Spec:** `docs/superpowers/specs/2026-12-21-attendance-photo-and-pick-design.md`

## Global Constraints
- Nothing written to the sheet without the Approve tap; a photo never produces A.
- Gemini: `POST https://generativelanguage.googleapis.com/v1beta/interactions`, headers `x-goog-api-key`, `Api-Revision: 2026-05-20`, body `store: false`; image part `{type:'image', mime_type, data}`.
- Image model default `gemini-helium`, override Script Property `GEMINI_IMAGE_MODEL`.
- Keys: `GEMINI_API_KEYS` (comma/newline separated) then `GEMINI_API_KEY`, de-duplicated.
- Callback data ≤ 64 bytes.

## Review Focus
1. Photo with no readable names → a clear "no names found" reply, nothing added.
2. Gemini returns non-JSON or a JSON with extra text → still parsed, or a clear error, never a crash loop.
3. Tapping a choice button on an outdated preview → "outdated", no change.
4. Picking a student who is already P or already waiting → note, not a duplicate.
5. All keys over quota → one readable error naming the HTTP code, no key values.

---

### Task 1: Gemini key rotation
**Files:** Modify `Study Hour Attendance/Telegram_Attendance_Bot.gs`; Test `Study Hour Attendance/tests/bot_harness.html`
**Produces:** `geminiKeys_(props) -> string[]`, `cfg.geminiKeys`, `geminiInteract_(cfg, payload) -> json` (retry once on 429/5xx per key, then next key; 401/403 → next key; throws `Gemini failed (HTTP n): detail`), `geminiText_(json) -> string`.
- [ ] Tests: "Two Gemini keys: first over quota, second answers" (keys used = [k1,k1,k2]); existing "Gemini retried" still passes; "All keys fail → one error, no key in text".
- [ ] Implement; voice path uses `cfg.geminiKeys.length` and `geminiInteract_`.
- [ ] Run harness: all pass.

### Task 2: Tap-to-choose
**Produces:** `matchNames_` adds `choices: [{input, options:[{row,name,avail}]}]` (ambiguous: candidates within 0.08 of top with score ≥ 0.55, max 4; unmatched: 3 best with score ≥ 0.2); Yes-over-No auto-pick removed. State `st.choices`; preview buttons `pk:<ver>:<i>:<row>` / `pk:<ver>:<i>:0`; Clear list empties choices.
- [ ] Tests: "Unclear name → buttons, tap adds student"; "Not found → 3 closest + None, None drops it"; "Old choice button after a newer list → outdated"; "Picking someone already P → note only".
- [ ] Implement; run harness; all pass.

### Task 3: Photo reading
**Produces:** `handlePhotoMessage_(cfg, message)` routed from `doPost` for `message.photo` or image `message.document`; `readNamesFromPhoto_(cfg, b64, mime, roster) -> {names:[{name, mark}]}`; marks rule: if any `present` mark → add only `present`; else add all except `absent`.
- [ ] Tests: "Photo with ticks → only ticked names in preview, absent listed as skipped"; "Photo without marks → all names"; "Photo with no names → message, nothing added"; "Photo in topic 4 → ignored".
- [ ] Implement; run harness; all pass.

### Task 4: Ship
- [ ] Commit; apply to Apps Script editor (SHA gate), save, deploy Version 16, live `/status` smoke check.
- [ ] SOP, skill, setup guide, README, memory; push.
