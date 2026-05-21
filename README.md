# AuditAI — Round 2

**AI-powered SaaS cost optimization platform with persistent audits, real-time stale detection, and a full re-audit diff view.**

> Built for the Credex Web Development Assignment 2026 · Round 2

---

## 🔗 Live Links

| | URL |
|--|--|
| **Frontend** | https://audit-ai-nu.vercel.app |
| **Backend API** | https://auditai-1.onrender.com |
| **Repository** | https://github.com/Amansharmacs1/AuditAi |
| **Demo Video** | https://youtu.be/oWaZPdqX1nI |

---

## 📌 Project Overview

SaaS tool prices change frequently. A ChatGPT audit from three months ago may now be completely wrong — Cursor Pro went from $20 to $25, Claude Team changed its minimum seat requirements. Without a way to track these shifts, users make decisions based on stale data.

**AuditAI solves this in three parts:**

1. **Audit** — Users enter their AI tools, plans, seat counts, and monthly costs. The backend audit engine identifies savings opportunities (plan downgrades, seat consolidation, redundant subscriptions) and Gemini AI generates a personalized executive summary.

2. **Detect** — Every saved audit stores an immutable pricing snapshot at the time of creation. A stale detection engine compares these snapshots against the current `pricing.json` source of truth. When prices change, affected audits are flagged and users are notified via email.

3. **Re-Audit** — Users can trigger a fresh audit from any flagged record. The engine reruns with updated pricing, a new audit document is created (original preserved), and a structured diff view shows exactly what changed: old vs new cost, pricing changes per tool, savings delta, and recommendation shifts.

---

## ✅ Round 2 Features

### 1. Audit Persistence
Every submitted audit is saved to MongoDB as an immutable document (`Audit` model). Authenticated users can view their full history, expand individual audits, download PDF reports, and delete records.

### 2. Immutable Pricing Snapshots
At the moment of audit creation, the exact price per seat for every tool/plan combination is captured and stored in the `pricingSnapshot` field. This means historical audits always reflect the cost reality at the time they were run — not today's prices.

### 3. Stale Audit Detection
`POST /api/detect-changes` compares every stored `pricingSnapshot` against the current `backend/data/pricing.json`. Audits where any price has changed are marked `isOutdated: true` and the specific changes are stored in `pricingChanges` (key → `{ oldPrice, newPrice, difference }`).

### 4. Email Notifications
When a stale audit is detected for the first time (and `notificationSent` is `false`), the system sends a transactional email listing exactly which tools changed prices and a direct link to re-audit. EmailJS handles delivery with graceful failure — a failed email never crashes the detection endpoint.

### 5. Re-Audit Workflow
`POST /api/audit/:id/re-audit` fetches the original audit, reruns the audit engine with the same tool data but current pricing, saves a **new** Audit document linked to the original via `parentAuditId`, and returns a structured diff. The original audit is never modified.

### 6. Diff Comparison UI (`/audit/:id/re-audit`)
The Re-Audit page shows:
- **Savings Delta Hero** — Old cost → New cost → difference prominently displayed
- **Pricing Changes** — Per-tool cards showing `$20 → $25 ↑ +$5/mo per seat`
- **Recommendation Changes** — Grouped into: New Findings / Updated Savings / No Longer Applicable / Unchanged
- **Tools Table** — With pricing status badges per row
- **CTAs** — Re-run Again, Back to History, New Audit

---

## 🏗️ Architecture

```
frontend/src/
├── pages/
│   ├── Login.jsx          # Magic link auth
│   ├── Verify.jsx         # Token verification → session
│   ├── Home.jsx           # Audit form entry
│   ├── Result.jsx         # Post-auth result view
│   ├── ShareResult.jsx    # Public shareable page
│   ├── History.jsx        # Audit history + stale badges + Re-Audit CTA
│   └── ReAudit.jsx        # Diff view (NEW — Step 5)
├── components/
│   ├── Form.jsx           # Main audit form
│   ├── ToolInput.jsx      # Per-tool input row
│   ├── LeadCaptureModal.jsx
│   ├── Navbar.jsx
│   └── ProtectedRoute.jsx
└── utils/
    ├── apiConfig.js       # Centralized API URLs
    ├── authSession.js     # sessionStorage token management
    ├── pdfReport.js       # jsPDF report generation
    └── toolPlans.js       # Tool → Plan options

backend/
├── server.js              # Express entry point
├── config/db.js           # MongoDB connection with retry
├── middleware/
│   └── authMiddleware.js  # JWT Bearer validation
├── models/
│   ├── Audit.js           # Immutable audit record
│   ├── Lead.js            # Public-share lead data
│   └── User.js            # Email-only user
├── routes/
│   ├── authRoutes.js      # /api/auth — quick-login, send-link, verify
│   ├── auditRoutes.js     # /api/audit — CRUD + GET /:id + POST /:id/re-audit
│   ├── aiRoutes.js        # /api/ai — Gemini-powered generate + latest
│   ├── leadRoutes.js      # /api/leads — rate-limited create + share
│   └── changeRoutes.js    # /api/detect-changes — stale detection
├── controllers/
│   └── leadController.js  # Lead + audit pipeline
├── services/
│   ├── pricingService.js       # Pricing key normalization + snapshots
│   ├── changeDetectionService.js # Snapshot comparison
│   └── diffService.js          # Re-audit diff builder (NEW — Step 5)
├── utils/
│   ├── auditEngine.js     # Savings calculation rules
│   └── emailService.js    # EmailJS wrapper
└── data/
    └── pricing.json       # Canonical SaaS pricing source of truth
```

