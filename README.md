# CourtPilot: pilot prototype

A one-page prototype for small pickleball and badminton court owners in Bangkok
(CMKL AI Innovation, Step 22). It has three parts:

1. **Landing**: the value proposition ("Your court books itself. Keep the deposit when it rains.")
2. **Demo**: a clickable mock of the player booking flow. The data is fake, and the QR box says "DEMO — do not pay".
3. **Sign-up form**: owners enter their court details and say whether they would reserve a pilot slot with a refundable ฿500.

There is no server, no login and no real payment.

## How to open it

Double-click `index.html` to open it in Chrome, Edge, Firefox or Safari.

The page loads Tailwind CSS from `cdn.tailwindcss.com`, so it needs an internet
connection. Without one, the page still works but has no styling.

## How to see and export the results

1. Open `index.html#results` in the **same browser on the same computer** where the sign-ups were made.
   You can also add `#results` to the end of the address in the address bar and press Enter.
2. You'll see the total sign-ups, the yes / maybe / no counts for the ฿500 pilot slot, and a table of all submissions.
3. Click **Download CSV**. The file is named `courtpilot-signups-YYYY-MM-DD.csv` and opens in Excel or Google Sheets, Thai text included.
4. Click **← Back to site** to return to the normal page.

## Important: where the data is stored

Sign-ups are saved in the browser's `localStorage`, under the key `courtpilot_signups`. This means:

- Data stays only in **that browser on that device**. Sign-ups made on someone else's phone won't appear on your laptop.
  To collect sign-ups, have court owners fill in the form on **your** device, for example on a laptop or tablet you bring to the court.
- Clearing browsing data, or using a private window, deletes the sign-ups. **Download the CSV after every session.**
- To clear all sign-ups (for example, test entries), open the browser console on the page and run
  `localStorage.removeItem('courtpilot_signups')`.
