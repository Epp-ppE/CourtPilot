// Tests for the booking rules (assets/app/engine.js) and the PromptPay QR text.
// Run: node tests/engine.test.js   (no packages needed)

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../assets/app/engine.js');
const PP = require('../assets/app/promptpay.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n' + e.stack); process.exitCode = 1; }
}

// Monday 14 Dec 2026, 10:05 in Bangkok (03:05 UTC).
const MON_1005 = Date.parse('2026-12-14T03:05:00Z');
const MIN = 60000, HOUR = 3600000;

function fresh() { return E.emptyState(); }
function call(state, action, p, now) { return E.handle(state, action, p || {}, now || MON_1005); }
function hold(state, extra, now) {
  return call(state, 'hold', Object.assign({ date: '2026-12-14', hour: 16, court: 1, name: 'Ploy', phone: '081-234-5678' }, extra), now);
}
const PIN = { pin: '1234' };

console.log('Booking engine');

test('Bangkok time and opening hours', () => {
  assert.deepEqual(E.bkk(MON_1005), { date: '2026-12-14', hour: 10, minute: 5 });
  assert.equal(E.weekday('2026-12-14'), 1);
  assert.deepEqual(E.hoursFor(E.defaultSettings(), '2026-12-14'), [9, 10, 11, 12, 13, 14, 15, 16, 17]); // Mon 9–18
  assert.equal(E.hoursFor(E.defaultSettings(), '2026-12-18').slice(-1)[0], 21);                      // Fri 9–22
  assert.equal(E.slotStartMs('2026-12-14', 16), Date.parse('2026-12-14T09:00:00Z'));
});

test('availability hides past hours and shows free courts', () => {
  const r = call(fresh(), 'info').response;
  assert.equal(r.days.length, 7);
  assert.equal(r.days[0].hours[0].hour, 11); // 10:00 has started at 10:05
  assert.deepEqual(r.days[0].hours[0].free, [1, 2]);
  assert.equal(r.settings.pin, undefined, 'PIN must not be public');
});

test('phone numbers are normalised and checked', () => {
  assert.equal(E.normalizePhone('081-234-5678'), '0812345678');
  assert.equal(E.normalizePhone('+66 81 234 5678'), '0812345678');
  assert.equal(E.normalizePhone('12345'), '');
  assert.equal(hold(fresh(), { phone: '123' }).response.error, 'bad_phone');
  assert.equal(hold(fresh(), { name: ' ' }).response.error, 'need_name');
});

test('hold → paid → confirm, and the court is taken meanwhile', () => {
  const s = fresh();
  const h = hold(s);
  assert.equal(h.response.ok, true);
  const b = h.response.booking;
  assert.equal(b.status, 'hold');
  assert.equal(b.phone, '081-xxx-5678');
  assert.equal(b.holdUntil, MON_1005 + 15 * MIN);
  assert.equal(hold(s, { phone: '0899999999' }).response.error, 'taken');
  const free16 = call(s, 'info').response.days[0].hours.find(x => x.hour === 16).free;
  assert.deepEqual(free16, [2]);

  const paid = call(s, 'paid', { id: b.id, slip: 'data:image/jpeg;base64,xx' }, MON_1005 + 5 * MIN);
  assert.equal(paid.response.booking.status, 'pending');
  assert.deepEqual(paid.effects, [{ type: 'notify', id: b.id }]);

  const conf = call(s, 'confirm', Object.assign({ id: b.id }, PIN));
  assert.equal(conf.response.booking.status, 'confirmed');
  assert.deepEqual(conf.effects, [{ type: 'calendar', id: b.id }]);
});

test('rejects closed, past and too-far slots', () => {
  assert.equal(hold(fresh(), { hour: 19 }).response.error, 'closed');          // Monday closes at 18
  assert.equal(hold(fresh(), { hour: 10 }).response.error, 'past');
  assert.equal(hold(fresh(), { date: '2026-12-21' }).response.error, 'too_far'); // 8th day
  assert.equal(hold(fresh(), { court: 3 }).response.error, 'bad_slot');
  assert.equal(hold(fresh(), { date: '2026-12-18', hour: 21 }).response.ok, true); // Friday evening
});

test('an unpaid hold expires and frees the court', () => {
  const s = fresh();
  const b = hold(s).response.booking;
  const later = MON_1005 + 16 * MIN;
  const info = call(s, 'info', {}, later);
  assert.equal(info.changed, true);
  assert.deepEqual(info.response.days[0].hours.find(x => x.hour === 16).free, [1, 2]);
  assert.equal(E.findBooking(s, b.id).status, 'expired');
  // Still free, so "I've paid" after the timer still works…
  assert.equal(call(s, 'paid', { id: b.id }, later).response.booking.status, 'pending');
});

