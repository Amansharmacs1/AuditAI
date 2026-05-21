# AuditAI — Demo Flow (Reviewer Walkthrough)

This document provides the exact step-by-step flow to demonstrate all Round 2 features.  
**Estimated time: 5–7 minutes**

---

## Prerequisites

Both servers must be running locally:

```bash
# Terminal 1 — Backend
cd backend
npm run dev
# Expected: "🚀 Server Running Successfully" + "MongoDB Connected ✅"

# Terminal 2 — Frontend  
cd frontend
npm run dev
# Expected: "VITE ready on http://localhost:5173"
```

Alternatively, use the live deployment:
- Frontend: https://audit-ai-nu.vercel.app
- Backend: https://auditai-1.onrender.com

---

## Step 1 — Log In

1. Open `http://localhost:5173/login`
2. Enter your email address
3. Click **Send Magic Link**
4. Check your email inbox → click the verification link
5. You are redirected to the home page (audit form)

---

## Step 2 — Create an Audit

On the audit form:

| Field | Value |
|-------|-------|
| Team Size | 5 |
| Primary Use Case | Coding |
| Tool 1 | Cursor / Pro / $20 / 3 seats |
| Tool 2 | ChatGPT / Team / $30 / 1 seat |

Click **Analyze Spend** → Fill the lead modal → Click **View My Audit Results**

You are redirected to the **public share page** (`/share/:shareId`).

**What to point out:**
- Savings recommendations visible
- AI executive summary
- Pie chart of tool spend
- Copy Link / Twitter / LinkedIn share buttons

Navigate to `/history` — the audit appears as a card with total spend.

---

## Step 3 — Simulate a Price Change

Open `backend/data/pricing.json` in a text editor and change:

```json
// Before
"cursor_pro": { "tool": "Cursor", "plan": "Pro", "monthlyPrice": 20 }

// After
"cursor_pro": { "tool": "Cursor", "plan": "Pro", "monthlyPrice": 25 }
```

Save the file.

---

## Step 4 — Run Stale Audit Detection

```bash
curl -X POST http://localhost:8080/api/detect-changes
```

Expected response:
```json
{
  "totalAuditsChecked": 1,
  "outdatedAudits": 1,
  "updatedAuditIds": ["<audit-id>"]
}
```

---

## Step 5 — View Stale Badge in History

1. Refresh `http://localhost:5173/history`
2. The Cursor Pro audit now shows:
   - **Amber left border** on the card
   - `⚠️ Pricing Updated` banner inside the card
   - `🔄 Re-Audit` yellow button

**What to point out:**
- Regular audits show no badge
- Only the affected audit is flagged
- Button only appears when `isOutdated: true`

---

## Step 6 — Check Email Notification

Check the inbox used for login.

Expected email:
- **Subject:** "Action Required: Price Changes Detected in Your SaaS Stack ⚠️"
- **Body lists:** `Cursor Pro changed from $20 → $25`
- **Button:** "Re-Audit & View Changes" (links to `/audit/:id/re-audit`)

> **Note:** Email is sent once per stale detection cycle. `notificationSent` prevents duplicate emails.

---

## Step 7 — Trigger Re-Audit

1. Click `🔄 Re-Audit` on the stale audit card in History
2. You land on `/audit/:id/re-audit`
3. The page shows the **original audit summary** (spend $50, savings found, 2 tools)
4. Click **🔄 Run Re-Audit**

The page transitions to the **diff view**.

---

## Step 8 — Read the Diff View

Point out each section:

### Savings Delta Hero (dark gradient header)
- **Old Monthly Cost:** $60 (Cursor Pro 3×$20 = $60 shown, ChatGPT $30×1 = part of old total)
- **New Monthly Cost:** $75 (Cursor Pro now 3×$25 = $75)
- **Cost Change:** +$15/mo (highlighted red)
- **Savings Delta:** shows difference in recommendations found

### Pricing Changes (card grid)
- `Cursor Pro: $20 → $25 ↑ +$5/mo per seat` (red background)

### Recommendation Changes
- Grouped sections: ✅ New Findings / ⚡ Updated / 🚫 Resolved / — Unchanged

### Tools Table
- Cursor row shows `$20 → $25 ↑` badge
- ChatGPT row shows `Unchanged` badge

---

## Step 9 — Verify Immutability

1. Go back to `/history`
2. The **original audit** is still there — unchanged, same date, same savings number
3. A **new audit** entry has appeared (the re-audit result) with today's date
4. The new audit has no stale badge

**What to point out:**
> "The original audit is never overwritten. Every re-audit creates a new document. `parentAuditId` on the new record links back to the original. This preserves a complete audit trail."

---

## Step 10 — Demonstrate PDF Download

On any audit in History:
1. Click the `PDF` button
2. A PDF report downloads with:
   - AuditAI branding header
   - Tool spend bar chart
   - Doughnut spend distribution chart
   - Detailed breakdown table
   - Executive summary

---

## Cleanup (After Demo)

Restore `pricing.json` to original values:

```json
"cursor_pro": { "tool": "Cursor", "plan": "Pro", "monthlyPrice": 20 }
```

---

## Summary of Features Demonstrated

| Feature | Where Shown |
|---------|------------|
| Audit creation + Gemini AI summary | Step 2 |
| Public shareable report | Step 2 (share page) |
| Audit history persistence | Step 2 (history page) |
| Immutable pricing snapshot | Step 3 (pricing.json edit has no effect on old audit) |
| Stale detection endpoint | Step 4 |
| Stale badge in UI | Step 5 |
| Email notification | Step 6 |
| Re-audit workflow | Step 7 |
| Diff comparison UI | Step 8 |
| Audit immutability | Step 9 |
| PDF report | Step 10 |
