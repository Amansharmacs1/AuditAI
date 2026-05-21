## What this PR does
I built a re-audit and diff view system for AuditAI to handle SaaS price changes dynamically. Now, when a vendor updates their subscription prices (like Cursor going from $20 to $25), the system flags the user's saved audits as stale, sends them a single consolidated email showing what changed, and lets them run a fresh audit. They can then see a side-by-side comparison page showing exactly how the price change affects their monthly cost and their recommendations.

## Why
SaaS rates change all the time, which means a cost audit you ran three months ago is probably wrong today. If a user makes subscription decisions based on stale data, they end up wasting money. I wanted to build a way to keep audits "live" without modifying historical data, so users can see the historical trail but easily compare their old report to current market prices in one click.

## How it works
Here is how I wired everything together:
- **Snapshots**: Every time someone runs an audit, I save the exact price-per-seat of every tool at that moment as a `pricingSnapshot` inside the MongoDB document. This makes the audit immutable.
- **Change Detection (`POST /api/detect-changes`)**: I wrote a service that scans all saved audits and compares their snapshots against the current `pricing.json` file. If a price moved, I mark `isOutdated: true` and write what changed to `pricingChanges`.
- **Anti-Spam Emailing**: If a user has multiple audits flagged as stale during a scan, my route groups them by their email address and sends a single consolidated email using EmailJS, listing each audit's changes and respective re-audit links.
- **Re-Audit Endpoint (`POST /api/audit/:id/re-audit`)**: This fetches the original audit, reruns the recommendations engine with the exact same tool list/seat count but using current pricing, and saves a brand new audit linked via `parentAuditId`.
- **Diff Comparison UI (`/audit/:id/re-audit`)**: Renders a clean comparison page. It shows a big savings delta hero header, tool cards highlighting the price changes (e.g. Cursor Pro $20 -> $25), and lists recommendations grouped into new, updated, resolved, or unchanged categories.

```
[Change prices in pricing.json] -> [Call /api/detect-changes] -> [Consolidated email sent]
                                                                        |
[UI displays yellow stale warning badge] <-------------- [User clicks email link]
           |
[Click "Run Re-Audit" on ReAudit page]
           |
[POST /api/audit/:id/re-audit runs, saves new audit, and returns diff payload]
           |
[Frontend renders comparison page with Savings Delta, Price Badges, and categorized recs]
```

## What I cut
- **Unsubscribe link**: I decided to skip building an email preference center. It would have required schema changes and additional routes, and I wanted to focus 100% of my time on getting the side-by-side diff UI right.
- **Auto-run cron worker**: I didn't set up a live cron service. I decided a manual trigger (`POST /api/detect-changes`) is much easier to test and verify for a demo, plus it avoids running up Gemini API costs in the background.
- **Interactive chart diffs**: I originally wanted to show side-by-side charts of the old vs new spend distributions, but getting the alignment responsive in CSS took too long, so I cut it in favor of a clean, responsive stats hero.

## How to test it manually
1. Log in via `http://localhost:5173/login` and submit an audit with Cursor Pro (3 seats) and ChatGPT Team (1 seat) at `http://localhost:5173`.
2. Head to `/history` and verify your new audit is saved.
3. Open `backend/data/pricing.json` in your editor and change `cursor_pro`'s `monthlyPrice` from `20` to `25`.
4. Trigger the change detection scan: `curl -X POST http://localhost:8080/api/detect-changes`.
5. Check your inbox. You should receive a single email showing the Cursor Pro price increase and a link to re-run the audit.
6. Refresh your `/history` page. The card will show a yellow warning border and a `⚠️ Pricing Updated` badge.
7. Click the yellow `Re-Audit` button on the card, then click `Run Re-Audit` on the page to view the full cost and recommendation diff.

## What's tested
- **Manual testing**: I tested the full user loop end-to-end (audit creation -> local pricing edit -> detection api -> email delivery -> clicking the re-audit link -> diff comparison page).
- **Automated tests**: Since the starter repo didn't have a test suite configured, I prioritized manual integration testing under time constraints.
- **What I'd test first if I had more time**:
  1. Unit tests for `diffService.js` to verify recommendation groupings (e.g. making sure updated recommendations are classified correctly instead of showing up as duplicates).
  2. Integration tests for the consolidated email logic to guarantee a user never gets spammed with multiple emails.
  3. Responsive UI testing on mobile browsers for the Re-Audit page.

## Open questions / risks
- **Scaling the detection loop**: If the database grows to thousands of audits, running `Audit.find({})` and scanning them in memory will get slow. I'd need to paginate the query or run it as a background worker queue in production.
- **Email rate limits**: Using EmailJS REST API directly inside the route is fine for a demo, but if the API fails or hits its limit, it logs an error. For production, I'd throw this into a background message queue (like BullMQ) to retry failed sends.