test('…but not if someone else took the court', () => {
  const s = fresh();
  const b = hold(s).response.booking;
  const later = MON_1005 + 16 * MIN;
  assert.equal(hold(s, { phone: '0899999999', name: 'Mint' }, later).response.ok, true);
  assert.equal(call(s, 'paid', { id: b.id }, later).response.error, 'expired');
});

test('no-show turns the deposit into credit, which pays the next booking', () => {
  const s = fresh();
  const b = hold(s).response.booking;
  call(s, 'paid', { id: b.id });
  call(s, 'confirm', Object.assign({ id: b.id }, PIN));
  const ns = call(s, 'noshow', Object.assign({ id: b.id }, PIN));
  assert.equal(ns.response.booking.status, 'noshow');
  assert.equal(call(s, 'credit', { phone: '0812345678' }).response.credit, 100);

  const next = hold(s, { hour: 17 });
  assert.equal(next.response.booking.status, 'confirmed');
  assert.equal(next.response.booking.payment, 'credit');
  assert.equal(next.response.credit, 0);
  assert.deepEqual(next.effects, [{ type: 'calendar', id: next.response.booking.id }]);
  assert.deepEqual(s.credits.map(c => [c.reason, c.amount]), [['noshow', 100], ['used', -100]]);
});

test('rain frees the court and gives credit; undo takes it back', () => {
  const s = fresh();
  const b = hold(s).response.booking;
  call(s, 'confirm', Object.assign({ id: b.id }, PIN)); // owner can confirm a hold directly
  call(s, 'rain', Object.assign({ id: b.id }, PIN));
  assert.equal(E.balanceOf(s, '0812345678'), 100);
  assert.deepEqual(call(s, 'info').response.days[0].hours.find(x => x.hour === 16).free, [1, 2]);
  assert.equal(call(s, 'undo', Object.assign({ id: b.id }, PIN)).response.booking.status, 'confirmed');
  assert.equal(E.balanceOf(s, '0812345678'), 0);
});

test('undo is refused once the credit was spent', () => {
  const s = fresh();
  const b = hold(s).response.booking;
  call(s, 'confirm', Object.assign({ id: b.id }, PIN));
  call(s, 'noshow', Object.assign({ id: b.id }, PIN));
  hold(s, { hour: 17 }); // uses the credit
  assert.equal(call(s, 'undo', Object.assign({ id: b.id }, PIN)).response.error, 'credit_used');
});

test('player can cancel a hold but not after saying they paid', () => {
  const s = fresh();
  const a = hold(s).response.booking;
  assert.equal(call(s, 'cancel', { id: a.id }).response.booking.status, 'cancelled');
  const b = hold(s, { court: 2 }).response.booking;
  call(s, 'paid', { id: b.id });
  assert.equal(call(s, 'cancel', { id: b.id }).response.error, 'ask_owner');
});

test('owner: reject, cancel with credit, block and unblock', () => {
  const s = fresh();
  const a = hold(s).response.booking;
  call(s, 'paid', { id: a.id });
  assert.equal(call(s, 'reject', Object.assign({ id: a.id }, PIN)).response.booking.status, 'rejected');
  assert.equal(E.balanceOf(s, '0812345678'), 0);

  const b = hold(s).response.booking;
  call(s, 'confirm', Object.assign({ id: b.id }, PIN));
  call(s, 'ownerCancel', Object.assign({ id: b.id, credit: true }, PIN));
  assert.equal(E.balanceOf(s, '0812345678'), 100);

  const bl = call(s, 'block', Object.assign({ date: '2026-12-14', hour: 12, court: 0, note: 'Coaching' }, PIN));
  assert.equal(bl.response.blocked, 2);
  assert.deepEqual(call(s, 'info').response.days[0].hours.find(x => x.hour === 12).free, []);
  assert.equal(hold(s, { hour: 12 }).response.error, 'taken');
  const blockId = s.bookings.find(x => x.status === 'blocked').id;
  call(s, 'unblock', Object.assign({ id: blockId }, PIN));
  assert.deepEqual(call(s, 'info').response.days[0].hours.find(x => x.hour === 12).free, [1]);
});

test('owner actions need the PIN, and 5 wrong PINs lock for 10 minutes', () => {
  const s = fresh();
  assert.equal(call(s, 'owner', {}).response.error, 'wrong_pin');
  for (let i = 0; i < 3; i++) call(s, 'login', { pin: '0000' }); // 4 wrong in total
  assert.equal(call(s, 'login', PIN).response.ok, true); // resets the count
  for (let i = 0; i < 5; i++) call(s, 'login', { pin: '0000' });
  assert.equal(call(s, 'login', PIN).response.error, 'locked');
  assert.equal(call(s, 'login', PIN, MON_1005 + 11 * MIN).response.ok, true);
});