### Pricing Flow

```
User submits form
    → auditEngine.js computes savings using pricing.json values
    → pricingService.createPricingSnapshot() captures exact prices per tool/plan
    → Snapshot saved immutably on Audit document
```

### Stale Detection Lifecycle

```
POST /api/detect-changes  (can be triggered manually or by a cron job)
    → Load current pricing.json
    → For each Audit with a pricingSnapshot:
        → changeDetectionService.comparePricingSnapshots(snapshot, currentPricing)
        → If differences found: set isOutdated=true, store pricingChanges
        → If notificationSent=false: send email → set notificationSent=true
```

### Re-Audit Lifecycle

```
User clicks 🔄 Re-Audit in History
    → GET /api/audit/:id          (load original)
    → User clicks "Run Re-Audit"
    → POST /api/audit/:id/re-audit
        → Fetch original audit (verify ownership)
        → Load current pricing.json
        → Enrich same tools with same seats
        → runAuditEngine()                     ← reused, no duplication
        → createPricingSnapshot()              ← captures new prices
        → buildReAuditDiff(old, new, pricing)  ← diffService.js
        → Save NEW Audit { parentAuditId: oldId }  ← original UNTOUCHED
        → Return { oldAudit, newAudit, diff }
    → Frontend renders diff view
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend framework | React 19 + Vite |
| Frontend routing | React Router DOM v7 |
| CSS framework | Bootstrap 5 + Vanilla CSS |
| Charts | Recharts |
| PDF generation | jsPDF + jsPDF-AutoTable |
| Backend framework | Express.js v5 |
| Database | MongoDB Atlas + Mongoose |
| Auth | JWT (jsonwebtoken) + EmailJS magic link |
| AI summary | Google Gemini 1.5 Flash |
| Email delivery | EmailJS REST API |
| Frontend deploy | Vercel |
| Backend deploy | Render |

---

## ⚙️ Setup Instructions

### Prerequisites
- Node.js 18+
- MongoDB Atlas cluster (free tier works)
- Gemini API key (free at [aistudio.google.com](https://aistudio.google.com))
- EmailJS account with two templates: `audit_results` and `login_verify`

### 1. Clone the Repository

```bash
git clone https://github.com/Amansharmacs1/AuditAi.git
cd AuditAi
```

### 2. Backend Setup

```bash
cd backend
npm install
cp .env.example .env   # Fill in your values
npm run dev            # Starts on http://localhost:8080
```

**Backend environment variables** (`backend/.env`):

```env
PORT=8080
MONGO_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/auditai
JWT_SECRET=your_secret_key_min_32_chars

GEMINI_API_KEY=your_gemini_api_key

FRONTEND_URL=http://localhost:5173   # Change to Vercel URL in production

EMAILJS_SERVICE_ID=service_xxxxxxx
EMAILJS_PUBLIC_KEY=your_public_key
EMAILJS_PRIVATE_KEY=your_private_key
EMAILJS_AUDIT_TEMPLATE_ID=audit_results
EMAILJS_VERIFY_TEMPLATE_ID=login_verify
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev   # Starts on http://localhost:5173
```

**Frontend environment variables** (optional `frontend/.env`):

```env
# Only needed if backend is NOT on localhost:8080
VITE_API_BASE_URL=https://auditai-1.onrender.com
```

---

## 📡 API Endpoints

### Auth (`/api/auth`)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/send-link` | Send magic login link via email |
| `POST` | `/api/auth/verify` | Verify token → issue session JWT |
| `POST` | `/api/auth/quick-login` | Direct email login (no email verification) |

