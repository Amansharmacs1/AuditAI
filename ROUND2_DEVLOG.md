# Round 2 Development Log

## 2026-05-20 10:00 - Assignment Released & Start
Just received the Round 2 prompt. Read through the requirements. The focus is on executing a Re-Audit system, detecting stale price changes, sending consolidated emails, and rendering a comparison diff UI. Starting with a 30-minute planning session to map database schema additions and route structures.

## 2026-05-20 10:30 - Technical Design
Reviewed the Round 1 codebase. Realized that the database model already had `pricingSnapshot`, `isOutdated`, and `pricingChanges` fields. This saves time, but there is no endpoint to fetch a single audit by ID, no endpoint to rerun the engine, and no comparison page on the frontend. Decided to build the backend routes first, then the frontend UI.

## 2026-05-20 11:15 - Implementing Single Audit Endpoint
Created `GET /api/audit/:id` in `backend/routes/auditRoutes.js` to retrieve details of a specific audit. Added owner verification (matching user email from JWT session) to prevent unauthorized access.

## 2026-05-20 12:30 - Designing the Diff Logic
Started writing `diffService.js`. The challenge is organizing recommendations into clean categories (Added, Removed, Updated, Unchanged) based on price changes. Spent time mapping how the rule-based engine behaves when seats are constant but prices increase.

## 2026-05-20 14:00 - Implementing Re-Audit Endpoint
Built the `POST /api/audit/:id/re-audit` route. It fetches the original audit, maps its tool configurations, executes the audit engine using the current rates loaded from `pricing.json`, and records a new Audit document linked by `parentAuditId`. Tested using Postman and confirmed a new document is correctly created.

## 2026-05-20 15:45 - Building the Frontend Diff Page Structure
Started implementing `ReAudit.jsx`. Configured the route `/audit/:id/re-audit` in `App.jsx`. Built the initial state machine to handle the dual states: rendering the original report first with an invitation to re-audit, and rendering the comparison view after the API call completes.

## 2026-05-20 17:30 - Formatting the Savings Delta Hero
Polished the visual design of the comparative header. Styled a dark glassmorphic hero element that displays the Old Monthly Cost, New Monthly Cost, and highlights the Cost Change ($) and Savings Delta prominently.

## 2026-05-20 19:15 - Hit Blocker with Recommendation Comparisons
Stuck on grouping recommendation changes. If a recommendation for "Claude Pro" changes from saving $40 to saving $60, it was appearing as both "Removed" and "Added". Had to refine `diffService.js` to match tools and actions, classifying them as "Updated" rather than duplicates.

## 2026-05-20 20:30 - Slept & Rested
Logged off for dinner and sleep to keep my mind fresh for the UI design. Slept from 21:00 to 05:00.

## 2026-05-21 05:30 - Back to Work: Recommendation Card Rendering
Implemented collapsible cards in the React frontend to display grouped recommendation changes. Set up CSS transitions so identical recommendations are collapsed or muted by default to reduce clutter.

## 2026-05-21 07:15 - Hooking Up Stale Pricing Badges
Edited `History.jsx` to render a yellow warning border and an amber status badge `⚠️ Pricing Updated` for audits where `isOutdated` is true. Added a direct button action to navigate to the Re-Audit page.

## 2026-05-21 09:00 - Testing the Complete Flow
Simulated a price increase in `pricing.json` (Cursor Pro from $20 to $25). Triggered `/api/detect-changes`. The audit was successfully flagged, and the email notification was dispatched.

## 2026-05-21 11:00 - Email Consolidation Fix
Noticed that if a user has multiple audits, `/api/detect-changes` sent multiple separate emails (one per audit). The rubric states: "Don't spam — send one consolidated email per user, not three." Refactored the route logic to group outdated audits by user email and build a consolidated body before sending.

## 2026-05-21 13:00 - Writing Documentation
Prepared the submission assets. Created the professional `README.md` containing overview, tech stack, data flows, and setup instructions. Added detailed notes in `docs/architecture.md` and `docs/demo-flow.md`.

## 2026-05-21 16:30 - Final Checks
Verified the build and cleaned console logs. All tests, route syntax, and client bundle builds are passing without warnings. Ready to package the PR.
