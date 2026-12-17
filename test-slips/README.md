# Test slips

Fake bank slips for trying the automatic slip check in **test mode**, with no real money.
Each one carries a QR code with its transfer details, which the test-mode slip reader decodes from the photo,
the same way a real slip service reads the QR code on a real bank slip.

**Before you start:** open the owner dashboard (PIN `1234`) → **Settings** → set the **PromptPay number** to
`0812345678` and keep the **deposit** at **฿100**. The slips are made out to that number and amount.

Then book a court on the player page and, on the payment screen, use **Attach your transfer slip** to upload a file.
Each file has its expected result printed on it.

| File | What's on it | Expected result |
|---|---|---|
| `01-correct-a.png`, `-b`, `-c` | ฿100 to xxx-xxx-5678 | **Booked automatically**, no owner step |
| `01-correct-a.png` again, for a second booking | the same transfer reference | Owner checks: *already used for another booking* |
| `02-wrong-amount-50.png` | ฿50 | Owner checks: *the slip shows ฿50, but the deposit is ฿100* |
| `03-wrong-account.png` | ฿100 to someone else (xxx-xxx-9999) | Owner checks: *the money went to a different account* |
| `04-old-slip.png` | ฿100, dated 5 January 2026 | Owner checks: *the slip is from before this booking* |
| `05-unreadable.png` | QR code cut off | **Booked automatically**: in test mode any photo the mock can't read counts as a correct slip |

Each correct slip works once. To reuse them, use **Settings → Reset test data** on the owner dashboard.

These files only work in test mode. In live mode, slips are read by the real slip service (see the main README,
"Automatic slip check"), which would reject them because they aren't real bank transfers.