test('settings are checked and saved; new PIN works', () => {
  const s = fresh();
  assert.equal(call(s, 'settings', Object.assign({ settings: { promptpay: '12345' } }, PIN)).response.error, 'bad_settings');
  const r = call(s, 'settings', Object.assign({ settings: { promptpay: '081-234-5678', deposit: '150', courts: 3, newPin: '9876' } }, PIN));
  assert.equal(r.response.ok, true);
  assert.equal(s.settings.promptpay, '0812345678');
  assert.equal(s.settings.deposit, 150);
  assert.equal(call(s, 'login', PIN).response.error, 'wrong_pin');
  assert.equal(call(s, 'login', { pin: '9876' }).response.ok, true);
  assert.equal(hold(s, { court: 3 }).response.booking.deposit, 150);
});

test('manual credit cannot go below zero', () => {
  const s = fresh();
  assert.equal(call(s, 'adjust', Object.assign({ phone: '0812345678', amount: -50 }, PIN)).response.error, 'bad_amount');
  assert.equal(call(s, 'adjust', Object.assign({ phone: '0812345678', name: 'Ploy', amount: 200 }, PIN)).response.credit, 200);
});

test('slip check: a correct slip confirms at once, wrong ones go to the owner', () => {
  const s = fresh();
  call(s, 'settings', Object.assign({ settings: { promptpay: '0812345678' } }, PIN));
  const slip = 'data:image/png;base64,xx';
  const good = (extra) => Object.assign({ read: true, transRef: 'REF1', amount: 100, receiver: 'xxx-xxx-5678', paidAt: MON_1005 + MIN }, extra);
  const pay = (court, check, slipImg) => {
    const b = hold(s, { court, hour: 15 + court }).response.booking;
    return call(s, 'paid', { id: b.id, slip: slipImg === undefined ? slip : slipImg, check }, MON_1005 + 2 * MIN);
  };

  const ok = pay(1, good());
  assert.equal(ok.response.booking.status, 'confirmed');
  assert.equal(ok.response.booking.check, 'ok');
  assert.deepEqual(ok.effects.map(e => e.type), ['calendar'], 'no e-mail to the owner when it checks out');
  assert.equal(E.findBooking(s, ok.response.booking.id).confirmedBy, 'auto');

  const cases = [
    [good({ transRef: 'REF1' }), 'duplicate'],
    [good({ transRef: 'R2', amount: 50 }), 'wrong_amount'],
    [good({ transRef: 'R3', receiver: 'xxx-xxx-9999' }), 'wrong_receiver'],
    [good({ transRef: 'R4', paidAt: MON_1005 - 60 * MIN }), 'old_slip'],
    [{ read: false, reason: 'unreadable' }, 'unreadable'],
    [undefined, 'unreadable'],
  ];
  for (const [check, why] of cases) {
    const r = pay(2, check);
    assert.equal(r.response.booking.status, 'pending', why);
    assert.equal(r.response.booking.check, why);
    assert.deepEqual(r.effects.map(e => e.type), ['notify'], why);
    call(s, 'reject', Object.assign({ id: r.response.booking.id }, PIN)); // free the court for the next case
  }
  const noSlip = pay(2, good({ transRef: 'R5' }), '');
  assert.equal(noSlip.response.booking.check, 'no_slip');
});

test('slip check needs the owner\'s PromptPay number', () => {
  const s = fresh();
  s.settings.promptpay = '';
  const b = hold(s).response.booking;
  const r = call(s, 'paid', { id: b.id, slip: 'x', check: { read: true, transRef: 'A', amount: 100, receiver: '5678' } });
  assert.equal(r.response.booking.check, 'no_promptpay');
});

test('Apps Script copy of the engine is identical', () => {
  const a = fs.readFileSync(path.join(__dirname, '../assets/app/engine.js'), 'utf8');
  const b = fs.readFileSync(path.join(__dirname, '../google-apps-script/booking/Engine.gs'), 'utf8');
  assert.equal(a, b, 'Run: cp assets/app/engine.js google-apps-script/booking/Engine.gs');
});

console.log('PromptPay');

test('payload for a mobile number with an amount', () => {
  assert.equal(PP.payload('0812345678', 100),
    '00020101021229370016A000000677010111011300668123456785802TH53037645406100.006304BB8A');
});
test('ID checks and masking', () => {
  assert.equal(PP.isValidId('081-234-5678'), true);
  assert.equal(PP.isValidId('1234567890123'), true);
  assert.equal(PP.isValidId('12345'), false);
  assert.equal(PP.mask('0812345678'), 'xxx-xxx-5678');
});

console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
