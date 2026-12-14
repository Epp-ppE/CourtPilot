# CourtPilot

A booking system for owners of small pickleball and badminton courts in Bangkok
(CMKL AI Innovation, ENI-100). It's in **English and Thai**: use the **ไทย / EN** button at the top right.

There are two parts:

- **The booking app (`app/`): the MVP, which really works.** Players book a court and pay a ฿100 deposit
  with a real PromptPay QR that pays the owner directly. The owner checks payments, and turns a no-show or a
  rained-out booking into credit for the player's next booking. Confirmed bookings go into the owner's Google Calendar.
- **The website:** a landing page, a clickable chat mock-up (`/demo`) and the owner sign-up form.

## The booking app

| Page | File | Who it's for |
|---|---|---|
| Start | `app/index.html` | Links to the three pages below |
| Book a court | `app/book.html` | **Players.** This is the link the court puts in its LINE. Pick a day, time and court → name and phone → PromptPay QR for the deposit (held for 15 minutes) → "I've paid" with an optional slip photo → the page updates when the owner confirms. Credit from an earlier no-show or rain-out pays the deposit automatically. |
| Owner dashboard | `app/owner.html` | **The owner**, after entering a PIN. Payments to check (with slips) → **Received** / **Not received**. A day-by-day grid of both courts: tap a booking to mark **No-show → credit**, **Rained out → credit**, cancel or undo; tap a free slot to block it for walk-ins. Credits tab with balances, history, manual changes and CSV downloads. Settings: courts, hours, price, deposit, PromptPay number, PIN. |
| Both side by side | `app/both.html` | **Presenting.** The player's phone and the owner dashboard next to each other, sharing the same data. |

### Two modes

| | Test mode (default) | Live mode |
|---|---|---|
| Setup | None | About 15 minutes, see below |
| Where data is kept | This browser only (`localStorage`) | The owner's Google Sheet |
| Google Calendar | No | Confirmed bookings are added, updated and removed |
| Slip photos | Kept in the browser | Saved to the owner's Google Drive |
| E-mail to owner when a player says they paid | No | Yes |
| Owner PIN | `1234` until changed | `1234` until changed: **change it first** |

Test mode shows a yellow banner on every page. It is good for trying the flow and presenting, but a player's
phone and the owner's phone don't share data, so use live mode for real bookings.

### What the app does not do

- **It doesn't check payments automatically.** The owner looks at their bank app and taps **Received**.
  (Automatic slip checking needs a paid slip-verification service.)
- **Players have no accounts.** Their phone number is their identity, and credit is linked to it.
- **One court business per setup.** Each owner gets their own copy of the Google Sheet and script.
- **One-hour bookings.** A player who wants 2 hours books twice.

### Use it with LINE (no code)

In the LINE Official Account Manager:

