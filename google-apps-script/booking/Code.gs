/**
 * CourtPilot booking backend (live mode), run by Google Apps Script in the court owner's Google account.
 *
 *   • Bookings, credits and settings are stored in this Google Sheet (tabs: Bookings, Credits, Settings).
 *   • Confirmed bookings are added to the owner's Google Calendar, and updated on no-show / rain / cancel.
 *   • Payment slips are saved to a Google Drive folder, "CourtPilot slips".
 *   • The owner gets an e-mail when a player says they've paid.
 *
 * The booking rules are in Engine.gs: an exact copy of assets/app/engine.js from the website.
 *
 * Setup (step by step in README.md, "Make the booking app live"):
 *   1. Create a Google Sheet → Extensions → Apps Script.
 *   2. Paste this file into Code.gs. Add a script file named Engine, paste assets/app/engine.js into it. Save.
 *   3. Choose the function "setup" and click Run once; allow the permissions it asks for.
 *   4. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone. Copy the URL.
 *   5. Put the URL in assets/config.js (BOOKING_API_URL). Then open the owner page and change the PIN.
 */

var BOOKING_COLS = ['id', 'code', 'date', 'hour', 'court', 'name', 'phone', 'status', 'payment', 'deposit', 'slip',
  'createdAt', 'updatedAt', 'holdUntil', 'paidAt', 'confirmedAt', 'calendarId', 'note'];
var CREDIT_COLS = ['id', 'at', 'phone', 'name', 'amount', 'reason', 'bookingId', 'note'];
var NUMBER_FIELDS = { hour: 1, court: 1, deposit: 1, holdUntil: 1, amount: 1 };
var SETTING_NUMBERS = { courts: 1, price: 1, deposit: 1, holdMinutes: 1, daysAhead: 1 };
var SLIP_FOLDER = 'CourtPilot slips';
var MAX_SLIP_CHARS = 3000000; // about 2 MB of photo

// ---------- web app ----------

function doGet() {
  return json({ ok: true, app: 'CourtPilot booking backend' });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'bad_request' }); }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return json({ ok: false, error: 'busy' });
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var state = loadState(ss);
    var action = String(req.action || '');

    // A slip photo is only accepted with "I've paid" for a booking that is waiting for payment.
    if (action === 'paid' && req.slip) {
      var b = CourtEngine.findBooking(state, String(req.id || ''));
      var okPhoto = /^data:image\/(jpeg|png|webp);base64,/.test(req.slip) && req.slip.length < MAX_SLIP_CHARS;
      req.slip = b && (b.status === 'hold' || b.status === 'expired') && okPhoto ? saveSlip(req.slip, b) : '';
    } else {
      delete req.slip;
    }

    var out = CourtEngine.handle(state, action, req, Date.now());
    if (out.changed) {
      runEffects(state, out.effects);
      saveState(ss, state);
    }
    return json(out.response);
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return json({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Run once from the editor: creates the tabs and asks for the permissions the app needs.
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  saveState(ss, loadState(ss));
  CalendarApp.getDefaultCalendar();
  slipFolder();
  console.log('CourtPilot is set up. Owner e-mail: ' + ownerEmail({}));
}

// ---------- the sheet ----------

function tab(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }

function readRows(sheet, cols) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var head = values[0].map(String);
  return values.slice(1).filter(function (r) { return String(r[0]) !== ''; }).map(function (r) {
    var o = {};
    cols.forEach(function (c) {
      var i = head.indexOf(c);
      var v = i < 0 ? '' : r[i];
      o[c] = NUMBER_FIELDS[c] ? Number(v) || 0 : String(v == null ? '' : v);
    });
    return o;
  });
}

function writeRows(sheet, cols, rows) {
  var data = [cols].concat(rows.map(function (o) {
    return cols.map(function (c) { return o[c] == null ? '' : String(o[c]); });
  }));
  sheet.clearContents();
  var range = sheet.getRange(1, 1, data.length, cols.length);
  range.setNumberFormat('@'); // plain text: phone numbers keep their leading 0
  range.setValues(data);
  sheet.setFrozenRows(1);
}

function loadState(ss) {
  var state = CourtEngine.emptyState();
  state.extra = { notifyEmail: '' };
  var rows = tab(ss, 'Settings').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var key = String(rows[i][0]), val = String(rows[i][1] == null ? '' : rows[i][1]);
    if (!key) continue;
    if (key === 'hours') { try { state.settings.hours = JSON.parse(val); } catch (e) { /* keep default */ } }
    else if (SETTING_NUMBERS[key]) state.settings[key] = Number(val);
    else if (key === 'pinFails' || key === 'pinLockUntil') state.meta[key] = Number(val) || 0;
    else if (key === 'notifyEmail') state.extra.notifyEmail = val;
    else if (key in state.settings) state.settings[key] = val;
  }
  state.bookings = readRows(tab(ss, 'Bookings'), BOOKING_COLS);
  state.credits = readRows(tab(ss, 'Credits'), CREDIT_COLS);
  return state;
}

