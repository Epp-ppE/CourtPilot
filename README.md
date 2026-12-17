# CourtPilot

A booking system for owners of small pickleball and badminton courts in Bangkok
(CMKL AI Innovation, ENI-100). It's in **English and Thai**: use the **ไทย / EN** button at the top right.

There are two parts:

- **The booking app (`app/`): the MVP, which really works.** Players book a court and pay a ฿100 deposit
  with a real PromptPay QR that pays the owner directly, then upload the slip. The slip is checked automatically
  and a correct one confirms the booking at once. The owner only handles slips that fail the check, and turns a
  no-show or a rained-out booking into credit for the player's next booking. Confirmed bookings go into the owner's
  Google Calendar. **The slip reader is mocked for now** (see "Automatic slip check").
- **The website:** a landing page, a clickable chat mock-up (`/demo`) and the owner sign-up form.

## The booking app

| Page | File | Who it's for |
|---|---|---|
| Start | `app/index.html` | Links to the three pages below |
| Book a court | `app/book.html` | **Players.** This is the link the court puts in its LINE. Pick a day, time and court → name and phone → PromptPay QR for the deposit (held for 15 minutes) → attach the slip → **Check my slip** → booked in seconds. If the slip fails the check, the player sees why and the owner checks it. Credit from an earlier no-show or rain-out pays the deposit automatically. |
| Owner dashboard | `app/owner.html` | **The owner**, after entering a PIN. Only payments whose slip failed the automatic check, with the slip and the reason → **Received** / **Not received**. A day-by-day grid of both courts: tap a booking to mark **No-show → credit**, **Rained out → credit**, cancel or undo; tap a free slot to block it for walk-ins. Credits tab with balances, history, manual changes and CSV downloads. Settings: courts, hours, price, deposit, PromptPay number, PIN. |
| Both side by side | `app/both.html` | **Presenting.** The player's phone and the owner dashboard next to each other, sharing the same data. |

### Two modes

| | Test mode (default) | Live mode |
|---|---|---|
| Setup | None | About 15 minutes, see below |
| Where data is kept | This browser only (`localStorage`) | The owner's Google Sheet |
| Google Calendar | No | Confirmed bookings are added, updated and removed |
| Slip photos | Kept in the browser | Saved to the owner's Google Drive |
| Slip check | Mock: demo slips; any other photo counts as correct | Trial setting on: any photo counts as correct. Off: the owner checks until a slip service is connected (`readSlip`) |
| E-mail to owner when a slip fails the check | No | Yes |
| Owner PIN | `1234` until changed | `1234` until changed: **change it first** |

Test mode shows a yellow banner on every page. It is good for trying the flow and presenting, but a player's
phone and the owner's phone don't share data, so use live mode for real bookings.

**Both at once:** once the site is live, add `?mode=test` to any app page (for example `app/both.html?mode=test`)
to use test mode in that browser, with the demo slips, without touching the real sheet. The browser remembers it;
the banner's **Back to live mode** link (or `?mode=live`) switches back.

### Automatic slip check

Most small Thai shops check slips by hand. CourtPilot checks them automatically:

1. The player uploads the slip.
2. A **slip reader** reads it and asks the bank about the transfer. It returns the transfer reference, the amount, the receiver and the time. In Thailand, services like EasySlip and SlipOK do this for a small fee per slip.
3. The **booking engine** (`judgeSlip` in `assets/app/engine.js`) accepts the slip only if:
   - it was paid to the owner's PromptPay (the last 4 digits match);
   - the amount covers the deposit;
   - the same transfer wasn't used for another booking;
   - it isn't from before the booking.
4. If it passes, the booking is confirmed and goes into Google Calendar with no owner step. If not, it goes to the owner's "Check these payments" list with the reason, and the owner gets an e-mail.

**What is mocked:** only step 2.
- **Test mode:** the player page has demo-slip buttons, **Correct slip**, **Wrong amount** and **Reuse my last slip**, to show each case. The owner must first enter a PromptPay number in Settings.
- **Uploading slips:** `test-slips/` has slip images for each case (correct, wrong amount, wrong account, old, unreadable). The mock reads the QR code on them, the same way a real service reads a bank slip. See `test-slips/README.md`.
- **Real photos (test mode):** any photo the mock can't read, such as a real bank slip, counts as a correct slip, so the booking confirms in seconds as in the planned flow. Nothing is checked: confirm the money in your bank app. In live mode, slips the reader can't check still go to the owner.
- **Live mode:** `readSlip` in `google-apps-script/booking/Code.gs` returns "not connected". With the trial setting `ACCEPT_ANY_SLIP_PHOTO = true` (top of `Code.gs`, on by default), any slip photo then counts as correct, as in test mode; set it to `false` for a real court, and every slip goes to the owner. To make it real, get an API key from a slip service and fill in that one function; the comments there say how.

The browser can never mark its own slip as good: in live mode the result comes only from the server.

### What the app does not do

- **The slip reader is a mock** (see above). Until a real one is connected, slips in live mode are checked by the owner.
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

## Testing with players

Players aren't the paying customer, but they test the riskiest player-side assumption: will they pay a deposit
to book?

**In person (works in either mode).** Set your own PromptPay number in **Settings**, keep the deposit at ฿100, and
hand the player your phone with `app/book.html` open. Ask them to book a slot, without helping. They scan the QR
with their own bank app, pay, and attach a screenshot of the slip. Real slips can't be read by the mock reader,
so the payment appears under **Check these payments**: tap **Received**, then refund them. Afterwards, mark the
booking **Rained out → credit** and show them the credit.

**Remote (live mode).** Send the booking link by LINE. Players book on their own phones, and you check payments on
the owner dashboard from yours.

**Ask afterwards:** Would you book this way instead of calling? Is a deposit that turns into credit fair? Would a
deposit stop you booking a court?

**Count:** how many finished booking, how many paid, and where they got stuck. Set the pass bar before you start,
for example 4 of 5 players book and pay.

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
assets/app/slipcheck.js              mock slip reader and test slips (test mode)
assets/vendor/jsqr.js                QR code reading for the mock slip reader (jsQR, Apache 2.0)
test-slips/                          slip images for testing each slip-check case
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
