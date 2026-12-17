// Small helpers shared by the app pages.

var UI = (function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function locale() { return getLang() === 'th' ? 'th-TH' : 'en-GB'; }

  // 'Today', 'Tomorrow' or 'Mon 14 Dec'
  function dayName(date, today) {
    if (today && date === today) return t('day.today');
    if (today && date === CourtEngine.addDays(today, 1)) return t('day.tomorrow');
    return shortDate(date);
  }
  function shortDate(date) {
    return new Date(date + 'T00:00:00Z').toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  function longDate(date) {
    return new Date(date + 'T00:00:00Z').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }
  function pad(h) { return (h < 10 ? '0' : '') + h + ':00'; }
  function hourRange(h) { return pad(h) + '–' + pad(Number(h) + 1); }
  function slot(date, hour, today) { return dayName(date, today) + ' ' + hourRange(hour); }

  var STATUS_STYLE = {
    hold: 'bg-amber-100 text-amber-800 border-amber-300',
    pending: 'bg-orange-100 text-orange-800 border-orange-300',
    confirmed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    noshow: 'bg-rose-100 text-rose-800 border-rose-300',
    rain: 'bg-sky-100 text-sky-800 border-sky-300',
    blocked: 'bg-slate-200 text-slate-700 border-slate-300',
    cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
    expired: 'bg-slate-100 text-slate-500 border-slate-200',
    rejected: 'bg-slate-100 text-slate-500 border-slate-200',
  };
  function badge(status) {
    return '<span class="inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ' + (STATUS_STYLE[status] || '') + '">' + esc(t('st.' + status)) + '</span>';
  }

  function errorText(res) {
    var code = (res && res.error) || 'unknown';
    var key = 'err.' + code;
    var s = t(key, { field: res && res.field ? res.field : '', code: code });
    return s === key ? t('err.unknown', { code: code }) : s;
  }

  // 0812345678 → 081-234-5678
  function phone(p) {
    var d = String(p || '');
    return /^0\d{9}$/.test(d) ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : /^0\d{8}$/.test(d) ? d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5) : d;
  }

  function modeBanner() {
    if (Api.mode !== 'test') return '';
    var text = Api.canGoLive
      ? esc(t('app.testModeChosen')) + ' <a class="font-medium underline" href="?mode=live">' + esc(t('app.backToLive')) + '</a>'
      : esc(t('app.testMode'));
    return '<div class="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-800">' + text + '</div>';
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function csv(rows) {
    // BOM so Excel opens Thai text correctly.
    return '﻿' + rows.map(function (r) {
      return r.map(function (v) {
        var s = String(v == null ? '' : v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  // Shrinks a photo (a payment slip) to a small JPEG data URL before upload.
  function shrinkImage(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var scale = Math.min(1, (maxSide || 1000) / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality || 0.7));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('not an image')); };
      img.src = url;
    });
  }

  function toast(msg) {
    var el = document.createElement('div');
    el.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2500);
  }

  return {
    esc: esc, dayName: dayName, shortDate: shortDate, longDate: longDate, pad: pad, hourRange: hourRange, slot: slot,
    badge: badge, phone: phone, errorText: errorText, modeBanner: modeBanner, download: download, csv: csv,
    shrinkImage: shrinkImage, toast: toast,
  };
})();
