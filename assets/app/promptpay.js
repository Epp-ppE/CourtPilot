// PromptPay QR: builds the standard Thai QR payment text (EMVCo) for a PromptPay ID and an amount,
// then draws it with the qrcode-generator library (assets/vendor/qrcode.js).
//
// Any Thai banking app can scan it. The money goes straight to the owner's PromptPay account;
// CourtPilot never touches it.

var PromptPay = (function () {
  function field(id, value) {
    var len = String(value.length);
    return id + (len.length < 2 ? '0' + len : len) + value;
  }

  // CRC-16/CCITT-FALSE, as the Thai QR standard requires.
  function crc16(s) {
    var crc = 0xffff;
    for (var i = 0; i < s.length; i++) {
      crc ^= s.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return ('0000' + crc.toString(16).toUpperCase()).slice(-4);
  }

  // id: mobile number (10 digits, 0…), national/tax ID (13 digits) or e-wallet ID (15 digits).
  function payload(id, amount) {
    var digits = String(id || '').replace(/\D/g, '');
    var account;
    if (digits.length >= 15) account = field('03', digits);                                   // e-wallet
    else if (digits.length >= 13) account = field('02', digits);                              // national / tax ID
    else account = field('01', ('0000000000000' + '66' + digits.replace(/^0/, '')).slice(-13)); // mobile

    var data =
      field('00', '01') +
      field('01', amount ? '12' : '11') +
      field('29', field('00', 'A000000677010111') + account) +
      field('58', 'TH') +
      field('53', '764') +
      (amount ? field('54', Number(amount).toFixed(2)) : '') +
      '6304';
    return data + crc16(data);
  }

  function isValidId(id) { return /^(0\d{9}|\d{13}|\d{15})$/.test(String(id || '').replace(/\D/g, '')); }

  // Returns an <svg> string, or '' if the ID is not valid.
  function svg(id, amount, cellSize) {
    if (!isValidId(id)) return '';
    var qr = qrcode(0, 'M');
    qr.addData(payload(id, amount));
    qr.make();
    return qr.createSvgTag({ cellSize: cellSize || 6, margin: 3, scalable: true });
  }

  // PNG data URL (for "Save QR").
  function dataUrl(id, amount, cellSize) {
    if (!isValidId(id)) return '';
    var qr = qrcode(0, 'M');
    qr.addData(payload(id, amount));
    qr.make();
    return qr.createDataURL(cellSize || 8, 4);
  }

  // Shows only the last 4 digits, the way Thai banking apps do.
  function mask(id) {
    var d = String(id || '').replace(/\D/g, '');
    return d ? 'xxx-xxx-' + d.slice(-4) : '';
  }

  return { payload: payload, crc16: crc16, svg: svg, dataUrl: dataUrl, isValidId: isValidId, mask: mask };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PromptPay;
