# GBP ⇄ INR Lab

An interactive, no-dependency web app for anyone living between Britain and India:

1. **Send money** — what a transfer really costs in both directions (GBP → INR and INR → GBP),
   ranked by what actually lands in the recipient's account, not by the headline fee.
2. **Tax & take-home** — the same salary run through the UK 2026/27 system and India's
   FY 2026–27 slabs, with band-by-band breakdowns and a side-by-side keep rate.
3. **Six months** — daily GBP/INR history with hover readouts, high/low/average, month-by-month
   changes, and an indexed chart showing how the pound and rupee moved against the dollar and
   against the median of 30 currencies.
4. **World ranking** — all 30 tracked currencies ranked by how much value they gained or lost
   against the US dollar over the last six months, with the winners called out.

Everything is plain HTML, CSS and JavaScript. No framework, no build step, no API keys.

## Run it

```bash
# simplest: open the file
open index.html          # macOS  (start index.html on Windows, xdg-open on Linux)

# or serve it
python3 -m http.server 8000
# → http://localhost:8000
```

It also works straight from `file://` because the data ships as a JavaScript file.

## What's in here

| Path | Purpose |
| --- | --- |
| `index.html` | Markup for the four tabs |
| `styles.css` | All styling, responsive down to phones |
| `app.js` | Rates, transfer maths, tax engines, SVG charts, ranking |
| `data/history.js` | The exchange-rate data ([ECB reference rates](https://frankfurter.dev)) |
| `tools/fetch-rates.mjs` | Re-downloads the last six months and rewrites `data/history.js` |
| `show-project.sh` | Prints this project's structure and landmarks |
| `publish-to-github.sh` | Creates the GitHub repo and pushes it |
| `LICENSE` | MIT |

## The data

- **GBP/INR:** 132 daily observations, 2 Jun 2026 → 2 Dec 2026.
- **World:** the 29 currencies the ECB quotes against the dollar, weekly, same window.
- Source: European Central Bank reference rates, via the free [Frankfurter](https://frankfurter.dev) API.
  ECB rates are indicative and published on working days — not dealing rates.

Refresh it whenever you like (needs Node 18+):

```bash
node tools/fetch-rates.mjs
```

That rewrites `data/history.js` with a fresh six-month window. Nothing else needs changing.

## How the numbers work

**Transfer cost.** A provider charges a fee *and* gives you a worse rate than mid-market:

```
fee       = amount × feePct + feeFlat
received  = (amount − fee) × rate × (1 − marginPct)
cost      = amount − received / rate        (in the currency you sent)
```

Edit the `ROUTES` array in `app.js` to put in the fees and markups you actually see at checkout.
They are realistically-sized samples, not live quotes, and they differ by corridor and payment method.

**UK tax (2026/27, England/Wales/NI).** £12,570 personal allowance (tapered £1 per £2 above
£100,000), 20% to £50,270, 40% to £125,140, 45% above; employee National Insurance 8% between
£12,570 and £50,270 then 2%.

**India tax (FY 2026–27).** New regime slabs: nil to ₹4L, then 5/10/15/20/25% per ₹4L band,
30% above ₹24L; ₹75,000 salaried standard deduction; §87A rebate up to ₹60,000 (nil tax up to
₹12L taxable, with marginal relief); 4% cess; surcharge on very high incomes. The old regime is
one click away.

Neither model includes student loans, pension contributions, HRA or other deductions, so treat
the output as a close estimate rather than tax advice.

**TCS on outbound remittances.** India collects 20% TCS on LRS remittances above ₹10,00,000 in a
financial year (creditable against income tax). It is explained in the app but deliberately not
added to the fee ranking — it is a cash-flow cost, not a loss.

## Publish it to GitHub

With the [GitHub CLI](https://cli.github.com) installed and `gh auth login` done once:

```bash
./publish-to-github.sh                 # creates "gbp-inr-lab"
./publish-to-github.sh my-name --private
```

Or by hand:

```bash
git init -b main
git add -A
git commit -m "GBP/INR lab: transfer costs, tax, six months of rates"
gh repo create gbp-inr-lab --public --source=. --remote=origin --push
```

For a live URL: **repo → Settings → Pages → Source: Deploy from a branch → main / (root) → Save**.
It appears at `https://<username>.github.io/gbp-inr-lab/`.

## Licence

MIT — see `LICENSE`.