### Audits (`/api/audit`) — Requires Bearer token

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/audit` | Save a new audit |
| `GET` | `/api/audit` | Get all audits for authenticated user |
| `GET` | `/api/audit/latest` | Get most recent audit |
| `GET` | `/api/audit/history/:email` | Get full audit history |
| `GET` | `/api/audit/:id` | Get single audit by ID |
| `POST` | `/api/audit/:id/re-audit` | **Re-run audit with current pricing + return diff** |
| `DELETE` | `/api/audit/:id` | Delete one audit |
| `DELETE` | `/api/audit` | Delete all audits |

### AI (`/api/ai`) — Requires Bearer token

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/ai/generate` | Run audit engine + Gemini summary + save |
| `GET` | `/api/ai/latest` | Get latest AI-generated audit |

### Leads (`/api/leads`) — Public with rate limiting

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/leads/create` | Create lead, run audit, generate share URL |
| `GET` | `/api/leads/share/:shareId` | Fetch anonymized public audit |

### Detect Changes (`/api/detect-changes`)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/detect-changes` | Scan all audits for stale pricing, notify users |

---

## 🎬 Demo Flow (Reviewer Walkthrough)

Follow this exact order to demonstrate all Round 2 features:

**1. Create an Audit**
- Open https://audit-ai-nu.vercel.app
- Log in with your email (magic link)
- Enter: `Cursor` / `Pro` / `$20` / `3 seats` + `ChatGPT` / `Team` / `$30` / `1 seat`
- Fill lead modal → View shareable result page
- Navigate to `/history` to see the saved audit

**2. Simulate a Price Change**
- Edit `backend/data/pricing.json` locally:
  ```json
  "cursor_pro": { "monthlyPrice": 25 }
  ```

**3. Detect Stale Audits**
- Run:
  ```bash
  curl -X POST http://localhost:8080/api/detect-changes
  ```
- Expected response: `{ "outdatedAudits": 1 }`

**4. View Stale Badge**
- Refresh `/history`
- The Cursor Pro audit shows: `⚠️ Pricing Updated` amber badge + `🔄 Re-Audit` button

**5. Check Email Notification**
- Check the inbox used during login
- Email subject: "Action Required: Price Changes Detected in Your SaaS Stack ⚠️"
- Email body lists: `Cursor Pro changed from $20 → $25`

**6. Trigger Re-Audit**
- Click `🔄 Re-Audit` button in History
- On the Re-Audit page, click `🔄 Run Re-Audit`

**7. View Diff Page**
- Savings Delta Hero: `Old $60 → New $75 | +$15/mo`
- Pricing Changes: `Cursor Pro: $20 → $25 ↑`
- Recommendations section (unchanged / new / resolved)
- Original audit still visible in History — untouched

---

## 🧠 Engineering Decisions & Tradeoffs

### Why immutable audits?
Overwriting an audit when prices change destroys the audit trail and makes comparison impossible. Each re-audit creates a new document (`parentAuditId` links back to original). This is the same principle used by accounting systems and version control — history is append-only.

### Why store pricing snapshots?
If we used live pricing when displaying old audits, historical records would retroactively change every time a vendor updated their rates. The snapshot captures the "ground truth" at the moment the audit was generated, making the record a reliable historical artifact.

### Why no cron jobs for re-auditing?
Re-auditing calls the audit engine and potentially the Gemini API. These are intentional, user-initiated operations. Automatically triggering them on a schedule would cause silent cost accumulation and remove user control. Detection (cheap) is separated from re-audit (expensive and explicit).

### Why is detection separate from re-audit?
`POST /api/detect-changes` is a lightweight diff operation — it reads two JSON structures and writes a flag. It can be called frequently with minimal cost. Re-auditing is a heavier operation (engine + optional LLM) and should only happen when a human decides the time is right.

### Why minimal architecture changes in Round 2?
The Round 1 architecture was sound. Adding too many new abstractions on top of working code creates maintenance burden and reviewer confusion. Round 2 extends the existing models, routes, and services with targeted additions — not rewrites.

---

## 📸 Screenshots

| Screen | Description |
|--------|-------------|
| `Audit Form` | Tool input rows with plan selector, cost, and seat fields |
| `Result Page` | Savings hero (monthly/annual), executive summary, recommendations, pie chart |
| `History Page` | Audit cards with ⚠️ stale badge and 🔄 Re-Audit button |
| `Re-Audit Page (pre-run)` | Original audit summary + info box + Run Re-Audit CTA |
| `Re-Audit Page (diff view)` | Savings delta hero + pricing change cards + recommendation groups |
| `Email Notification` | "Action Required: Price Changes Detected" with tool change list |
| `Public Share Page` | Anonymized audit with social share buttons |

---

## 👤 Author

**Aman Sharma**  
Built for the Credex Web Development Assignment 2026 — Round 2  
GitHub: [@Amansharmacs1](https://github.com/Amansharmacs1)
