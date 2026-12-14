// CourtPilot settings.
//
// SHEETS_URL: the Google Apps Script web app URL that saves owner sign-ups (index.html) to your Google Sheet.
// Leave it empty ('') to keep sign-ups in this browser only (localStorage).
// See README.md, "Connect the sign-up form to Google Sheets".
//
// BOOKING_API_URL: the court's booking backend (google-apps-script/booking), a Google Apps Script web app.
// Leave it empty ('') to run the booking app (app/) in test mode: everything is saved in this browser only.
// See README.md, "Make the booking app live".
window.COURTPILOT_CONFIG = {
  SHEETS_URL: '',
  BOOKING_API_URL: '',
};
