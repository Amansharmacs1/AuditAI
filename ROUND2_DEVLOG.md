# Round 2 Development Log

## 2026-05-20 10:00 - Start and planning
Got the Round 2 prompt. Read through the guidelines. We have 36 hours to build this. I need to make audits live, detect price updates, consolidate emails, and build a diff view. Taking 30 mins to map out database schemas, check how pricing snapshots are structured, and plan the route layouts before coding.

## 2026-05-20 10:30 - Digging into codebase
Inspecting the Round 1 code. Looks like my Round 1 self already put `pricingSnapshot`, `isOutdated`, and `pricingChanges` into the database model. That saves some time. But there is no endpoint to fetch a single audit by its ID, no route to regenerate an audit, and no front-end pages for comparing things. I'll start with backend routes first.

## 2026-05-20 11:15 - Adding single audit route
Created `GET /api/audit/:id` in `backend/routes/auditRoutes.js` so the frontend can load a specific report. I made sure to check `req.user.email` against the audit's `userEmail` to keep things private.

## 2026-05-20 12:30 - Sketching the diff logic
Started writing `diffService.js`. Figuring out how to group recommendations was harder than I thought. I need to compare old recommendations against new ones and group them into categories (New, Updated, Resolved, Unchanged). Spending some time drawing out how the object comparisons should look.

## 2026-05-20 14:00 - Writing the re-audit route
Added the `POST /api/audit/:id/re-audit` route. It grabs the original audit, reads the tool list and seats, runs the audit calculation engine using the new prices in `pricing.json`, saves a brand new audit with a `parentAuditId` pointing to the original, and calls my diff service. Tested it with curl and it returns the expected JSON payload.

## 2026-05-20 15:45 - Building ReAudit frontend page
Created `ReAudit.jsx` and added `/audit/:id/re-audit` to my React Router config. Built a state handler for the page: it first shows the original audit details with a "Run Re-Audit" button, then swaps to the comparison view once the user triggers the re-audit call.

## 2026-05-20 17:30 - Styling the cost delta header
Wanted to make the diff view look premium. Styled a dark glassmorphic banner at the top of the comparison page showing Old Monthly Cost, New Monthly Cost, the absolute Cost Change, and the Savings Delta. Looks clean and responsive.

## 2026-05-20 19:15 - recommendation grouping bug
Ran into a bug while testing the diff page. If Claude Pro savings changed from $10 to $15, it showed up as "Claude Pro removed" and "Claude Pro added" instead of "Claude Pro updated". Had to refine my comparison loop in `diffService.js` to match by tool name and action type. Fixed it.

## 2026-05-20 20:30 - Sleeping
Shutting down the laptop for the night to get some sleep. I'll pick up the rest of the frontend styling tomorrow morning. Slept from 21:00 to 05:00.

## 2026-05-21 05:30 - Collapsible recommendations UI
Back at it. Implemented collapsible cards for the recommendation groups in `ReAudit.jsx`. By default, I made unchanged recommendations start collapsed to keep the focus on what actually changed.

## 2026-05-21 07:15 - Adding warning badges to history page
Updated `History.jsx` to render a yellow border and a `⚠️ Pricing Updated` warning badge on audit cards where `isOutdated` is true. Added a "Re-Audit" button that links directly to the comparison page.

## 2026-05-21 09:00 - End-to-end local testing
Changed Cursor Pro from $20 to $25 in my local `pricing.json` and triggered the `/api/detect-changes` route. Checked my database: the audit was correctly flagged as outdated. Received the notification email via EmailJS successfully.

## 2026-05-21 11:00 - Refactoring email spam issue
Realized that if a user has 4 audits, running change detection sends them 4 separate emails. The rubric says "Don't spam — send one consolidated email per user". Refactored `changeRoutes.js` to group outdated audits by email first, and send a single email with a formatted list of all stale audits and links. Much better.

## 2026-05-21 13:00 - Documentation
Writing documentation. Completed `README.md` and added files in the `docs` folder.

## 2026-05-21 16:30 - Pushing to Github
Did a final build check (`npm run build` is passing). Created the `round-2-reaudit` branch, committed all changes, and pushed to GitHub. Ready to submit!
