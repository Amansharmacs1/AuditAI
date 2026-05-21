# AuditAI — Devlog

## Round 1 (Steps 1–4)

---

### Day 1 — 2026-05-07
**Hours: ~2**

Set up the project structure. Installed Express, Mongoose, Vite + React. Configured environment variables. Explored Gemini API documentation and tested the `generateContent` endpoint via curl.

---

### Day 2 — 2026-05-08
**Hours: ~5**

Built the dynamic audit form with tool/plan/cost/seat inputs. Wired up the React state for multi-tool entry. Created the `Audit` Mongoose model and the first Express route (`POST /api/audit`). Connected frontend to backend. Got a basic result page rendering raw tool data.

---

### Day 3 — 2026-05-09
**Hours: ~5**

Added email-based magic link authentication. Built `/api/auth/send-link`, `/api/auth/verify`, and JWT session middleware. Protected the audit routes. Linked audits to user emails so every user only sees their own history. Fixed a validation issue with required fields on the Mongoose model.

Also split the Gemini AI response from one large paragraph into structured sections (summary, savings, alternatives). The `runAuditEngine()` rule-based engine took shape here with the first savings detection logic.

---

### Day 4 — 2026-05-10
**Hours: ~6**

Added the lead capture modal before showing audit results. Built the public share system: `nanoid` generates a 10-character `publicShareId` per lead, and `/api/leads/share/:shareId` returns anonymized data. The `ShareResult.jsx` page renders with social share buttons and SEO meta tags.

Integrated EmailJS for sending the audit confirmation email. Added rate limiting on the lead creation endpoint (5 requests per 15 minutes per IP) and a honeypot field for bot protection.

---

### Day 5 — 2026-05-11
**Hours: ~2**

Polished the auth flow. Fixed a session persistence issue — users were getting logged out on refresh because `isSessionAuthenticated()` was checking expiry correctly but the token was read before expiry was set. Cleaned up the logout flow (clear sessionStorage → navigate → reload).

---

### Day 6 — 2026-05-12
**Hours: ~3**

Tested end-to-end flows. Fixed mobile responsiveness issues on the form and result pages. Added PDF download using jsPDF and jsPDF-AutoTable. Improved error states on the history page. Deployed backend to Render and frontend to Vercel.

---

### Day 7 — 2026-05-13
**Hours: ~4**

Finalized Round 1 deployment. Verified production environment variables. Wrote initial documentation files. Tested the full user journey on the live URLs.

---

## Round 2 (Steps 5–6)

---

### Day 8 — 2026-05-21 (Morning)
**Hours: ~3**

**Step 5 — Re-Audit + Diff View**

Started by doing a full codebase inspection to understand what already existed from Round 1: `pricingSnapshot`, `isOutdated`, `pricingChanges`, `changeDetectionService`, `auditEngine`, `pricingService` — all already in place. Identified the gaps: no single-audit fetch route, no re-audit endpoint, no diff service, no diff UI.

Built `backend/services/diffService.js` — compares old and new audits to produce pricing changes, cost delta, savings delta, and categorized recommendation changes (added / removed / changed / unchanged). Added `parentAuditId` to the `Audit` model for re-audit lineage. Added `GET /api/audit/:id` and `POST /api/audit/:id/re-audit` to `auditRoutes.js`.

Both backend routes reuse existing services — no duplication of audit engine logic or pricing service logic. The re-audit route: fetches old → reruns engine → builds diff → saves new document → returns everything in one response.

Created `frontend/src/pages/ReAudit.jsx` — full diff view with savings delta hero, per-tool pricing change cards, grouped recommendation changes, and a tools table with pricing status badges. Added the route `/audit/:id/re-audit` to `App.jsx`. Updated `History.jsx` with the stale badge and Re-Audit CTA button.

Frontend build: `1115 modules transformed, 0 errors`.

---

### Day 8 — 2026-05-21 (Afternoon)
**Hours: ~2**

**Step 6 — Final Polish + Submission Assets**

Rewrote `README.md` with full Round 2 documentation: project overview, feature list, architecture section, tech stack, setup instructions, API endpoint table, demo flow, and engineering tradeoffs section.

Created `docs/architecture.md` with detailed explanations of all four key system flows: pricing snapshot lifecycle, stale detection, re-audit lifecycle, and diff generation logic. Added data model schemas for reference.

Created `docs/demo-flow.md` with exact step-by-step reviewer instructions including curl commands.

Removed debug console spam from `emailService.js`. Cleaned up dead imports across frontend pages. Ran final build verification — all syntax checks pass, `npm run build` succeeds.