function saveState(ss, state) {
  var s = state.settings;
  var rows = [
    ['courtName', s.courtName], ['courts', s.courts], ['price', s.price], ['deposit', s.deposit],
    ['promptpay', s.promptpay], ['holdMinutes', s.holdMinutes], ['daysAhead', s.daysAhead],
    ['hours', JSON.stringify(s.hours)], ['pin', s.pin],
    ['notifyEmail', (state.extra && state.extra.notifyEmail) || ''],
    ['pinFails', state.meta.pinFails || 0], ['pinLockUntil', state.meta.pinLockUntil || 0],
  ].map(function (r) { return { key: r[0], value: r[1] }; });
  writeRows(tab(ss, 'Settings'), ['key', 'value'], rows);
  writeRows(tab(ss, 'Bookings'), BOOKING_COLS, state.bookings);
  writeRows(tab(ss, 'Credits'), CREDIT_COLS, state.credits);
}

// ---------- calendar, e-mail, slips ----------

function runEffects(state, effects) {
  effects.forEach(function (fx) {
    var b = CourtEngine.findBooking(state, fx.id);
    if (!b) return;
    try {
      if (fx.type === 'calendar') syncCalendar(state, b);
      if (fx.type === 'notify') notifyOwner(state, b);
    } catch (err) {
      console.error('Effect ' + fx.type + ' failed for ' + b.id + ': ' + err);
    }
  });
}

function syncCalendar(state, b) {
  var cal = CalendarApp.getDefaultCalendar();
  var ev = b.calendarId ? cal.getEventById(b.calendarId) : null;
  var show = b.status === 'confirmed' || b.status === 'noshow' || b.status === 'rain';
  if (!show) {
    if (ev) ev.deleteEvent();
    b.calendarId = '';
    return;
  }
  var court = 'Court ' + b.court;
  var paid = b.payment === 'credit' ? '฿' + b.deposit + ' deposit paid with credit'
    : b.payment === 'none' ? 'no deposit' : '฿' + b.deposit + ' deposit by PromptPay';
  var title = b.status === 'noshow' ? '❌ No-show · ' + court + ' · ' + b.name
    : b.status === 'rain' ? '🌧 Rained out · ' + court + ' · ' + b.name
    : '🏓 ' + court + ' · ' + b.name;
  var desc = 'Phone: ' + b.phone + '\nBooking code: ' + b.code + '\n' + paid +
    (b.status === 'noshow' || b.status === 'rain' ? '\nThe deposit is now credit for the player.' : '') +
    '\n\nCourtPilot';
  if (ev) {
    ev.setTitle(title);
    ev.setDescription(desc);
  } else {
    var start = new Date(CourtEngine.slotStartMs(b.date, Number(b.hour)));
    ev = cal.createEvent(title, start, new Date(start.getTime() + 3600000), { description: desc });
    b.calendarId = ev.getId();
  }
}

function ownerEmail(extra) {
  return (extra && extra.notifyEmail) || Session.getEffectiveUser().getEmail();
}

function notifyOwner(state, b) {
  var to = ownerEmail(state.extra);
  if (!to || to === 'off') return;
  var time = (b.hour < 10 ? '0' : '') + b.hour + ':00';
  MailApp.sendEmail(to,
    'CourtPilot: check a ฿' + b.deposit + ' payment from ' + b.name,
    b.name + ' (' + b.phone + ') says they paid the ฿' + b.deposit + ' deposit for Court ' + b.court + ', ' + b.date + ' ' + time + '.\n' +
    'Booking code: ' + b.code + (b.slip ? '\nSlip: ' + b.slip : '') + '\n\n' +
    'Check your bank app, then open the owner dashboard and tap "Received" or "Not received".\n\nCourtPilot');
}

function slipFolder() {
  var it = DriveApp.getFoldersByName(SLIP_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(SLIP_FOLDER);
}

function saveSlip(dataUrl, b) {
  try {
    var m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(dataUrl);
    var ext = m[1].split('/')[1];
    var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'slip-' + b.date + '-' + b.code + '.' + ext);
    return slipFolder().createFile(blob).getUrl();
  } catch (err) {
    console.error('Slip upload failed: ' + err);
    return '';
  }
}
