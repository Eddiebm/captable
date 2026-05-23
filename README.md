# COARE Holdings — Equity Management System v2

Confidential internal tool. Set `VITE_ACCESS_CODE` in Vercel environment variables.

## What's in this app

11 tabs:
- Cap table — all holders, ownership %, quick Exercise/Transfer buttons per row
- Option exercise — converts options to common shares, cancels old cert, issues new one
- Stock transfer — gift, sale, estate, pledge — full chain of title
- Preferred stock — define classes with liquidation preferences and anti-dilution terms
- Waterfall — model exit payouts at any acquisition value across all share classes
- Certificates — issue, view (printable), cancel
- 409A / Valuation — 4-method calculator + valuation history
- Vesting — real-time cliff and schedule tracking per option holder
- Dilution — scenario modeling current → seed → series A with pie chart
- Rounds — financing round tracker
- Audit log — immutable record of every action

## Push to GitHub (3 commands)

```bash
cd coare-deploy
git init
git add .
git commit -m "COARE Equity Management System v2"
git remote add origin https://github.com/YOUR_USERNAME/coare-equity.git
git push -u origin main
```

Then: vercel.com → New Project → Import from GitHub → coare-equity → Deploy

## Deploy directly with Vercel CLI

```bash
npm install -g vercel
npm install
vercel
```

## Change access code

Set `VITE_ACCESS_CODE` as an environment variable in Vercel (or in a local `.env` file), then redeploy.

## Data storage

All data persists in browser localStorage. Device-specific.
For multi-device sync, upgrade to Vercel KV when ready.

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · Vercel
