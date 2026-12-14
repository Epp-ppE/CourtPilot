# CourtPilot: pilot prototype

A small website prototype for owners of small pickleball and badminton courts in Bangkok
(CMKL AI Innovation, Step 22). It's in **English and Thai**: use the **ไทย / EN** button at the top right.
Payments, LINE, Google Calendar and the credits sheet are **mocked**. Nothing real is charged or sent,
except the sign-up form once you connect it to Google Sheets.

| Page | File | What it shows |
|---|---|---|
| Landing | `index.html` | Tagline, three benefits, how it works, and the 2-week concierge pilot |
| `/demo` | `demo/index.html` | Clickable booking flow: a player books in the court's LINE chat, picks a day and time, then taps a free court on a court map (Owner A's 2 courts, booked ones greyed out; open Mon–Thu 9–18 and Fri–Sun 9–22), and gets the owner's PromptPay QR (a random, unscannable demo pattern). The owner sees the booking in Google Calendar and in a credits sheet. "Mark no-show" turns the ฿100 deposit into credit, which pays the deposit on the next booking. |
| Sign-up | `index.html#signup` | Owner form, including "Would you reserve a pilot slot with a refundable ฿500?" |
| Results | `index.html#results` | Sign-up totals, yes / maybe / no counts, a table, and a **Download CSV** button (not linked from the site) |

## How to open it

Double-click `index.html`. The **Demo** button opens `demo/index.html`.

The pages load Tailwind CSS from `cdn.tailwindcss.com`, so they need internet. Without it, they still work but have no styling.
If you host the folder on a website (for example GitHub Pages), the demo is at `/demo`.

## Where sign-ups are saved

Every sign-up is always saved in the browser (`localStorage`). If Google Sheets is connected (see below),
it is **also** added as a new row in your Google Sheet.

- **Without Google Sheets:** sign-ups only exist in the browser and device where the form was filled in.
  Have owners fill in the form on your laptop or tablet, and download the CSV after each session.
  Clearing browsing data or using a private window deletes them.
- **With Google Sheets:** every sign-up from any device lands in your sheet.

### See and export results

1. Open `index.html#results` in the browser where the sign-ups were made.
2. Click **Download CSV**. The file opens in Excel or Google Sheets, Thai text included.
   The "Sent to Google Sheet" column shows whether each row also reached the sheet.
3. Click **← Back to site** to return.

To clear test entries, open the browser console on the page and run `localStorage.removeItem('courtpilot_signups')`.

## Connect the sign-up form to Google Sheets (about 5 minutes)

1. Create a new Google Sheet at https://sheets.new.
2. In the sheet, open **Extensions → Apps Script**.
3. Delete the code there, paste in everything from `google-apps-script/Code.gs`, and click **Save**.
4. Click **Deploy → New deployment**. Click the ⚙️ gear and choose **Web app**.
   - **Execute as:** Me
   - **Who has access:** Anyone
5. Click **Deploy**, allow the permissions Google asks for, and copy the **Web app URL**
   (it looks like `https://script.google.com/macros/s/…/exec`).
6. Open `assets/config.js` and paste the URL between the quotes:
   ```js
   SHEETS_URL: 'https://script.google.com/macros/s/…/exec',
   ```
7. Submit a test sign-up. A **Signups** tab with a new row should appear in your sheet.

If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → New version**, so the URL stays the same.

**Privacy:** anyone who has the web app URL can add rows to your sheet, but cannot read it.
Don't share the sheet itself publicly, because it contains owners' phone numbers and LINE IDs.

## Files

```
index.html                   landing, pilot section, sign-up form, results view
demo/index.html              clickable LINE booking demo (owner calendar + credits sheet)
assets/i18n.js               all English and Thai text
assets/config.js             Google Sheets web app URL (empty = browser only)
google-apps-script/Code.gs   script that writes sign-ups into your Google Sheet
```
