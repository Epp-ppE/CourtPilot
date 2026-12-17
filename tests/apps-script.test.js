// Runs google-apps-script/booking (Code.gs + Engine.gs) against fake Google services:
// Sheets, Calendar, Drive, Mail. Checks a full booking round trip through doPost.
// Run: node tests/apps-script.test.js   (no packages needed)

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// ---------- fake Google services ----------
function fakeSheet(name) {
  let data = [];
  return {
    name,
    get data() { return data; },
    getDataRange: () => ({ getValues: () => (data.length ? data.map(r => r.slice()) : [['']]) }),
    clearContents: () => { data = []; },
    getRange: (r, c, nr, nc) => ({
      setNumberFormat: () => {},
      setValues: vals => { assert.equal(vals.length, nr); vals.forEach((row, i) => { assert.equal(row.length, nc); data[r - 1 + i] = Array.from(row); }); },
    }),
    setFrozenRows: () => {},
  };
}
const sheets = {};
const ss = {
  getSheetByName: n => sheets[n] || null,
  insertSheet: n => (sheets[n] = fakeSheet(n)),
};
const events = {};
let nextEvent = 1;
const calendar = {
  createEvent: (title, start, end, opts) => {
    const id = 'ev' + nextEvent++;
    const ev = {
      id, title, start, end, description: opts.description,
      getId: () => id,
      setTitle: t => { ev.title = t; },
      setDescription: d => { ev.description = d; },
      deleteEvent: () => { delete events[id]; },
    };
    return (events[id] = ev);
  },
  getEventById: id => events[id] || null,
};
const mails = [];
const files = [];

