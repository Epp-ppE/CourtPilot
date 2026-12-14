/**
 * CourtPilot: receives sign-ups from the website and adds them to this Google Sheet.
 *
 * Setup (see README.md for the step-by-step version):
 *   1. Create a Google Sheet, then open Extensions → Apps Script.
 *   2. Replace the code there with this file and save.
 *   3. Deploy → New deployment → Web app.
 *      Execute as: Me.  Who has access: Anyone.
 *   4. Copy the web app URL into assets/config.js (SHEETS_URL).
 */

const SHEET_NAME = 'Signups';

// [field sent by the website, column title in the sheet]
const COLUMNS = [
  ['submittedAt', 'Submitted'],
  ['name', 'Name'],
  ['courtName', 'Court'],
  ['district', 'District'],
  ['numCourts', 'Courts'],
  ['sport', 'Sport'],
  ['channels', 'Booking channels'],
  ['rainCancellations', 'Rain cancellations (last month)'],
  ['pricePerHour', 'Price/hour (฿)'],
  ['pilot500', '฿500 pilot slot'],
  ['contact', 'Phone / LINE'],
  ['language', 'Form language'],
];

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS.map(c => c[1]));
    sheet.setFrozenRows(1);
  }

  // A leading apostrophe keeps values like "0812345678" as text (no lost leading zero).
  sheet.appendRow(COLUMNS.map(([key]) => {
    const v = data[key] == null ? '' : String(data[key]);
    return key === 'contact' ? "'" + v : v;
  }));

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
