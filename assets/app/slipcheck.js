// Slip check (MOCK).
//
// A real slip check sends the slip photo to a Thai slip-verification service (for example EasySlip or
// SlipOK). The service reads the small QR code printed on every bank slip, asks the bank about that
// transfer, and returns: the transfer reference, the amount, who received it and when.
//
// This file pretends to be that service, so the whole flow can be shown without real money:
//   • SlipCheck.makeDemoSlip(info) draws a fake bank slip and remembers what is "on" it.
//   • SlipCheck.read(slipInfo) returns what a real service would return for that slip.
// A real photo can't be read by the mock, so it is sent to the owner to check by hand.
//
// The decision (right account? enough money? used before?) is NOT made here: it is in
// assets/app/engine.js (judgeSlip), the same code that runs in live mode.

var SlipCheck = (function () {
  function ref() {
    var s = '';
    for (var i = 0; i < 16; i++) s += '0123456789ABCDEF'.charAt(Math.floor(Math.random() * 16));
    return 'DEMO' + s;
  }

  // What a slip-verification service would answer.
  function read(info) {
    if (!info || !info.transRef) return { read: false, reason: 'unreadable' };
    return { read: true, transRef: info.transRef, amount: Number(info.amount), receiver: String(info.receiver || ''), paidAt: Number(info.paidAt) || Date.now() };
  }

  // Draws a demo slip (PNG data URL) and returns it with the data "printed" on it.
  //   info = { amount, receiver (PromptPay ID), receiverName, sender, transRef? }
  function makeDemoSlip(info) {
    var data = {
      transRef: info.transRef || ref(), amount: Number(info.amount), receiver: String(info.receiver || ''),
      paidAt: Date.now(),
    };
    var w = 360, h = 560, c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f766e'; g.fillRect(0, 0, w, 90);
    g.fillStyle = '#ffffff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    g.fillText('โอนเงินสำเร็จ', w / 2, 42);
    g.font = '15px sans-serif'; g.fillText('Transfer successful', w / 2, 68);

    var d = new Date(data.paidAt);
    g.fillStyle = '#64748b'; g.font = '14px sans-serif';
    g.fillText(d.toLocaleString('en-GB', { timeZone: 'Asia/Bangkok' }), w / 2, 120);

    g.textAlign = 'left';
    function row(y, label, value) {
      g.fillStyle = '#64748b'; g.font = '14px sans-serif'; g.fillText(label, 28, y);
      g.fillStyle = '#0f172a'; g.font = 'bold 17px sans-serif'; g.fillText(value, 28, y + 24);
    }
    var digits = data.receiver.replace(/\D/g, '');
    row(165, 'From / จาก', info.sender || 'Player');
    row(230, 'To / ไปยัง', (info.receiverName || 'Court') + '  ·  PromptPay xxx-xxx-' + digits.slice(-4));
    g.fillStyle = '#64748b'; g.font = '14px sans-serif'; g.fillText('Amount / จำนวนเงิน', 28, 300);
    g.fillStyle = '#0f172a'; g.font = 'bold 40px sans-serif'; g.fillText('฿' + data.amount.toFixed(2), 28, 345);
    row(385, 'Ref / เลขที่รายการ', data.transRef);

    // a fake "QR" block, like the one real slips carry
    g.fillStyle = '#0f172a';
    for (var y = 0; y < 9; y++) for (var x = 0; x < 9; x++) {
      if ((data.transRef.charCodeAt((x * 9 + y) % data.transRef.length) + x * y) % 3 === 0) g.fillRect(w - 118 + x * 10, 440 + y * 10, 10, 10);
    }
    g.save();
    g.translate(w / 2, h / 2); g.rotate(-0.5);
    g.fillStyle = 'rgba(225, 29, 72, 0.18)'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center';
    g.fillText('DEMO SLIP', 0, 0);
    g.restore();
    g.fillStyle = '#e11d48'; g.font = 'bold 13px sans-serif'; g.textAlign = 'left';
    g.fillText('Not a real transfer', 28, 520);

    return { image: c.toDataURL('image/png'), info: data };
  }

  return { read: read, makeDemoSlip: makeDemoSlip };
})();
