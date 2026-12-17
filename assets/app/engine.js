// CourtPilot booking engine.
//
// All booking rules live here, in one place, and the same file runs in two places:
//   • in the browser (test mode, no setup):  assets/app/api.js keeps the data in localStorage
//   • in Google Apps Script (live mode):     google-apps-script/booking/Engine.gs is a copy of this file
//
// The engine works on a plain "state" object and never touches storage, the network or a calendar.
// handle() returns what to answer, whether the state changed, and "effects" (calendar, e-mail)
// for the caller to carry out.
//
// Times are Bangkok time (UTC+7, no daylight saving). Dates are 'YYYY-MM-DD' text, hours are 0–23.

var CourtEngine = (function () {
  var TZ_OFFSET_MS = 7 * 3600 * 1000;
  var MAX_PIN_FAILS = 5;
  var PIN_LOCK_MS = 10 * 60 * 1000;

  // Owner A's court: 2 courts, ฿400/hour, open Mon–Thu 9–18 and Fri–Sun 9–22.
  // hours[weekday] = [open, close], weekday 0 = Sunday. close <= open means closed that day.
  function defaultSettings() {
    return {
      courtName: "Owner A's Court",
      courts: 2,
      price: 400,
      deposit: 100,
      promptpay: '0955501881', // default PromptPay number (the owner can change it in Settings)
      holdMinutes: 15,
      daysAhead: 7,
      hours: [[9, 22], [9, 18], [9, 18], [9, 18], [9, 18], [9, 22], [9, 22]],
      pin: '1234',
    };
  }

  function emptyState() {
    return { settings: defaultSettings(), bookings: [], credits: [], meta: { pinFails: 0, pinLockUntil: 0 } };
  }

  // ---------- small helpers ----------

  function bkk(nowMs) {
    var d = new Date(nowMs + TZ_OFFSET_MS);
    return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
  }
  function addDays(date, n) {
    var d = new Date(date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function weekday(date) { return new Date(date + 'T00:00:00Z').getUTCDay(); }
  // The moment a slot starts, as epoch ms (for Google Calendar).
  function slotStartMs(date, hour) { return Date.parse(date + 'T00:00:00Z') + hour * 3600 * 1000 - TZ_OFFSET_MS; }

  function randomId(len, alphabet) {
    alphabet = alphabet || 'abcdefghijkmnopqrstuvwxyz23456789';
    var s = '';
    for (var i = 0; i < len; i++) s += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    return s;
  }
  function newCode() { return randomId(6, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'); }

  // Thai phone numbers: keep digits, turn +66 / 66 into a leading 0.
  function normalizePhone(p) {
    var s = String(p == null ? '' : p).replace(/\D/g, '');
    if (s.indexOf('66') === 0 && s.length === 11) s = '0' + s.slice(2);
    return /^0\d{8,9}$/.test(s) ? s : '';
  }
  function maskPhone(p) { return p ? p.slice(0, 3) + '-xxx-' + p.slice(-4) : ''; }
  function cleanText(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 60); }
  function toInt(v) { var n = Number(v); return isFinite(n) ? Math.round(n) : NaN; }

  function hoursFor(settings, date) {
    var oc = settings.hours[weekday(date)] || [0, 0];
    var open = toInt(oc[0]), close = toInt(oc[1]);
    if (!(close > open)) return [];
    var out = [];
    for (var h = open; h < close; h++) out.push(h);
    return out;
  }

  // Statuses that take a court for that hour.
  var OCCUPYING = { hold: 1, pending: 1, confirmed: 1, noshow: 1, blocked: 1 };

  function findBooking(state, id) {
    for (var i = 0; i < state.bookings.length; i++) if (state.bookings[i].id === id) return state.bookings[i];
    return null;
  }
  function occupant(state, date, hour, court, ignoreId) {
    for (var i = 0; i < state.bookings.length; i++) {
      var b = state.bookings[i];
      if (b.id !== ignoreId && OCCUPYING[b.status] && b.date === date && Number(b.hour) === Number(hour) && Number(b.court) === Number(court)) return b;
    }
    return null;
  }
  function balanceOf(state, phone) {
    var sum = 0;
    for (var i = 0; i < state.credits.length; i++) if (state.credits[i].phone === phone) sum += Number(state.credits[i].amount) || 0;
    return sum;
  }
  function addCredit(state, b, amount, reason, nowMs, note) {
    state.credits.push({
      id: randomId(10), at: new Date(nowMs).toISOString(), phone: b.phone, name: b.name,
      amount: amount, reason: reason, bookingId: b.id || '', note: note || '',
    });
  }
  // A booking is "in the window" if its day is between today and the last bookable day.
  function lastDay(state, today) { return addDays(today, Math.max(1, toInt(state.settings.daysAhead) || 7) - 1); }
  function isPast(date, hour, now) { return date < now.date || (date === now.date && hour <= now.hour); }

  // Holds that ran out become 'expired', which frees the court again.
  function expireHolds(state, nowMs) {
    var changed = false;
    for (var i = 0; i < state.bookings.length; i++) {
      var b = state.bookings[i];
      if (b.status === 'hold' && Number(b.holdUntil) < nowMs) { b.status = 'expired'; b.updatedAt = new Date(nowMs).toISOString(); changed = true; }
    }
    return changed;
  }

  // Decides whether a slip proves the deposit was paid. Returns 'ok' or the reason it doesn't.
  //   check = { read: true, transRef, amount, receiver, paidAt (epoch ms) }   from the slip reader
  //         = { read: false, reason }                                         if it couldn't read the slip
  var SLIP_GRACE_MS = 10 * 60 * 1000; // a slip may be up to 10 minutes older than the booking (clock differences)
  function judgeSlip(state, b, chk) {
    if (!b.slip) return 'no_slip';
    if (!chk || !chk.read) return (chk && chk.reason) || 'unreadable';
    var mine = String(state.settings.promptpay || '').replace(/\D/g, '');
    if (!mine) return 'no_promptpay';
    var to = String(chk.receiver || '').replace(/\D/g, '');
    // Bank slips show only part of the receiver's number, so compare the last 4 digits.
    if (to.length < 4 || to.slice(-4) !== mine.slice(-4)) return 'wrong_receiver';
    if (!(Number(chk.amount) >= Number(b.deposit))) return 'wrong_amount';
    if (!chk.transRef) return 'unreadable';
    for (var i = 0; i < state.bookings.length; i++) {
      var o = state.bookings[i];
      if (o.id !== b.id && o.slipRef === String(chk.transRef) && o.status !== 'rejected') return 'duplicate';
    }
    var created = Date.parse(b.createdAt);
    if (Number(chk.paidAt) && created && Number(chk.paidAt) < created - SLIP_GRACE_MS) return 'old_slip';
    return 'ok';
  }

  function publicSettings(s) {
    return {
      courtName: s.courtName, courts: s.courts, price: s.price, deposit: s.deposit,
      promptpay: s.promptpay, holdMinutes: s.holdMinutes, daysAhead: s.daysAhead, hours: s.hours,
    };
  }

  // What a player may see about a booking (no full phone number).
  function playerView(state, b) {
    return {
      id: b.id, code: b.code, date: b.date, hour: Number(b.hour), court: Number(b.court), name: b.name,
      phone: maskPhone(b.phone), status: b.status, payment: b.payment, deposit: Number(b.deposit),
      price: Number(state.settings.price), holdUntil: Number(b.holdUntil) || 0, hasSlip: !!b.slip,
      check: b.check || '', slipAmount: Number(b.slipAmount) || 0,
    };
  }

  function availability(state, nowMs) {
    var now = bkk(nowMs);
    var s = state.settings;
    var days = [];
    for (var d = 0; d < (toInt(s.daysAhead) || 7); d++) {
      var date = addDays(now.date, d);
      var hours = [];
      var list = hoursFor(s, date);
      for (var i = 0; i < list.length; i++) {
        var h = list[i];
        if (isPast(date, h, now)) continue;
        var free = [];
        for (var c = 1; c <= toInt(s.courts); c++) if (!occupant(state, date, h, c)) free.push(c);
        hours.push({ hour: h, free: free });
      }
      days.push({ date: date, weekday: weekday(date), open: list.length > 0, hours: hours });
    }
    return days;
  }

  function fail(code, extra) {
    var r = { ok: false, error: code };
    if (extra) for (var k in extra) r[k] = extra[k];
    return { response: r, changed: false, effects: [] };
  }

  // Check a requested slot: inside opening hours, inside the booking window, not in the past.
  function checkSlot(state, date, hour, now) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(hour)) return 'bad_slot';
    if (hoursFor(state.settings, date).indexOf(hour) < 0) return 'closed';
    if (isPast(date, hour, now)) return 'past';
    if (date > lastDay(state, now.date)) return 'too_far';
    return '';
  }

  // ---------- the actions ----------

  var OWNER_ACTIONS = {
    login: 1, owner: 1, confirm: 1, reject: 1, noshow: 1, rain: 1, ownerCancel: 1, undo: 1,
    block: 1, unblock: 1, adjust: 1, settings: 1,
  };

  function handle(state, action, p, nowMs) {
    p = p || {};
    var changed = expireHolds(state, nowMs);
    var out = run(state, action, p, nowMs);
    out.changed = out.changed || changed;
    return out;
  }

  function run(state, action, p, nowMs) {
    var now = bkk(nowMs);
    var iso = new Date(nowMs).toISOString();
    var s = state.settings;
    var effects = [];
    var b;
    var metaChanged = false;

    if (OWNER_ACTIONS[action]) {
      var meta = state.meta || (state.meta = { pinFails: 0, pinLockUntil: 0 });
      if (Number(meta.pinLockUntil) > nowMs) return fail('locked', { until: Number(meta.pinLockUntil) });
      if (String(p.pin || '') !== String(s.pin)) {
        meta.pinFails = (Number(meta.pinFails) || 0) + 1;
        if (meta.pinFails >= MAX_PIN_FAILS) { meta.pinFails = 0; meta.pinLockUntil = nowMs + PIN_LOCK_MS; }
        var r = fail('wrong_pin'); r.changed = true; return r;
      }
      if (meta.pinFails) { meta.pinFails = 0; metaChanged = true; }
    }

    function ok(data, didChange) {
      var r = { ok: true };
      if (data) for (var k in data) r[k] = data[k];
      return { response: r, changed: !!didChange || metaChanged, effects: effects };
    }
    function ownerBooking() {
      var x = findBooking(state, String(p.id || ''));
      return x && x.status !== 'blocked' ? x : null;
    }
    function touch(x, status) { x.status = status; x.updatedAt = iso; }

    switch (action) {
      // ----- player -----
      case 'info':
        return ok({ settings: publicSettings(s), days: availability(state, nowMs), now: now });

      case 'hold': {
        var date = String(p.date || ''), hour = toInt(p.hour), court = toInt(p.court);
        var name = cleanText(p.name, 40), phone = normalizePhone(p.phone);
        if (!name) return fail('need_name');
        if (!phone) return fail('bad_phone');
        var slotErr = checkSlot(state, date, hour, now);
        if (slotErr) return fail(slotErr);
        if (!(court >= 1 && court <= toInt(s.courts))) return fail('bad_slot');
        if (occupant(state, date, hour, court)) return fail('taken');

        var deposit = toInt(s.deposit) || 0;
        b = {
          id: randomId(12), code: newCode(), date: date, hour: hour, court: court, name: name, phone: phone,
          status: 'hold', payment: 'promptpay', deposit: deposit, slip: '', createdAt: iso, updatedAt: iso,
          holdUntil: nowMs + (toInt(s.holdMinutes) || 15) * 60000, paidAt: '', confirmedAt: '', calendarId: '', note: '',
          check: '', slipRef: '', slipAmount: 0, confirmedBy: '',
        };
        // Credit from an earlier no-show or rain-out pays the deposit, so no transfer is needed.
        if (deposit === 0 || balanceOf(state, phone) >= deposit) {
          b.status = 'confirmed'; b.confirmedAt = iso; b.holdUntil = 0; b.confirmedBy = 'credit';
          b.payment = deposit === 0 ? 'none' : 'credit';
          if (deposit > 0) addCredit(state, b, -deposit, 'used', nowMs);
          effects.push({ type: 'calendar', id: b.id });
        }
        state.bookings.push(b);
        return ok({ booking: playerView(state, b), credit: balanceOf(state, phone) }, true);
      }

      case 'paid': {
        b = findBooking(state, String(p.id || ''));
        if (!b || b.status === 'blocked') return fail('not_found');
        if (b.status === 'pending' || b.status === 'confirmed') return ok({ booking: playerView(state, b) });
        if (b.status === 'expired') {
          // Ran out of time: fine if nobody else took the court meanwhile.
          if (occupant(state, b.date, b.hour, b.court, b.id) || isPast(b.date, b.hour, now)) return fail('expired');
        } else if (b.status !== 'hold') return fail('not_open');
        touch(b, 'pending');
        b.paidAt = iso; b.holdUntil = 0;
        if (p.slip) b.slip = String(p.slip);
        // p.check is the slip reader's result, added by the host (api.js or Code.gs), never by the player.
        var chk = p.check || null;
        b.slipRef = chk && chk.read ? String(chk.transRef || '') : '';
        b.slipAmount = chk && chk.read ? Number(chk.amount) || 0 : 0;
        b.check = judgeSlip(state, b, chk);
        if (b.check === 'ok') {
          // Slip checks out: confirmed straight away, no owner step.
          touch(b, 'confirmed'); b.confirmedAt = iso; b.confirmedBy = 'auto';
          effects.push({ type: 'calendar', id: b.id });
        } else {
          effects.push({ type: 'notify', id: b.id }); // the owner checks this one by hand
        }
        return ok({ booking: playerView(state, b) }, true);
      }

      case 'cancel': {
        b = findBooking(state, String(p.id || ''));
        if (!b || b.status === 'blocked') return fail('not_found');
        if (b.status === 'cancelled' || b.status === 'expired') return ok({ booking: playerView(state, b) });
        if (b.status !== 'hold') return fail('ask_owner'); // money may have moved: the owner decides
        touch(b, 'cancelled');
        return ok({ booking: playerView(state, b) }, true);
      }

      case 'booking': {
        b = findBooking(state, String(p.id || ''));
        if (!b || b.status === 'blocked') return fail('not_found');
        return ok({ booking: playerView(state, b), credit: balanceOf(state, b.phone) });
      }

      case 'credit': {
        var ph = normalizePhone(p.phone);
        if (!ph) return fail('bad_phone');
        return ok({ credit: balanceOf(state, ph) });
      }

      // ----- owner (PIN checked above) -----
      case 'login':
        return ok({});

      case 'owner': {
        var balances = {};
        for (var i = 0; i < state.credits.length; i++) {
          var e = state.credits[i];
          var acc = balances[e.phone] || (balances[e.phone] = { phone: e.phone, name: e.name, balance: 0 });
          acc.balance += Number(e.amount) || 0;
          acc.name = e.name || acc.name;
        }
        var list = [];
        for (var k in balances) list.push(balances[k]);
        var ownerSettings = publicSettings(s);
        return ok({
          settings: ownerSettings, now: now, today: now.date, lastDay: lastDay(state, now.date),
          bookings: state.bookings.slice(), credits: state.credits.slice(), balances: list,
        });
      }

      case 'confirm':
        b = ownerBooking();
        if (!b) return fail('not_found');
        if (b.status !== 'pending' && b.status !== 'hold') return fail('not_open');
        touch(b, 'confirmed'); b.confirmedAt = iso; b.holdUntil = 0; b.confirmedBy = 'owner';
        effects.push({ type: 'calendar', id: b.id });
        return ok({ booking: b }, true);

      case 'reject': // "payment not received": frees the court
        b = ownerBooking();
        if (!b) return fail('not_found');
        if (b.status !== 'pending' && b.status !== 'hold') return fail('not_open');
        touch(b, 'rejected');
        effects.push({ type: 'calendar', id: b.id });
        return ok({ booking: b }, true);

      case 'noshow':
      case 'rain':
        // The deposit stays with the owner and becomes credit for the player's next booking.
        b = ownerBooking();
        if (!b) return fail('not_found');
        if (b.status !== 'confirmed') return fail('not_open');
        touch(b, action);
        if (Number(b.deposit) > 0) addCredit(state, b, Number(b.deposit), action, nowMs);
        effects.push({ type: 'calendar', id: b.id });
        return ok({ booking: b }, true);

      case 'undo': // undo a no-show or rain mark made by mistake
        b = ownerBooking();
        if (!b) return fail('not_found');
        if (b.status !== 'noshow' && b.status !== 'rain') return fail('not_open');
        if (b.status === 'rain' && occupant(state, b.date, b.hour, b.court, b.id)) return fail('taken');
        if (Number(b.deposit) > 0) {
          if (balanceOf(state, b.phone) < Number(b.deposit)) return fail('credit_used');
          addCredit(state, b, -Number(b.deposit), 'undo', nowMs);
        }
        touch(b, 'confirmed');
        effects.push({ type: 'calendar', id: b.id });
        return ok({ booking: b }, true);

      case 'ownerCancel': // owner cancels a confirmed booking; p.credit = give the deposit back as credit
        b = ownerBooking();
        if (!b) return fail('not_found');
        if (b.status !== 'confirmed' && b.status !== 'pending') return fail('not_open');
        touch(b, 'cancelled');
        if (p.credit && Number(b.deposit) > 0) addCredit(state, b, Number(b.deposit), 'cancelled', nowMs);
        effects.push({ type: 'calendar', id: b.id });
        return ok({ booking: b }, true);

      case 'block': { // walk-ins, coaching, private events. court 0 = every court.
        var bd = String(p.date || ''), bh = toInt(p.hour), bc = toInt(p.court) || 0;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(bd) || hoursFor(s, bd).indexOf(bh) < 0) return fail('closed');
        var made = [];
        for (var c = 1; c <= toInt(s.courts); c++) {
          if (bc && c !== bc) continue;
          if (occupant(state, bd, bh, c)) continue;
          var x = {
            id: randomId(12), code: '', date: bd, hour: bh, court: c, name: cleanText(p.note, 40) || 'Blocked', phone: '',
            status: 'blocked', payment: '', deposit: 0, slip: '', createdAt: iso, updatedAt: iso,
            holdUntil: 0, paidAt: '', confirmedAt: '', calendarId: '', note: '',
            check: '', slipRef: '', slipAmount: 0, confirmedBy: '',
          };
          state.bookings.push(x); made.push(x);
        }
        if (!made.length) return fail('taken');
        return ok({ blocked: made.length }, true);
      }

      case 'unblock':
        b = findBooking(state, String(p.id || ''));
        if (!b || b.status !== 'blocked') return fail('not_found');
        touch(b, 'cancelled');
        return ok({}, true);

      case 'adjust': { // add or remove credit by hand
        var aph = normalizePhone(p.phone), amt = toInt(p.amount);
        if (!aph) return fail('bad_phone');
        if (!amt) return fail('bad_amount');
        if (balanceOf(state, aph) + amt < 0) return fail('bad_amount');
        addCredit(state, { phone: aph, name: cleanText(p.name, 40), id: '' }, amt, 'manual', nowMs, cleanText(p.note, 80));
        return ok({ credit: balanceOf(state, aph) }, true);
      }

      case 'settings': {
        var n = p.settings || {};
        var next = {};
        for (var key in s) next[key] = s[key];
        if (n.courtName != null) next.courtName = cleanText(n.courtName, 60) || s.courtName;
        var courts = toInt(n.courts), price = toInt(n.price), dep = toInt(n.deposit), hold = toInt(n.holdMinutes), ahead = toInt(n.daysAhead);
        if (n.courts != null) { if (!(courts >= 1 && courts <= 12)) return fail('bad_settings', { field: 'courts' }); next.courts = courts; }
        if (n.price != null) { if (!(price >= 0 && price <= 10000)) return fail('bad_settings', { field: 'price' }); next.price = price; }
        if (n.deposit != null) { if (!(dep >= 0 && dep <= 10000)) return fail('bad_settings', { field: 'deposit' }); next.deposit = dep; }
        if (n.holdMinutes != null) { if (!(hold >= 5 && hold <= 120)) return fail('bad_settings', { field: 'holdMinutes' }); next.holdMinutes = hold; }
        if (n.daysAhead != null) { if (!(ahead >= 1 && ahead <= 60)) return fail('bad_settings', { field: 'daysAhead' }); next.daysAhead = ahead; }
        if (n.promptpay != null) {
          var pp = String(n.promptpay).replace(/\D/g, '');
          if (pp && !/^(0\d{9}|\d{13}|\d{15})$/.test(pp)) return fail('bad_settings', { field: 'promptpay' });
          next.promptpay = pp;
        }
        if (n.hours != null) {
          if (!(n.hours instanceof Array) || n.hours.length !== 7) return fail('bad_settings', { field: 'hours' });
          var hrs = [];
          for (var w = 0; w < 7; w++) {
            var o = toInt(n.hours[w] && n.hours[w][0]), cl = toInt(n.hours[w] && n.hours[w][1]);
            if (isNaN(o) || isNaN(cl) || o < 0 || o > 24 || cl < 0 || cl > 24) return fail('bad_settings', { field: 'hours' });
            hrs.push([o, cl]);
          }
          next.hours = hrs;
        }
        if (n.newPin != null && n.newPin !== '') {
          if (!/^\d{4,8}$/.test(String(n.newPin))) return fail('bad_settings', { field: 'pin' });
          next.pin = String(n.newPin);
        }
        state.settings = next;
        return ok({ settings: publicSettings(next) }, true);
      }
    }
    return fail('unknown_action');
  }

  return {
    defaultSettings: defaultSettings, emptyState: emptyState, handle: handle,
    bkk: bkk, addDays: addDays, weekday: weekday, slotStartMs: slotStartMs,
    normalizePhone: normalizePhone, hoursFor: hoursFor, balanceOf: balanceOf, findBooking: findBooking,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CourtEngine;
