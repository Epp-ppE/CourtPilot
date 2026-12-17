// CourtPilot API: one call for every page, whichever mode the app runs in.
//
//   Live mode: assets/config.js has BOOKING_API_URL (a Google Apps Script web app).
//              Bookings and credits live in the owner's Google Sheet, confirmed bookings
//              go into the owner's Google Calendar.
//   Test mode: BOOKING_API_URL is empty. The same engine runs in this browser and keeps
//              the data in localStorage, so you can try both sides with no setup.
//
// A live site can still be opened in test mode, for presenting with the demo slips:
// add ?mode=test to any app page. The choice is kept in this browser until ?mode=live.
//
// Api.call(action, params) → Promise of { ok: true, … } or { ok: false, error: 'code' }

var Api = (function () {
  var STATE_KEY = 'courtpilot_app_state';
  var MODE_KEY = 'courtpilot_mode';
  var url = ((window.COURTPILOT_CONFIG || {}).BOOKING_API_URL || '').trim();
  var asked = (location.search.match(/[?&]mode=(test|live)\b/) || [])[1];
  try {
    if (asked === 'test') localStorage.setItem(MODE_KEY, 'test');
    if (asked === 'live') localStorage.removeItem(MODE_KEY);
  } catch (e) { /* storage blocked: use the URL alone */ }
  var forcedTest = asked === 'test' || (asked !== 'live' && (function () {
    try { return localStorage.getItem(MODE_KEY) === 'test'; } catch (e) { return false; }
  })());
  var mode = url && !forcedTest ? 'live' : 'test';
  // true when a live backend is set up but this browser chose test mode
  var canGoLive = !!url && mode === 'test';

  function loadLocal() {
    try {
      var s = JSON.parse(localStorage.getItem(STATE_KEY));
      if (s && s.settings && s.bookings && s.credits) {
        // Saved before there was a default PromptPay number: use the default.
        if (!s.settings.promptpay) s.settings.promptpay = CourtEngine.emptyState().settings.promptpay;
        return s;
      }
    } catch (e) { /* fall through to a fresh state */ }
    return CourtEngine.emptyState();
  }
  function saveLocal(state) {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; } // storage full (large slip photos)
  }

  // Test mode only: the answer a slip service would give for a correct slip for this booking.
  function anyPhotoPasses(state, id) {
    var deposit = 0;
    for (var i = 0; i < state.bookings.length; i++) {
      if (state.bookings[i].id === String(id || '')) deposit = Number(state.bookings[i].deposit) || 0;
    }
    var ref = 'PHOTO';
    for (var j = 0; j < 16; j++) ref += '0123456789ABCDEF'.charAt(Math.floor(Math.random() * 16));
    return { read: true, transRef: ref, amount: deposit, receiver: String(state.settings.promptpay || ''), paidAt: Date.now() };
  }

  function call(action, params) {
    params = params || {};
    var slipInfo = params.slipInfo;
    delete params.slipInfo;
    delete params.check; // only the host decides what the slip reader said
    if (mode === 'test') {
      var state = loadLocal();
      if (action === 'paid' && params.slip) {
        // Mock slip reader (assets/app/slipcheck.js): reads the test slips and judges them as a real service would.
        params.check = typeof SlipCheck !== 'undefined' ? SlipCheck.read(slipInfo) : { read: false, reason: 'unreadable' };
        // Any other photo (a real bank slip) counts as a correct slip in test mode, so a player sees the
        // planned flow: upload, then booked in seconds. Nothing is checked: confirm the money in your bank app.
        if (!params.check.read) params.check = anyPhotoPasses(state, params.id);
      }
      var out = CourtEngine.handle(state, action, params, Date.now());
      if (out.changed && !saveLocal(state)) return Promise.resolve({ ok: false, error: 'storage_full' });
      // Copy, so pages can't change the stored state by accident.
      return Promise.resolve(JSON.parse(JSON.stringify(out.response)));
    }
    var body = { action: action };
    for (var k in params) body[k] = params[k];
    // text/plain keeps this a "simple" request, which Apps Script accepts without a CORS preflight.
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'network' }; });
  }

  // Calls fn when data may have changed: at once in test mode (another tab or the other
  // side of the side-by-side view), every `seconds` in live mode.
  function onChange(fn, seconds) {
    if (mode === 'test') {
      window.addEventListener('storage', function (e) { if (e.key === STATE_KEY || e.key === null) fn(); });
    }
    var every = (seconds || (mode === 'test' ? 5 : 20)) * 1000;
    setInterval(function () { if (!document.hidden) fn(); }, every);
  }

  function resetTest() { localStorage.removeItem(STATE_KEY); }

  return { call: call, mode: mode, canGoLive: canGoLive, onChange: onChange, resetTest: resetTest };
})();
