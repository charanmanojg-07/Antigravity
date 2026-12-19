// Reference copy of VLC Adilabad — Test & Assignments CSV Generator v4.5
// Provided by user on 2026-12-19 so automated runs replicate exact sheet/CSV generation logic
// even when the Apps Script sidebar iframe (script.googleusercontent.com) cannot be clicked.
//
// Key Rules Summary (exact mirror of v4.5 Google Apps Script):
// - Source sheet: "Test DUMP 2026" (skip header row)
// - 0-based columns:
//   C(2)=CLASSROOM_NAME, D(3)=CLASSROOM_ID, E(4)=CURRICULUM, F(5)=GRADE_CURRICULUM,
//   G(6)=BATCH_TYPE, H(7)=TEST_NAME, I(8)=TEST_PATTERN, J(9)=TEST_TYPE,
//   K(10)=TEST_DATE, M(12)=TIME, N(13)=DAY,
//   Q(16)=PHYSICS, R(17)=CHEMISTRY, S(18)=MATH, T(19)=BOTANY_BIOLOGY, U(20)=ZOOLOGY,
//   AB(27)=TEST_LINK, AZ(52)=LISTING_ID
// - Row filters: skip if TEST_NAME blank or TEST_DATE not a Date. No Listing ID gate. No Subjective gate.
// - clean(val): trim; "none"|"n/a"|"" -> ""; cleanSyllabus(val): also "na"|"n.a" -> "".
// - extractTestIdFromLink(rawLink): clean -> strip ?query/#fragment -> strip trailing / -> last 24 chars.
//   (Adilabad post-check Rule C: must match /^[0-9a-f]{24}$/i before uploading to V-Tools.)
// - extractStartTime(timeStr): split(" - ")[0].trim(), match /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i, else "09:00:00".
// - Timing by category:
//   * Special (UT, QT, HY, PF — exact or prefix+"-" or prefix+" "): Grace 30 mins, Result +5 days at 20:00:00
//   * Standard (RT, CT, BLT, Practice Test, EAPCET, Other): Grace 180 mins, Result +3 days at 20:00:00
//   * Evening (startHour >= 17) OR Sunday (DAY lower === "sun"): Result = Start + 7 hrs (any category)
//   (Adilabad post-check Rule A: same Classroom ID at 09:00:00 -> shift 2nd test to 14:00:00.
//    Adilabad post-check Rule B: 18:00:00 start -> shift start to 19:00:00 and Result +1 hr forward.
//    Adilabad post-check Rule D: Eklavya NEET test in afternoon (12:00-16:59, e.g. 14:00:00) -> shift start to 09:00:00.
//    Adilabad V-Tools Rule: ALWAYS check "Test Cancelled?" in Download the test details -> Test Details.
//      If "Test Cancelled? = Yes", ignore that cancelled Listing ID, leave Column A (Listing ID) BLANK,
//      and schedule as a new listing (with valid 24-hex Test Id in Column K). Only mark Scheduled?=Yes when Test Linked=Yes AND Test Cancelled?=No.)
// - Subjects & Syllabus:
//   * NEET: Subjects "Chemistry,Physics,Biology"; Botany & Zoology joined by "," (no dangling comma) as 1 line,
//     then all subject lines joined by "; \n" (strip "\r").
//   * JEE/EAPCET/default: Subjects "Chemistry,Mathematics,Physics" ("Math"->"Mathematics"); joined by "; \n".
//   * Fallback: if no subjects && chemistry -> "Chemistry".
// - Fixed 15 cols: Listing ID, Classroom Ids*, Test Title*, Test Type* ("REGULAR"),
//   Test Start Date Time ("dd/MM/yyyy HH:mm:ss"), Joining Grace Time(mins)* (number),
//   Result Date Time ("dd/MM/yyyy HH:mm:ss"), Subjects*, Syllabus Type* ("OPEN"),
//   Syllabus, Test Id, Test Cancelled? (""), Number of Days Test is Valid (""), tags (""),
//   Jumbling Allowed? ("N").
// - Sheet formatting:
//   * Row 1: #00b050 bg, #ffffff bold 10pt CENTER MIDDLE, h=28px, bottom border #00b050 SOLID_MEDIUM
//   * Row 2: #e2efda bg, #1f4e22 italic 9pt MIDDLE, h=40px (INSTRUCTION_ROW verbatim incl. \x01 in E2/G2)
//   * Data rows 3+: odd=#f0fff4 / even=#ffffff, #212121 10pt TOP, h=60px
//   * Col 10 (Syllabus): wrap=true, width=320px; other cols autoResize capped at 220px
//   * Borders: full grid #a8d5b5 SOLID; Frozen rows: 2
//   * Cell notes: Col B (Classroom Ids*) note = CLASSROOM_NAME (col C)
//   * Drive backup: folder "VLC CSV Outputs", file "<sheetName>.csv" (trash old duplicates)
// - WhatsApp message generator (read-only): WA_CENTRE_NAME="Vedantu Learning Centre, Adilabad",
//   split by classroom | batch (strip trailing -A/-B) | grade (col F + " • " + col G),
//   dedup identical exam across merged sections.
