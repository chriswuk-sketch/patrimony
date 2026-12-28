# Patrimony

A personal wealth dashboard built with Next.js. Track your net worth, investments, pension and property value — all stored locally on your machine.

![Next.js](https://img.shields.io/badge/Next.js-black?logo=next.js) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38bdf8?logo=tailwindcss&logoColor=white) ![Recharts](https://img.shields.io/badge/Recharts-22c55e)

---

## Features

- **Overview** — Net worth, what changed since the last earlier month and why (money paid in, market movement, home value, mortgage repaid), accessible versus locked-up wealth, a stacked area chart, and a breakdown into cash, housing and equities (investments and pensions together). Switch between nominal and inflation-adjusted figures (ONS CPIH). Each monthly update adds that month's snapshot (saving again in the same month replaces it), and you can import earlier history via CSV.
- **Tax-year allowances** — How much of your ISA and pension allowances you have used, what is left before 5 April, and unused pension allowance from earlier years. You enter the totals paid in; tax relief on payments from your bank account is added for you.
- **Accounts** — Cash, ISA, and pension holdings with live prices pulled from Yahoo Finance, or from Scottish Widows for its pension funds.
- **Monthly update** — Type in your savings and the fund units you hold. ISA and pension values (units × live price) and the mortgage balance (from the repayment schedule) are worked out for you to check, and the form shows net worth before and after. The property value is filled in from the Land Registry estimate if you have chosen to use it; otherwise your last figure stays. If a value can't be calculated, the last one is kept and the form says why.
- **Pension** — Project your pension pot to retirement with contribution modelling, year-on-year growth assumptions, and real-value (inflation-adjusted) output. Your settings are saved.
- **Property** — Estimate your property's current value using the UK Land Registry House Price Index, with a 12-month projection and full equity breakdown (capital repaid vs. price appreciation). Choose whether that estimate or your own figure counts towards net worth; once you use the estimate, each monthly update fills in the latest one for you to confirm. If you own the home with someone else, enter your part of the deposit and only your share of the equity counts.
- **Projection** — Net worth in future years in a low, a central and a high scenario, combining cash, ISA, pension, home value and mortgage. Every rate and monthly contribution can be edited, and a table splits the result into today's value, money paid in and growth.
- **Backups** — After each monthly update, a dated copy of your data goes to your Google Drive folder. You can restore any of them in the app.
- **Guide** — A short user guide: first-time setup, the monthly routine, and what each tab does.

## Stack

- [Next.js](https://nextjs.org/) (App Router)
- [Tailwind CSS](https://tailwindcss.com/)
- [Recharts](https://recharts.org/)
- Data stored locally in `/data/*.json`, with optional backups to your own Google Drive

## Getting Started

1. Clone the repo

  bash
  git clone https://github.com/chriswuk-sketch/patrimony.git
  cd patrimony

2. Install dependencies


  npm install

3. Set up your data files

  Copy the example data files and edit them with your own figures:
  
  
  cp data/wealth.example.json data/wealth.json
  cp data/history.example.json data/history.json

4. Run the development server


  npm run dev
  Open http://localhost:3000 in your browser.

## Desktop shortcut (Windows)

Run this once in the project folder:

    npm run shortcut

It puts a **Patrimony** icon on your desktop. Double-click it to start the app and open it in its own window (Edge, or Chrome if Edge is missing). The app stops a few seconds after you close that window. A minimised console window sits in the taskbar while it runs.

- Each time you open it, it first fetches the latest version from GitHub and installs any new packages. This only happens on the `master` branch and never touches your figures. If you are offline, or your own code changes block the update, it opens the version you already have.
- If you move the project folder, run `npm run shortcut` again.
- The app started this way is reachable only from your own computer, not from other devices on your network.

## Backups

Backups need [Google Drive for desktop](https://www.google.com/drive/download/), which uploads the files; the app itself never signs in to Google. Press **Set up backups** in the app and confirm the folder. Any other synced folder works too.

- Each backup is one file, `Patrimony backups/patrimony-<date>_<time>.json`, holding every data file. It is not encrypted. Old backups are never deleted.
- A monthly update makes a backup. Other changes don't, so use **Backups > Back up now** after them.
- If a backup fails, the update is still saved and the app shows a message until a backup succeeds. The app can tell that the file reached the folder, not that Google Drive has uploaded it.
- To restore, open **Backups** at the bottom of the page. The current files are first copied to `data/before-restore-<date>_<time>`. On a new computer, the app offers this when it finds no data.

## Data & Privacy
All data is stored in the /data folder on your own machine. These files are excluded from git via .gitignore and will never be committed or pushed to GitHub. The app makes four external network requests:

Yahoo Finance — to fetch live prices for holdings you configure (optional)
Scottish Widows' fund price service — to look up an ISIN that Yahoo Finance doesn't know (optional)
Land Registry HPI SPARQL endpoint — to fetch house price index data for your local authority (optional, Property tab only)

Office for National Statistics — to fetch the CPIH price index, only when you switch to inflation-adjusted figures
If you turn on backups, copies of your data also go to the folder you choose. No personal data is transmitted anywhere else.

## Notes
- The Land Registry HPI endpoint can take up to 30 seconds to respond. Results are cached in localStorage for 24 hours.
- HPI data typically lags the current date by 2–3 months.
- Some smaller local authority districts may not have their own HPI data — try searching at county level instead
- The mortgage calculation assumes a fixed rate, level payments from the month after purchase, and no overpayments. Correct the balance by hand if yours differs.
- Inflation-adjusted figures use CPIH (ONS series L522, not seasonally adjusted) in the prices of the latest update's month. Months the ONS has not published yet are estimated by carrying the latest 12-month rate forward. The index is cached in `data/inflation.json` for a day, and an older copy is used if the ONS can't be reached.
- Shared ownership: your share of the equity (value minus mortgage) is (your deposit + capital repaid) ÷ (both deposits + capital repaid). All capital repaid counts as yours. The rule is in `src/lib/ownership.js`.
- Projection: the central rates start at 2% inflation, 3% interest on cash, 2% home price growth, and the Pension tab's growth rate for pension and ISA. The low and high ones are 1 point either side for cash, 2 for the home and 3 for investments. These are judgements, so edit them. The rules are in `src/lib/projection.js`.
- Contributions are the change in units at the average of the two months' prices, so the split between money paid in and market movement is only as good as the units you enter.
- Holdings priced in a currency other than pounds are not converted. An ISIN can resolve to a dollar listing (IE00BK5BQT80 gives VWRA.L), so enter the ticker of the pound listing (VWRP.L) instead.
- ISA and pension limits are stored by tax year in `src/lib/allowances.js`. Add the new year each spring; until then the app uses the latest known limits and says so.
- Live prices require a valid ticker symbol (e.g. VWRP.L) or ISIN resolvable via Yahoo Finance. A ticker without an exchange is tried as typed, then in London (VWRP becomes VWRP.L).
- Scottish Widows pension funds are priced by ISIN from the service behind the provider's [price page](https://www.scottishwidows.co.uk/funds.html), usually the previous working day's price. It is not a documented API and may stop working; the update then keeps the last value and says so. The code is in `src/lib/scottishWidows.js`.

