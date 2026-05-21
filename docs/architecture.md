# AuditAI — Architecture Notes

## Overview

AuditAI is a full-stack MERN application with four distinct system responsibilities:

1. **Audit generation** — collecting user input, running the rule-based savings engine, calling Gemini AI
2. **Snapshot storage** — persisting immutable pricing data alongside each audit record
3. **Stale detection** — comparing historical snapshots to current pricing without touching existing records
4. **Re-audit + diff** — regenerating recommendations and surfacing a structured comparison to the user

Each responsibility maps to a specific service file, keeping concerns clearly separated.

---

## 1. Pricing Snapshot Lifecycle

**Problem:** SaaS vendors change pricing regularly. If we displayed old audits using live pricing data, the numbers shown to users would silently change over time — an audit that said "save $20/mo" could start showing "$5/mo" months later with no explanation.

**Solution:** At the moment an audit is created, `pricingService.createPricingSnapshot(tools)` reads `pricing.json` and captures the exact `monthlyPrice` for each `tool_plan` key used in that audit. This snapshot is stored on the `Audit` document under `pricingSnapshot` and is never updated.

```
Audit creation
  → tools array → getPricingKey(tool, plan)
  → read pricing.json → capture monthlyPrice per key
  → store as pricingSnapshot: { "cursor_pro": { monthlyPrice: 20, seats: 3, totalCost: 60 } }
```

**Key file:** `backend/services/pricingService.js`

---

## 2. Stale Detection Flow

**Problem:** When a vendor raises prices, users with existing audits don't know their recommendations are now based on outdated numbers.

**Solution:** `POST /api/detect-changes` compares every stored `pricingSnapshot` against the current `pricing.json` using `comparePricingSnapshots()`. When a difference is found, the audit is marked `isOutdated: true` and the specific changes are stored in `pricingChanges`. A one-time email notification is sent (guarded by `notificationSent` flag).

```
POST /api/detect-changes
  → load pricing.json
  → for each Audit with a pricingSnapshot:
      comparePricingSnapshots(snapshot, currentPricing)
        → for each key in snapshot: compare oldPrice vs newPrice
        → collect differences into changes{}
      if changes found:
        → audit.isOutdated = true
        → audit.pricingChanges = changes
        → if !audit.notificationSent:
            send stale email
            audit.notificationSent = true
      audit.lastCheckedAt = now
      await audit.save()
```

**Why not auto-trigger re-audit here?** Detection is a cheap read-compare operation. Re-auditing involves the audit engine and optionally the Gemini API — expensive and intentional. They are intentionally separated. Detection can run frequently; re-audit only runs on user demand.

**Key files:** `backend/services/changeDetectionService.js`, `backend/routes/changeRoutes.js`

---

## 3. Re-Audit Lifecycle

**Problem:** After a stale audit is detected, the user needs to see fresh recommendations and understand what specifically changed.

**Solution:** `POST /api/audit/:id/re-audit` re-runs the full audit pipeline using the same user data (same tools, same seats) but against the current `pricing.json`. It creates a brand new `Audit` document, linked to the original via `parentAuditId`. The original is never modified.

```
POST /api/audit/:id/re-audit
  → fetch old Audit (verify req.user.email === audit.userEmail)
  → load current pricing.json
  → re-enrich tools: same tool/plan/seats, recompute totalCost
  → runAuditEngine(enrichedTools)       ← savings rules engine
  → createPricingSnapshot(enrichedTools) ← new snapshot at current prices
  → buildReAuditDiff(oldAudit, newAudit, currentPricing)
  → save NEW Audit { parentAuditId: oldAudit._id }
  → return { oldAudit, newAudit, diff }
```

**Why create a new document?** Historical audits are immutable. Overwriting the original would make comparison impossible and destroy the audit trail. Every re-audit is a new record — the user's history grows, not overwrites.

**Key files:** `backend/routes/auditRoutes.js`, `backend/services/diffService.js`

---

## 4. Diff Generation Logic

`diffService.buildReAuditDiff()` produces all data the frontend needs for the diff view:

| Field | Description |
|-------|-------------|
| `pricingChanges` | Raw key→`{oldPrice, newPrice, difference}` from `comparePricingSnapshots` |
| `toolsAffected` | Human-readable list with `displayName`, old/new price |
| `oldMonthlyCost` | Sum of `totalCost` from original audit tools |
| `newMonthlyCost` | Recalculated using current `pricing.json` prices × same seats |
| `costDelta` | `newMonthlyCost - oldMonthlyCost` (positive = price increase) |
| `oldSavings` / `newSavings` | `totalSavings` from each audit |
| `savingsDelta` | `newSavings - oldSavings` |
| `addedRecs` | Recommendations in new audit not present in old |
| `removedRecs` | Recommendations in old audit not present in new |
| `changedRecs` | Present in both but savings amount differs |
| `unchangedRecs` | Present in both with identical savings |

**Key file:** `backend/services/diffService.js`

---

## 5. Authentication Design

AuditAI uses **magic link authentication** — no passwords stored.

```
User enters email
  → POST /api/auth/send-link
    → find or create User record
    → sign JWT { email, type: "verify", expiresIn: 10m }
    → send email with link: /verify/<token>

User clicks link
  → POST /api/auth/verify
    → verify JWT, check type === "verify"
    → issue new JWT { email, type: "session", expiresIn: 5m }
    → store in sessionStorage

All protected routes
  → authMiddleware reads Authorization: Bearer <token>
  → verify JWT, check type === "session"
  → attach req.user = { email }
```

Session tokens expire in 5 minutes — this keeps demo sessions short and avoids long-lived credential exposure. For production, this should be extended with refresh token support.

---

## 6. Data Models

### Audit
```js
{
  userEmail: String,           // owner
  tools: [{ tool, plan, cost, seats, totalCost }],
  totalSavings: Number,
  recommendations: [{ tool, action, savings, reason }],
  summary: String,             // AI-generated executive summary
  pricingSnapshot: Mixed,      // { "cursor_pro": { monthlyPrice, seats, totalCost } }
  isOutdated: Boolean,         // set by stale detection
  pricingChanges: Mixed,       // { "cursor_pro": { oldPrice, newPrice, difference } }
  lastCheckedAt: Date,
  notificationSent: Boolean,
  parentAuditId: ObjectId,     // null for original; set on re-audits
  createdAt, updatedAt         // Mongoose timestamps
}
```

### Lead
```js
{
  userEmail, fullName, companyName, role, teamSize,
  tools, totalSpend, totalSavings,
  recommendations, aiSummary,
  publicShareId: String,       // nanoid(10) — unique share URL key
  pricingSnapshot: Mixed,
  createdAt, updatedAt
}
```

### User
```js
{
  email: String,   // unique identifier, lowercase
  createdAt, updatedAt
}
```
