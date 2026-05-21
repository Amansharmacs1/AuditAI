## What this PR does
This PR implements a robust **Re-Audit & Diff Comparison** pipeline for AuditAI to handle SaaS price changes dynamically. It introduces real-time detection of stale audits (comparing immutable historical pricing snapshots against the current canonical rates), groups notifications to prevent spamming users who own multiple reports, and delivers a premium side-by-side comparative UI to visualize pricing changes, cost deltas, and shifting optimization recommendations.

## Why
SaaS subscription pricing is highly fluid; auditing a stack once creates a static report that quickly becomes stale when vendor rates shift. By introducing automated stale-audit flagging and user-friendly comparison tools, IT managers and individuals can continuously optimize their SaaS spending without starting audits from scratch. The system is built on the core assumption that historical records must remain immutable to preserve compliance and audit trails, while comparison should be frictionless and highly visual.

## How it works
The feature is integrated directly into the existing MERN architecture:
- **Pricing Snapshotting**: When an audit is created, `pricingService.js` captures the exact current rates from `pricing.json` and embeds them as an immutable sub-document on the `Audit` record.
- **Stale Detection Endpoint (`POST /api/detect-changes`)**: A manual trigger or automated schedule scans all database audits. The `changeDetectionService.js` compares snapshots with current `pricing.json` rates. If a difference is found, the audit is marked `isOutdated: true` and the changes are stored.
- **Consolidated Notifications**: Instead of spamming users, the route consolidates all outdated audits per user email into a single, clean transactional notification with direct action links.
- **Re-Audit Engine & Lineage (`POST /api/audit/:id/re-audit`)**: Regenerates the audit using identical user seat configuration but fresh pricing, saving a new record linked via `parentAuditId` to preserve complete audit lineage.
- **Side-by-Side Diff UI (`/audit/:id/re-audit`)**: Renders old vs new costs, savings deltas, per-tool pricing shifts, and groups changes into interactive cards (New Savings, Updated, No Longer Applicable, Unchanged).

```
[Edit pricing.json] → [POST /api/detect-changes] → [Consolidated Email sent] 
                                                                ↓
[Frontend History Page: yellow stale badge] ← [Click Email link or History CTA]
           ↓
[View original audit & click "Run Re-Audit"]
           ↓
[POST /api/audit/:id/re-audit] → [Save new Audit & return comparison diff]
           ↓
[Render ReAudit.jsx: Savings Delta Hero, Pricing Changes, Shifting Recommendations]
```

## What I cut
- **Automatic Unsubscribe Links**: While valuable for production, the complexity of subscription preference models was cut to prioritize building the comparison engine and the complex React diff views within the 36-hour window.
- **Admin Dashboard for Stale Audits**: A centralized dashboard tracking total emails sent, click rates, and stale counts was cut to focus entirely on the core user experience.
- **Live Cron Worker**: Setting up a production cron system (e.g., Vercel Cron or BullMQ) was skipped in favor of a manual `POST /api/detect-changes` endpoint to minimize third-party service dependencies.

## How to test it manually
1. **Login & Audit**: Log in via `http://localhost:5173/login`, and generate an audit with Cursor Pro (3 seats) and ChatGPT Team (1 seat) at `http://localhost:5173`.
2. **Verify History**: Go to `/history` to confirm your audit appears with normal status.
3. **Trigger Price Change**: Open `backend/data/pricing.json` and change `cursor_pro`'s `monthlyPrice` from `20` to `25`.
4. **Run Detection**: Make a POST request to `http://localhost:8080/api/detect-changes` (e.g., using curl: `curl -X POST http://localhost:8080/api/detect-changes`).
5. **Verify Notification**: Confirm you receive a consolidated email detailing the pricing shift, containing a direct action link.
6. **Compare Diff**: Check `/history` to see the `⚠️ Pricing Updated` badge, click `Re-Audit`, click `Run Re-Audit` on the comparison page, and view the side-by-side diff.

## What's tested
- **Manual Verification**: End-to-end user flow verified from local and production endpoints.
- **Automated Tests**: No pre-existing testing framework was configured in the starter repository. Due to the 36-hour limit, automated suite setup was cut.
- **What I'd test first**:
  1. Unit tests for `diffService.buildReAuditDiff` to verify cost and recommendation classification logic under varying price shifts.
  2. Integration tests for `/api/detect-changes` validating consolidation groupings and preventing email spamming.
  3. UI testing on the Re-Audit page checking collapsible sections and responsive grids.

## Open questions / risks
- **Email Delivery Reliability**: If the EmailJS quota is exceeded or the service is down, notification fails. A message queue (e.g., BullMQ) with retries would be needed in production.
- **Data Volume Scale**: Running `Audit.find({})` inside `/api/detect-changes` checks every record in memory. For thousands of audits, this would trigger performance degradation; pagination or a cursor-based approach is required.