1. **Rich menu:** add a button "Book a court / จองสนาม" that opens the booking link
   (`…/app/book.html`, also shown in the owner's **Settings** tab).
2. **Auto-reply / greeting message:** include the same link.

Players tap it inside LINE, book in the LINE browser, and the booking page keeps its own link so they can come back to it.

## Make the booking app live (about 15 minutes)

Do this in the **court owner's** Google account: bookings go to their sheet and calendar.

1. **Create the sheet.** Go to https://sheets.new and name it, for example, "CourtPilot bookings".
2. **Add the script.** In the sheet, open **Extensions → Apps Script**.
   - Replace everything in `Code.gs` with `google-apps-script/booking/Code.gs`.
   - Click **+ → Script**, name it `Engine`, and replace its contents with `google-apps-script/booking/Engine.gs`.
   - Click **Save**.
   - Optional: **Project Settings → Time zone → (GMT+07:00) Bangkok**.
3. **Run setup once.** Pick `setup` in the function menu at the top and click **Run**.
   Allow the permissions Google asks for: Sheets, Calendar, Drive for slips and Mail for the payment e-mails.
   Three tabs appear: **Bookings**, **Credits**, **Settings**.
4. **Deploy.** Click **Deploy → New deployment**, then ⚙️ **→ Web app**.
   - **Execute as:** Me
   - **Who has access:** Anyone
   Click **Deploy** and copy the **Web app URL** (`https://script.google.com/macros/s/…/exec`).
5. **Connect the website.** In `assets/config.js`, paste the URL:
   ```js
   BOOKING_API_URL: 'https://script.google.com/macros/s/…/exec',
   ```
   Then publish the folder, for example with GitHub Pages (repo **Settings → Pages → Deploy from branch → main**).
6. **Set it up as the owner.** Open `app/owner.html`, enter PIN `1234`, go to **Settings**:
   - **Change the PIN** (use 6 digits).
   - Enter the owner's **PromptPay number**.
   - Check courts, hours, price and deposit.
7. **Test once.** Book with your own phone, pay ฿1 to yourself (set the deposit to 1 for the test), confirm it in the
   dashboard, and check that the booking shows up in Google Calendar. Then set the deposit back.

If you change the script later, use **Deploy → Manage deployments → ✏️ Edit → Version: New version**, so the URL stays the same.

**Security notes**
- The PIN protects owner actions. After 5 wrong PINs the dashboard locks for 10 minutes.
- Anyone with the web app URL can create bookings, the same as with the public booking page. They can't read the sheet.
- Don't share the sheet: it has players' names and phone numbers.
- Change the PIN from `1234` before sharing the booking link.

## The website

| Page | File | What it shows |
|---|---|---|
| Landing | `index.html` | Tagline, three benefits, how it works, the 2-week pilot, and links to the app |
| `/demo` | `demo/index.html` | A clickable **mock-up** of booking through the court's LINE chat, with a fake, unscannable QR, a fake calendar and a fake credits sheet. It links to the working app. |
| Sign-up | `index.html#signup` | Owner form, including "Would you reserve a pilot slot with a refundable ฿500?" |
| Results | `index.html#results` | Sign-up totals, a table and **Download CSV** (not linked from the site) |

Double-click `index.html` to open it. The pages load Tailwind CSS from `cdn.tailwindcss.com`, so they need internet.

### Where sign-ups are saved

Every sign-up is saved in the browser (`localStorage`). If Google Sheets is connected, it is **also** added to your sheet.
Without Google Sheets, sign-ups only exist on the device where the form was filled in: download the CSV from
`index.html#results` after each session.

### Connect the sign-up form to Google Sheets (about 5 minutes)

This is a separate sheet from the booking app, in **your** account (not the court owner's).

1. Create a new Google Sheet at https://sheets.new and open **Extensions → Apps Script**.
2. Replace the code with `google-apps-script/signups/Code.gs` and click **Save**.
3. **Deploy → New deployment → Web app**, Execute as **Me**, access **Anyone**. Copy the URL.
4. In `assets/config.js`, paste it into `SHEETS_URL`.
5. Submit a test sign-up. A **Signups** tab with a new row appears.

## Tests

```
node tests/engine.test.js        booking rules and PromptPay QR text
node tests/apps-script.test.js   the Google Apps Script backend, run against fake Sheets/Calendar/Drive/Mail
```

No packages needed. `Engine.gs` must stay an exact copy of `assets/app/engine.js` (a test checks this):
after changing the engine, run `cp assets/app/engine.js google-apps-script/booking/Engine.gs`.

## Files

```
app/index.html                       start page of the booking app
app/book.html                        player booking page
app/owner.html                       owner dashboard
app/both.html                        both sides next to each other
assets/app/engine.js                 booking rules (slots, holds, payments, credits, PIN)
assets/app/api.js                    test mode (browser) or live mode (Apps Script)
assets/app/promptpay.js              PromptPay QR text (Thai QR standard)
assets/app/strings.js                app text, English and Thai
assets/app/common.js                 shared helpers for the app pages
assets/vendor/qrcode.js              QR code drawing (qrcode-generator, MIT licence)
assets/config.js                     web app URLs (empty = test mode / browser only)
assets/i18n.js                       website text, English and Thai
google-apps-script/booking/          booking backend: Code.gs, Engine.gs, appsscript.json
google-apps-script/signups/Code.gs   sign-up form backend
index.html, demo/index.html          website and chat mock-up
tests/                               tests (run with node)
```
