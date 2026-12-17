// Slip check (MOCK).
//
// A real slip check sends the slip photo to a Thai slip-verification service (for example EasySlip or
// SlipOK). Every Thai bank slip has a small QR code; the service reads it, asks the bank about that
// transfer, and returns the transfer reference, the amount, who received it and when.
//
// This file pretends to be that service, so the whole flow can be tried without real money:
//   • Test slips (made by makeDemoSlip, or the files in test-slips/) carry a QR code with the
//     transfer details in it: "COURTPILOT-TEST-SLIP:" + JSON.
//   • decode(image) finds and reads that QR code in an uploaded photo, like a real service would.
//   • read(info) turns the details into the answer a real service gives.
// Any other photo can't be read by the mock. In test mode, api.js then counts it as a correct slip.
//
// The decision (right account? enough money? used before?) is NOT made here: it is in
// assets/app/engine.js (judgeSlip), the same code that runs in live mode.

var SlipCheck = (function () {
  var PREFIX = 'COURTPILOT-TEST-SLIP:';

  function ref() {
    var s = '';
    for (var i = 0; i < 16; i++) s += '0123456789ABCDEF'.charAt(Math.floor(Math.random() * 16));
    return 'TEST' + s;
  }

  // What a slip-verification service would answer. paidAt 0 = the slip has no time on it.
  function read(info) {
    if (!info || !info.transRef) return { read: false, reason: 'unreadable' };
    return { read: true, transRef: String(info.transRef), amount: Number(info.amount), receiver: String(info.receiver || ''), paidAt: Number(info.paidAt) || 0 };
  }

  // Reads the QR code on a slip image (data URL). Resolves to the slip details, or null.
  function decode(dataUrl) {
    return new Promise(function (resolve) {
      if (typeof jsQR === 'undefined') return resolve(null);
      var img = new Image();
      img.onload = function () {
        // Try the full size first, then smaller copies: small or blurry codes decode better scaled down.
        var sizes = [1, 0.6, 0.35];
        for (var i = 0; i < sizes.length; i++) {
          var w = Math.max(1, Math.round(img.width * sizes[i])), h = Math.max(1, Math.round(img.height * sizes[i]));
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          var g = c.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
          g.drawImage(img, 0, 0, w, h);
          var code = jsQR(g.getImageData(0, 0, w, h).data, w, h);
          if (code && code.data.indexOf(PREFIX) === 0) {
            try {
              var d = JSON.parse(code.data.slice(PREFIX.length));
              return resolve({ transRef: d.ref, amount: d.amount, receiver: d.to, paidAt: d.at || 0 });
            } catch (e) { return resolve(null); }
          }
        }
        resolve(null);
      };
      img.onerror = function () { resolve(null); };
      img.src = dataUrl;
    });
  }

  // Draws a test slip (PNG data URL) with a readable QR code, and returns it with its details.
  //   info = { amount, receiver (PromptPay ID), receiverName, sender, transRef?, paidAt? (0 = no time) }
  //   label = optional text printed at the bottom (used for the test-slips files)
  function makeDemoSlip(info, label) {
    var data = {
      transRef: info.transRef || ref(), amount: Number(info.amount), receiver: String(info.receiver || ''),
      paidAt: info.paidAt === 0 ? 0 : (info.paidAt || Date.now()),
    };
    var w = 360, h = 600, c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f766e'; g.fillRect(0, 0, w, 90);
    g.fillStyle = '#ffffff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    g.fillText('โอนเงินสำเร็จ', w / 2, 42);
    g.font = '15px sans-serif'; g.fillText('Transfer successful', w / 2, 68);

    g.fillStyle = '#64748b'; g.font = '14px sans-serif';
    g.fillText(data.paidAt ? new Date(data.paidAt).toLocaleString('en-GB', { timeZone: 'Asia/Bangkok' }) : 'Test slip (no time on it)', w / 2, 118);

    g.textAlign = 'left';
    function label2(y, text) { g.fillStyle = '#64748b'; g.font = '13px sans-serif'; g.fillText(text, 24, y); }
    function value(y, text, size) { g.fillStyle = '#0f172a'; g.font = 'bold ' + (size || 17) + 'px sans-serif'; g.fillText(text, 24, y); }
    var digits = data.receiver.replace(/\D/g, '');
    label2(152, 'From / จาก'); value(174, info.sender || 'Player');
    label2(208, 'To / ไปยัง'); value(230, info.receiverName || 'Court');
    g.fillStyle = '#334155'; g.font = '15px sans-serif'; g.fillText('PromptPay xxx-xxx-' + digits.slice(-4), 24, 251);
    label2(286, 'Amount / จำนวนเงิน'); value(326, '฿' + data.amount.toFixed(2), 36);
    label2(362, 'Ref / เลขที่รายการ'); value(382, data.transRef, 14);

    // A real QR code with the transfer details, like the one on real slips.
    var qr = qrcode(0, 'M');
    qr.addData(PREFIX + JSON.stringify({ ref: data.transRef, amount: data.amount, to: digits, at: data.paidAt }));
    qr.make();
    var n = qr.getModuleCount(), cell = Math.floor(150 / n), size = cell * n, qx = w - size - 24, qy = 405;
    g.fillStyle = '#ffffff'; g.fillRect(qx - 8, qy - 8, size + 16, size + 16);
    g.fillStyle = '#0f172a';
    for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) if (qr.isDark(r, col)) g.fillRect(qx + col * cell, qy + r * cell, cell, cell);

    g.fillStyle = '#e11d48'; g.font = 'bold 13px sans-serif';
    g.fillText('TEST SLIP', 24, 425);
    g.fillText('not a real transfer', 24, 443);
    if (label) {
      g.fillStyle = '#334155'; g.font = 'bold 14px sans-serif';
      var words = String(label).split(' '), line = '', y = 478;
      for (var i = 0; i < words.length; i++) {
        var next = line ? line + ' ' + words[i] : words[i];
        if (g.measureText(next).width > qx - 40 && line) { g.fillText(line, 24, y); line = words[i]; y += 19; }
        else line = next;
      }
      if (line) g.fillText(line, 24, y);
    }
    // watermark, kept away from the QR code
    g.save();
    g.translate(w / 2 - 20, 250); g.rotate(-0.45);
    g.fillStyle = 'rgba(225, 29, 72, 0.13)'; g.font = 'bold 52px sans-serif'; g.textAlign = 'center';
    g.fillText('TEST SLIP', 0, 0);
    g.restore();

    return { image: c.toDataURL('image/png'), info: data };
  }

  return { read: read, decode: decode, makeDemoSlip: makeDemoSlip, PREFIX: PREFIX };
})();
