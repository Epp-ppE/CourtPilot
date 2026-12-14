// CourtPilot: English / Thai text and a tiny translation helper.
//
// In HTML:  <span data-i18n="key"></span>          sets textContent
//           <input data-i18n-ph="key">               sets placeholder
//           <button data-lang-toggle></button>       switches the language
// In JS:    t('key', { name: 'value' })              replaces {name} in the text
//           window.addEventListener('langchange', …) re-render dynamic parts

const DICT = {
  en: {
    // nav
    'nav.home': 'Home',
    'nav.demo': 'Demo',
    'nav.pilot': 'The pilot',
    'nav.join': 'Join the pilot',
    'lang.switch': 'ไทย',

    // landing
    'hero.tag': 'For pickleball & badminton courts in Bangkok',
    'hero.title1': 'Your court books itself.',
    'hero.title2': 'Keep the deposit when it rains.',
    'hero.sub': 'Players book in your court’s LINE, just like today. CourtPilot replies with your PromptPay QR, puts the booking in your Google Calendar and turns no-shows into credit.',
    'hero.cta': 'Join the pilot',
    'hero.demo': 'Try the booking demo',
    'b1.title': 'Booked and paid in LINE, 24/7',
    'b1.body': 'Players message your court’s LINE as usual and get your PromptPay QR for the deposit, even while you sleep.',
    'b2.title': 'No-shows don’t cost you',
    'b2.body': 'If a player doesn’t show, the deposit becomes credit for their next game, not a lost slot.',
    'b3.title': 'Straight into Google Calendar',
    'b3.body': 'Every booking lands in the Google Calendar you already use. No new app to learn.',
    'how.title': 'How it works',
    'how.s1.t': 'Player messages your LINE',
    'how.s1.b': 'Your court’s LINE account, same as today.',
    'how.s2.t': 'Gets your PromptPay QR',
    'how.s2.b': 'Pays a ฿100 deposit straight to you. The slot is held.',
    'how.s3.t': 'It’s in your calendar',
    'how.s3.b': 'You just open the court.',

    // pilot
    'pilot.badge': '2-week concierge trial',
    'pilot.title': 'The 2-week pilot at your court',
    'pilot.sub': 'For two weeks we run the booking replies together with you, using the LINE account, bank account and Google Calendar you already have.',
    'pilot.p1': 'Players message your court’s LINE as usual',
    'pilot.p2': 'The reply sends your own PromptPay QR, so deposits go straight to you',
    'pilot.p3': 'Bookings go into your Google Calendar; credits are tracked in a shared Google Sheet',
    'pilot.p4': 'A no-show’s deposit becomes credit for their next booking',
    'pilot.limited': 'Pilot places are limited. Tell us below if you’d reserve one with a refundable ฿500.',
    'pilot.cta': 'Join the pilot',

    // form
    'form.title': 'Join the CourtPilot pilot',
    'form.sub': 'Tell us about your court. We’ll contact you about the 2-week pilot.',
    'f.name': 'Your name',
    'f.court': 'Court name',
    'f.district': 'District',
    'f.districtPh': 'e.g. Bang Na',
    'f.courts': 'Number of courts',
    'f.sport': 'Sport',
    'f.choose': 'Choose…',
    'sport.Pickleball': 'Pickleball',
    'sport.Badminton': 'Badminton',
    'sport.Both': 'Both',
    'sport.Other': 'Other',
    'f.price': 'Price per hour (฿)',
    'f.channels': 'How do you take bookings today?',
    'f.tickAll': '(tick all that apply)',
    'ch.Phone': 'Phone',
    'ch.LINE': 'LINE',
    'ch.Instagram': 'Instagram',
    'ch.Other': 'Other',
    'f.otherPh': 'Which other channel?',
    'f.channelsErr': 'Please tick at least one.',
    'f.rain': 'Rainy-day cancellations last month',
    'f.rainPh': 'Roughly how many bookings?',
    'f.pilot': 'Would you reserve a pilot slot with a refundable ฿500?',
    'f.pilotNote': 'Nothing is charged now. We only want to know.',
    'f.yes': 'Yes',
    'f.maybe': 'Maybe',
    'f.no': 'No',
    'f.contact': 'Phone or LINE ID',
    'f.submit': 'Join the pilot',
    'f.saving': 'Saving…',
    'thanks.title': 'Thanks!',
    'thanks.body': 'We’ve got your details and will contact you about the pilot soon.',
    'thanks.again': 'Submit another court',

    // demo page
    'demo.title': 'See what your players see',
    'demo.sub': 'A clickable mock of the 2-week pilot at Owner A’s court. On the left, a player chats with the court’s LINE. On the right, the owner’s Google Calendar and credits sheet. Fake data, no real payment.',
    'demo.reset': 'Reset demo',
    'chat.court': 'Owner A’s Court',
    'chat.demoTag': 'demo',
    'chat.greet': 'Welcome to Owner A’s Court 🏓 Tap a button below to book.',
    'q.hello': 'Hi! Can I book a court?',
    'c.whichDay': 'Sure! Which day?',
    'p.day': '{day}, please',
    'c.whichTime': 'Free times on {day} (฿400/hour):',
    'c.whichCourt': '{day} at {time}. Tap a free court:',
    'p.court': 'Court {court}, please',
    'courts.title': 'Courts at {time}',
    'courts.booked': 'Booked',
    'courts.court': 'Court {n}',
    'courts.hint': 'Tap a free court in the chat above',
    'p.time': '{time}, please',
    'c.pay': 'Court {court}, {slot}. Please pay a ฿100 deposit with this PromptPay QR to hold the slot.',
    'qr.payTo': 'PromptPay · Owner A',
    'q.slip': 'Send payment slip (demo)',
    'p.slip': 'Slip ฿100 (demo)',
    'c.confirmed': 'Got it, thank you! ✅ Booked: Court {court}, {slot}. Please pay the remaining ฿300 at the court. If you can’t come, your deposit becomes credit for next time.',
    'c.creditUsed': 'You have ฿{credit} credit, so it covers the deposit. No payment needed. ✅ Booked: Court {court}, {slot}. Please pay the remaining ฿300 at the court.',
    'c.noshow': 'We missed you at Court {court}, {slot} 🌧️ Your ฿100 deposit is now credit for your next booking.',
    'q.again': 'Book another slot',
    'day.today': 'Today',
    'day.tomorrow': 'Tomorrow',
    'cal.title': 'Owner’s Google Calendar',
    'cal.empty': 'No bookings yet. Book a slot in the chat.',
    'cal.paid': 'Deposit ฿100 paid via PromptPay ✓',
    'cal.credit': 'Deposit covered by ฿100 credit ✓',
    'cal.noshow': 'No-show: ฿100 deposit kept as player credit',
    'sheet.title': 'Credits sheet (Google Sheets)',
    'sheet.player': 'Player',
    'sheet.booking': 'Booking',
    'sheet.deposit': 'Deposit',
    'sheet.status': 'Status',
    'sheet.credit': 'Credit',
    'sheet.empty': 'Bookings appear here.',
    'sheet.promptpay': '฿100 PromptPay',
    'sheet.byCredit': '฿100 from credit',
    'sheet.booked': 'Booked',
    'sheet.noshowStatus': 'No-show',
    'sheet.markNoshow': 'Mark no-show',
    'sheet.balance': '{player}’s credit balance: ฿{credit}',
    'demo.hint': 'Try it: book a slot, mark it as a no-show, then book again. The credit pays the next deposit.',
    'player.name': 'Khun Ploy',
    'demo.back': '← Back to the main page',
  },

  th: {
    'nav.home': 'หน้าแรก',
    'nav.demo': 'เดโม',
    'nav.pilot': 'โครงการนำร่อง',
    'nav.join': 'สมัครเข้าร่วม',
    'lang.switch': 'EN',

    'hero.tag': 'สำหรับสนามพิกเคิลบอลและแบดมินตันในกรุงเทพฯ',
    'hero.title1': 'สนามของคุณรับจองได้เอง',
    'hero.title2': 'ฝนตก มัดจำก็ยังอยู่',
    'hero.sub': 'ลูกค้าจองผ่าน LINE ของสนามเหมือนเดิม CourtPilot ตอบกลับพร้อม QR พร้อมเพย์ของคุณ ลงตารางใน Google Calendar ให้ และเปลี่ยนการไม่มาตามนัดเป็นเครดิต',
    'hero.cta': 'สมัครเข้าร่วมโครงการนำร่อง',
    'hero.demo': 'ลองเดโมการจอง',
    'b1.title': 'จองและจ่ายมัดจำใน LINE ได้ตลอด 24 ชม.',
    'b1.body': 'ลูกค้าทักไลน์สนามตามปกติ แล้วได้รับ QR พร้อมเพย์ของคุณเพื่อจ่ายมัดจำทันที แม้ตอนคุณหลับ',
    'b2.title': 'ลูกค้าไม่มา คุณก็ไม่เสียรายได้',
    'b2.body': 'ถ้าลูกค้าไม่มาตามนัด เงินมัดจำจะกลายเป็นเครดิตสำหรับการจองครั้งถัดไป ไม่ใช่ช่องเวลาที่เสียเปล่า',
    'b3.title': 'ลง Google Calendar ให้อัตโนมัติ',
    'b3.body': 'ทุกการจองจะไปอยู่ใน Google Calendar ที่คุณใช้อยู่แล้ว ไม่ต้องเรียนรู้แอปใหม่',
    'how.title': 'ทำงานอย่างไร',
    'how.s1.t': 'ลูกค้าทักไลน์สนาม',
    'how.s1.b': 'ใช้บัญชี LINE เดิมของสนาม',
    'how.s2.t': 'ได้รับ QR พร้อมเพย์ของคุณ',
    'how.s2.b': 'โอนมัดจำ ฿100 เข้าบัญชีคุณโดยตรง ล็อกเวลาไว้ให้',
    'how.s3.t': 'ขึ้นในปฏิทินของคุณ',
    'how.s3.b': 'คุณแค่เปิดสนามรอ',

    'pilot.badge': 'ทดลองใช้จริง 2 สัปดาห์ มีทีมงานดูแล',
    'pilot.title': 'โครงการนำร่อง 2 สัปดาห์ที่สนามของคุณ',
    'pilot.sub': 'ตลอด 2 สัปดาห์ เราช่วยตอบการจองร่วมกับคุณ โดยใช้ LINE บัญชีธนาคาร และ Google Calendar ที่คุณมีอยู่แล้ว',
    'pilot.p1': 'ลูกค้าทักไลน์สนามเหมือนเดิม',
    'pilot.p2': 'ข้อความตอบกลับส่ง QR พร้อมเพย์ของคุณเอง เงินมัดจำเข้าบัญชีคุณโดยตรง',
    'pilot.p3': 'การจองลง Google Calendar ของคุณ และบันทึกเครดิตใน Google Sheet ที่แชร์ร่วมกัน',
    'pilot.p4': 'มัดจำของคนที่ไม่มาตามนัด จะกลายเป็นเครดิตสำหรับการจองครั้งถัดไป',
    'pilot.limited': 'รับสนามจำนวนจำกัด บอกเราด้านล่างว่าคุณจะจองสิทธิ์ด้วยเงินมัดจำ ฿500 (ขอคืนได้) หรือไม่',
    'pilot.cta': 'สมัครเข้าร่วม',

    'form.title': 'สมัครเข้าร่วมโครงการนำร่อง CourtPilot',
    'form.sub': 'เล่าเกี่ยวกับสนามของคุณ แล้วเราจะติดต่อกลับเรื่องโครงการนำร่อง 2 สัปดาห์',
    'f.name': 'ชื่อของคุณ',
    'f.court': 'ชื่อสนาม',
    'f.district': 'เขต',
    'f.districtPh': 'เช่น บางนา',
    'f.courts': 'จำนวนคอร์ท',
    'f.sport': 'ประเภทกีฬา',
    'f.choose': 'เลือก…',
    'sport.Pickleball': 'พิกเคิลบอล',
    'sport.Badminton': 'แบดมินตัน',
    'sport.Both': 'ทั้งสองอย่าง',
    'sport.Other': 'อื่น ๆ',
    'f.price': 'ราคาต่อชั่วโมง (บาท)',
    'f.channels': 'ปัจจุบันรับจองผ่านช่องทางไหน',
    'f.tickAll': '(เลือกได้หลายข้อ)',
    'ch.Phone': 'โทรศัพท์',
    'ch.LINE': 'LINE',
    'ch.Instagram': 'Instagram',
    'ch.Other': 'อื่น ๆ',
    'f.otherPh': 'ช่องทางอื่นคืออะไร',
    'f.channelsErr': 'กรุณาเลือกอย่างน้อย 1 ข้อ',
    'f.rain': 'จำนวนการยกเลิกเพราะฝนตกเมื่อเดือนที่แล้ว',
    'f.rainPh': 'ประมาณกี่การจอง',
    'f.pilot': 'คุณจะจองสิทธิ์เข้าร่วมโครงการนำร่องด้วยเงินมัดจำ ฿500 (ขอคืนได้) หรือไม่',
    'f.pilotNote': 'ตอนนี้ยังไม่มีการเก็บเงิน เราแค่อยากทราบความสนใจ',
    'f.yes': 'ใช่',
    'f.maybe': 'อาจจะ',
    'f.no': 'ไม่',
    'f.contact': 'เบอร์โทรหรือ LINE ID',
    'f.submit': 'สมัครเข้าร่วม',
    'f.saving': 'กำลังบันทึก…',
    'thanks.title': 'ขอบคุณ!',
    'thanks.body': 'เราได้รับข้อมูลของคุณแล้ว และจะติดต่อกลับเรื่องโครงการนำร่องเร็ว ๆ นี้',
    'thanks.again': 'ส่งข้อมูลสนามอื่น',

    'demo.title': 'ดูสิ่งที่ลูกค้าของคุณเห็น',
    'demo.sub': 'เดโมจำลองโครงการนำร่อง 2 สัปดาห์ที่สนามของเจ้าของ A ด้านซ้ายคือลูกค้าแชทกับ LINE ของสนาม ด้านขวาคือ Google Calendar และชีตเครดิตของเจ้าของสนาม ข้อมูลสมมติ ไม่มีการจ่ายเงินจริง',
    'demo.reset': 'เริ่มเดโมใหม่',
    'chat.court': 'สนามของเจ้าของ A',
    'chat.demoTag': 'เดโม',
    'chat.greet': 'ยินดีต้อนรับสู่สนามของเจ้าของ A 🏓 กดปุ่มด้านล่างเพื่อจองได้เลยค่ะ',
    'q.hello': 'สวัสดีค่ะ ขอจองคอร์ทได้ไหมคะ',
    'c.whichDay': 'ได้เลยค่ะ วันไหนดีคะ',
    'p.day': 'ขอเป็น{day}ค่ะ',
    'c.whichTime': 'เวลาว่าง{day} (ชั่วโมงละ ฿400):',
    'c.whichCourt': '{day} เวลา {time} เลือกคอร์ทที่ว่างได้เลยค่ะ:',
    'p.court': 'ขอคอร์ท {court} ค่ะ',
    'courts.title': 'คอร์ทเวลา {time}',
    'courts.booked': 'จองแล้ว',
    'courts.court': 'คอร์ท {n}',
    'courts.hint': 'แตะคอร์ทที่ว่างในแชทด้านบน',
    'p.time': 'ขอ {time} ค่ะ',
    'c.pay': 'คอร์ท {court} {slot} กรุณาโอนมัดจำ ฿100 ผ่าน QR พร้อมเพย์นี้เพื่อยืนยันการจองค่ะ',
    'qr.payTo': 'พร้อมเพย์ · เจ้าของ A',
    'q.slip': 'ส่งสลิปโอนเงิน (เดโม)',
    'p.slip': 'สลิป ฿100 (เดโม)',
    'c.confirmed': 'ได้รับแล้วค่ะ ขอบคุณค่ะ ✅ ยืนยันการจอง คอร์ท {court} {slot} ชำระส่วนที่เหลือ ฿300 ที่สนามนะคะ ถ้ามาไม่ได้ มัดจำจะเปลี่ยนเป็นเครดิตสำหรับครั้งหน้าค่ะ',
    'c.creditUsed': 'คุณมีเครดิต ฿{credit} ใช้แทนมัดจำได้เลย ไม่ต้องโอนค่ะ ✅ ยืนยันการจอง คอร์ท {court} {slot} ชำระส่วนที่เหลือ ฿300 ที่สนามนะคะ',
    'c.noshow': 'วันนี้ไม่เห็นมาตามนัด คอร์ท {court} {slot} นะคะ 🌧️ มัดจำ ฿100 เปลี่ยนเป็นเครดิตสำหรับการจองครั้งหน้าแล้วค่ะ',
    'q.again': 'จองอีกครั้ง',
    'day.today': 'วันนี้',
    'day.tomorrow': 'พรุ่งนี้',
    'cal.title': 'Google Calendar ของเจ้าของสนาม',
    'cal.empty': 'ยังไม่มีการจอง ลองจองในแชทดูสิ',
    'cal.paid': 'จ่ายมัดจำ ฿100 ผ่านพร้อมเพย์แล้ว ✓',
    'cal.credit': 'ใช้เครดิต ฿100 แทนมัดจำ ✓',
    'cal.noshow': 'ไม่มาตามนัด: เก็บมัดจำ ฿100 เป็นเครดิตของลูกค้า',
    'sheet.title': 'ชีตเครดิต (Google Sheets)',
    'sheet.player': 'ลูกค้า',
    'sheet.booking': 'การจอง',
    'sheet.deposit': 'มัดจำ',
    'sheet.status': 'สถานะ',
    'sheet.credit': 'เครดิต',
    'sheet.empty': 'การจองจะแสดงที่นี่',
    'sheet.promptpay': '฿100 พร้อมเพย์',
    'sheet.byCredit': 'ใช้เครดิต ฿100',
    'sheet.booked': 'จองแล้ว',
    'sheet.noshowStatus': 'ไม่มาตามนัด',
    'sheet.markNoshow': 'ไม่มาตามนัด',
    'sheet.balance': 'เครดิตคงเหลือของ{player}: ฿{credit}',
    'demo.hint': 'ลองดู: จองเวลา กดว่าลูกค้าไม่มาตามนัด แล้วจองอีกครั้ง เครดิตจะใช้แทนมัดจำครั้งถัดไป',
    'player.name': 'คุณพลอย',
    'demo.back': '← กลับไปหน้าหลัก',
  },
};

const LANG_KEY = 'courtpilot_lang';

function getLang() {
  const l = localStorage.getItem(LANG_KEY);
  return l === 'th' ? 'th' : 'en';
}

function t(key, params) {
  let s = DICT[getLang()][key] ?? DICT.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split('{' + k + '}').join(v);
  return s;
}

function applyI18n() {
  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-lang-toggle]').forEach(el => { el.textContent = t('lang.switch'); });
}

function setLang(lang) {
  localStorage.setItem(LANG_KEY, lang);
  applyI18n();
  window.dispatchEvent(new Event('langchange'));
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-lang-toggle]')) setLang(getLang() === 'en' ? 'th' : 'en');
});

applyI18n();