const context = vm.createContext({
  console, JSON, Date, Math, String, Number, Object, Array, RegExp, isFinite, isNaN,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  ContentService: { createTextOutput: s => ({ text: s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  CalendarApp: { getDefaultCalendar: () => calendar },
  MailApp: { sendEmail: (to, subject, body) => mails.push({ to, subject, body }) },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
  DriveApp: {
    getFoldersByName: () => ({ hasNext: () => false }),
    createFolder: () => ({ createFile: blob => { files.push(blob); return { getUrl: () => 'https://drive.google.com/file/d/f' + files.length }; } }),
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  Utilities: { base64Decode: s => Buffer.from(s, 'base64'), newBlob: (bytes, type, name) => ({ bytes, type, name }) },
});
const dir = path.join(__dirname, '../google-apps-script/booking');
vm.runInContext(fs.readFileSync(path.join(dir, 'Engine.gs'), 'utf8'), context, { filename: 'Engine.gs' });
vm.runInContext(fs.readFileSync(path.join(dir, 'Code.gs'), 'utf8'), context, { filename: 'Code.gs' });

function post(body) { return JSON.parse(context.doPost({ postData: { contents: JSON.stringify(body) } }).text); }

// ---------- the round trip ----------
let passed = 0;
function step(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

console.log('Apps Script backend');

context.setup();
step('setup creates the three tabs', () => {
  assert.deepEqual(Object.keys(sheets).sort(), ['Bookings', 'Credits', 'Settings']);
  assert.deepEqual(sheets.Bookings.data[0].slice(0, 3), ['id', 'code', 'date']);
});

step('owner sets PromptPay and PIN', () => {
  assert.equal(post({ action: 'login', pin: '1234' }).ok, true);
  const r = post({ action: 'settings', pin: '1234', settings: { promptpay: '0812345678', newPin: '2468' } });
  assert.equal(r.ok, true);
  assert.equal(post({ action: 'login', pin: '1234' }).error, 'wrong_pin');
  const info = post({ action: 'info' });
  assert.equal(info.settings.promptpay, '0812345678');
  assert.equal(info.settings.pin, undefined);
});

// Pick the first slot that is free right now (the test runs on the real clock).
const info = post({ action: 'info' });
const day = info.days.find(d => d.hours.some(h => h.free.length > 1)) || info.days.find(d => d.hours.length);
const slot = day.hours.find(h => h.free.length > 1);
const SLOT = { date: day.date, hour: slot.hour };
// A second free slot, for the trial-setting step.
const slot2 = day.hours.find(h => h.free.length > 1 && h.hour !== slot.hour);
const SLOT_TRIAL = { date: day.date, hour: slot2.hour };

let id;
step('player holds a court; it is stored with the phone as text', () => {
  const r = post(Object.assign({ action: 'hold', court: 1, name: 'Ploy', phone: '081 234 5678' }, SLOT));
  assert.equal(r.ok, true);
  id = r.booking.id;
  const row = sheets.Bookings.data[1];
  assert.equal(row[6], '0812345678');
  assert.equal(row[7], 'hold');
  assert.equal(post(Object.assign({ action: 'hold', court: 1, name: 'Mint', phone: '0899999999' }, SLOT)).error, 'taken');
});

step('"I\'ve paid" with a slip saves it to Drive and e-mails the owner (slip service not connected)', () => {
  context.ACCEPT_ANY_SLIP_PHOTO = false;
  const slip = 'data:image/jpeg;base64,' + Buffer.from('fake jpeg').toString('base64');
  // A browser can't fake a good check result: it is thrown away.
  const r = post({ action: 'paid', id, slip, check: { read: true, transRef: 'X', amount: 100, receiver: '0812345678' } });
  assert.equal(r.booking.status, 'pending');
  assert.equal(r.booking.check, 'not_connected');
  assert.equal(files.length, 1);
  assert.match(files[0].name, /^slip-.*\.jpeg$/);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'owner@example.com');
  assert.match(mails[0].body, /drive\.google\.com/);
  assert.match(mails[0].body, /not confirmed automatically because automatic slip checking is not connected/);
});

step('a slip on any other action is ignored', () => {
  post({ action: 'info', slip: 'data:image/jpeg;base64,AAAA' });
  assert.equal(files.length, 1);
});

step('owner confirms → event in Google Calendar at the right time', () => {
  const r = post({ action: 'confirm', id, pin: '2468' });
  assert.equal(r.ok, true);
  const evs = Object.values(events);
  assert.equal(evs.length, 1);
  assert.match(evs[0].title, /^🏓 Court 1 · Ploy$/);
  assert.equal(evs[0].start.getTime(), context.CourtEngine.slotStartMs(SLOT.date, SLOT.hour));
  const row = sheets.Bookings.data[1];
  assert.equal(row[17 - 1], evs[0].getId()); // calendarId column
});

step('no-show → event renamed, credit in the Credits tab', () => {
  post({ action: 'noshow', id, pin: '2468' });
  assert.match(Object.values(events)[0].title, /^❌ No-show/);
  assert.equal(sheets.Credits.data[1][4], '100');
  assert.equal(post({ action: 'credit', phone: '0812345678' }).credit, 100);
});

step('next booking with the same phone is paid by credit and goes straight to the calendar', () => {
  const r = post(Object.assign({ action: 'hold', court: 2, name: 'Ploy', phone: '0812345678' }, SLOT));
  assert.equal(r.booking.status, 'confirmed');
  assert.equal(r.booking.payment, 'credit');
  assert.equal(Object.keys(events).length, 2);
});

step('owner cancels it without credit → event deleted', () => {
  const owner = post({ action: 'owner', pin: '2468' });
  const b = owner.bookings.find(x => x.court === 2);
  post({ action: 'ownerCancel', id: b.id, pin: '2468' });
  assert.equal(Object.keys(events).length, 1);
  assert.equal(post({ action: 'credit', phone: '0812345678' }).credit, 0);
});

step('trial setting on: any slip photo confirms at once, with no e-mail', () => {
  context.ACCEPT_ANY_SLIP_PHOTO = true;
  const h = post(Object.assign({ action: 'hold', court: 1, name: 'Fon', phone: '0877777777' }, SLOT_TRIAL));
  assert.equal(h.ok, true);
  const mailsBefore = mails.length;
  const r = post({ action: 'paid', id: h.booking.id, slip: 'data:image/jpeg;base64,' + Buffer.from('photo').toString('base64') });
  assert.equal(r.booking.status, 'confirmed');
  assert.equal(r.booking.check, 'ok');
  assert.equal(mails.length, mailsBefore);
  // without a photo it still waits for the owner
  const h2 = post(Object.assign({ action: 'hold', court: 2, name: 'Fon', phone: '0877777777' }, SLOT_TRIAL));
  assert.equal(post({ action: 'paid', id: h2.booking.id, slip: '' }).booking.status, 'pending');
  post({ action: 'ownerCancel', id: h.booking.id, pin: '2468' });
  post({ action: 'reject', id: h2.booking.id, pin: '2468' });
  context.ACCEPT_ANY_SLIP_PHOTO = false;
});

step('with a slip service connected, a good slip confirms at once: calendar, no e-mail', () => {
  context.readSlip = () => ({ read: true, transRef: 'BANKREF123', amount: 100, receiver: 'xxx-xxx-5678', paidAt: Date.now() });
  const h = post(Object.assign({ action: 'hold', court: 2, name: 'Mint', phone: '0899999999' }, SLOT));
  const before = Object.keys(events).length, mailsBefore = mails.length;
  const r = post({ action: 'paid', id: h.booking.id, slip: 'data:image/png;base64,' + Buffer.from('x').toString('base64') });
  assert.equal(r.booking.status, 'confirmed');
  assert.equal(r.booking.check, 'ok');
  assert.equal(Object.keys(events).length, before + 1);
  assert.equal(mails.length, mailsBefore);
  const row = sheets.Bookings.data.find(x => x[0] === h.booking.id);
  assert.equal(row[19], 'BANKREF123');   // slipRef column
  assert.equal(row[21], 'auto');         // confirmedBy column
  // the same slip again is refused
  post({ action: 'ownerCancel', id: h.booking.id, pin: '2468' });
  const h2 = post(Object.assign({ action: 'hold', court: 2, name: 'Mint', phone: '0899999999' }, SLOT));
  const r2 = post({ action: 'paid', id: h2.booking.id, slip: 'data:image/png;base64,' + Buffer.from('x').toString('base64') });
  assert.equal(r2.booking.check, 'duplicate');
  assert.equal(r2.booking.status, 'pending');
});

step('settings survive a reload from the sheet', () => {
  const owner = post({ action: 'owner', pin: '2468' });
  assert.equal(owner.settings.promptpay, '0812345678');
  assert.equal(owner.settings.hours.length, 7);
  assert.equal(owner.bookings.length, 6); // 4 + the two from the trial-setting step
});

step('bad JSON is answered, not crashed', () => {
  const out = JSON.parse(context.doPost({ postData: { contents: 'nope' } }).text);
  assert.equal(out.error, 'bad_request');
});

console.log(passed + ' passed');
