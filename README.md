# SupportMorph

SupportMorph is an AI-powered, intent-driven customer support workspace built for the **WebMorph track (SNH-WD-02)**. Instead of making support agents navigate a fixed dashboard, it assembles a focused workspace from a natural-language request, verified customer context, and the agent's saved preferences.

## The problem and solution

Traditional support dashboards make agents manually open customer profiles, orders, payments, refunds, delivery records, and tickets. That increases navigation time and cognitive load when resolving issues such as a failed payment with a recorded bank debit.

SupportMorph detects one or more of five primary support intents—payment failure, pending refund, damaged product, delivery delay, and urgent tickets—and composes them with general customer, complaint, order, payment, refund, delivery, and ticket data requirements. It selects, scores, orders, and sizes reusable panels instead of creating scenario-specific pages. Gemini returns validated intent/requirement JSON; deterministic JavaScript selects components and MongoDB supplies all displayed business records.

## Core features

- Agent registration/login with HTTP-only JWT cookies and CSRF protection.
- MongoDB-backed fictional customers, orders, payments, refunds, and support tickets.
- Customer search, ticket creation/resolution, and dashboard statistics.
- English and common Hinglish intent detection with a keyword fallback.
- Composable data requirements, validated filters, explicit include/exclude/only constraints, and prioritized components.
- Additive, replacing, removal, and customer-switch follow-ups that preserve applicable context and filters.
- Metadata-driven component selection, priority scoring, responsive layouts, and contextual navigation.
- Per-agent component feedback, pin/hide preferences, workspace helpfulness, and reset.

## Technology stack

**Frontend:** React, Vite, JavaScript, Tailwind CSS, Redux Toolkit, React Router, Axios, Lucide React.  
**Backend:** Node.js, Express, CommonJS, MongoDB, Mongoose, JWT, bcrypt, cookie-parser.  
**AI:** Google Gen AI JavaScript SDK with a deterministic JavaScript fallback.

## Architecture

```mermaid
flowchart LR
    Agent[Support agent] --> Client[React dashboard]
    Client -->|Cookie-authenticated API| Express[Express API]
    Express --> Auth[JWT and CSRF middleware]
    Express --> Intent[Gemini intent service]
    Intent --> Fallback[Keyword fallback]
    Intent --> Engine[Validated intent JSON]
    Engine --> Metadata[Component metadata and preference scoring]
    Metadata --> Layout[Validated workspace layout]
    Layout --> Registry[React component registry]
    Registry --> Mongo[(MongoDB support data)]
    Registry --> Feedback[Agent feedback and preferences]
    Feedback --> Metadata
```

```mermaid
flowchart TD
    Prompt[Natural-language command] --> Detect[Detect intent and composable requirements]
    Detect --> Validate[Validate domains, filters, components, and customer context]
    Validate -->|Needs clarification| Ask[Ask agent for missing context]
    Validate -->|Valid request| Prefs[Load this agent's preferences]
    Prefs --> Select[Select and score registry components]
    Select --> Layout[Return ordered component IDs, filters, and grid spans]
    Layout --> Render[Render existing React components]
    Render --> Data[Fetch customer/order/payment/ticket records from MongoDB]
    Data --> Agent[Agent reviews, navigates, and resolves]
    Agent --> Feedback[Save explicit workspace/component feedback]
    Feedback --> Prefs
```

## Folder structure

```text
SupportMorph/
├─ frontend/                # Vite + React application
│  ├─ public/                # Static assets
│  └─ src/
│     ├─ app/                # Redux store
│     ├─ components/         # Protected routes and shared UI
│     ├─ features/
│     │  ├─ auth/            # Login, register, Redux auth slice
│     │  ├─ dashboard/       # Protected dashboard and ticket creation
│     │  └─ workspace/       # Renderer, registry, panels, and navigation
│     └─ services/           # Axios API client and support API calls
│  ├─ .env.example
│  ├─ package.json
│  ├─ vercel.json           # SPA deep-link fallback
│  └─ vite.config.js
├─ backend/
│  ├─ scripts/seed.js        # Safe, repeatable development fixtures
│  ├─ src/
│  │  ├─ config/             # MongoDB connection
│  │  ├─ constants/          # Component IDs and metadata
│  │  ├─ controllers/        # HTTP request/response logic
│  │  ├─ middleware/         # Auth, CSRF, validation, and errors
│  │  ├─ models/             # Six Mongoose models
│  │  ├─ routes/             # API endpoint declarations
│  │  ├─ services/           # Intent detection and workspace engine
│  │  ├─ utils/              # Shared helpers
│  │  ├─ app.js
│  │  └─ server.js
│  ├─ test/                  # Auth, business API, intent, and engine tests
│  ├─ .env.example            # Placeholder configuration only
│  └─ package.json
├─ .gitignore
└─ README.md
```

## Requirements

- Node.js 20.19+ (Node.js 22 recommended) and npm
- MongoDB running locally or a MongoDB connection URI

## Environment setup

Create local environment files from the placeholder templates. Keep the real values only in ignored `.env` files; do not replace an existing local file or commit it.

```powershell
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
if (-not (Test-Path frontend\.env)) { Copy-Item frontend\.env.example frontend\.env }
```

The backend loads `backend\.env` relative to its source, so `npm run dev` also works when started from the backend folder. Set a random private JWT secret (at least 32 characters); for example, generate one locally with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Use the local API origin in `frontend\.env` and the matching frontend origin in `backend\.env`. The following variables are used:

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | No | API port; defaults to 5000. Render supplies this automatically. |
| `MONGODB_URI` | Yes | Local or Atlas connection string for the intended application database. |
| `JWT_SECRET` | Yes | Private random secret of at least 32 characters. |
| `CLIENT_URL` | Yes | Exact frontend origin, without a trailing slash. |
| `NODE_ENV` | Yes | `development` locally; `production` on Render. |
| `GEMINI_API_KEY` | No | Backend-only Google Gen AI key. Omit it to use keyword fallback. |
| `GEMINI_MODEL` | No | A model available to the supplied key; the example is `gemini-3.5-flash-lite`. |
| `ALLOW_REMOTE_SEED` | No | Keep unset or `false` by default. Remote development seeding requires explicit opt-in. |
| `VITE_API_URL` | Yes | Frontend API base URL, including `/api`. This is public configuration, not a secret. |

Never put `GEMINI_API_KEY`, `JWT_SECRET`, or `MONGODB_URI` in a `VITE_` variable. Vite embeds frontend variables in the public build. The checked-in `.env.example` files contain placeholders only.

## Run locally

Start the API in one terminal:

```powershell
Set-Location backend
npm ci
npm run dev
```

Start the frontend in a second terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

The Vite app defaults to `http://localhost:5173`, and the API defaults to `http://localhost:5000`. The API waits for MongoDB before listening; `GET /api/health` reports API/database readiness.

## Seed fictional development data

The seed script creates/upserts 10 customers, 15 orders, 15 payments, and 15 tickets. It is allowed only with `NODE_ENV=development`, requires `MONGODB_URI` to name a non-production database, and never deletes records. Remote development seeding additionally requires `ALLOW_REMOTE_SEED=true`.

```powershell
Set-Location backend
npm run seed
```

Seeding is never part of API startup or deployment. Do not configure production seeding or set `ALLOW_REMOTE_SEED=true` on Render.

The fixtures demonstrate failed payments with debits, damaged items, delayed delivery, pending refunds, urgent unresolved tickets, and a customer with both a failed payment and pending refund. Monetary values are stored as integer minor units (for example, `7999` means ₹79.99).

## Database models

There are exactly six collections:

| Model | Main data and references |
|---|---|
| `User` | Existing agent authentication: name, unique email, bcrypt-hashed password. |
| `Customer` | Unique customer code, name, email, phone, address. |
| `Order` | Unique order code, `customerId` reference, embedded item array, total in minor units, order/delivery status, expected delivery date. |
| `Payment` | Unique transaction code, `customerId` and `orderId` references, amount/status, amount-deducted flag, failure reason, refund status/amount. |
| `Ticket` | Unique ticket code, `customerId`, optional `orderId` and `assignedAgent` references, subject/description/category/priority/status/resolution notes. |
| `Preference` | Unique `userId` reference, pinned/hidden component IDs, component scores from 0 to 100, and the latest workspace helpfulness feedback. |

```mermaid
erDiagram
    USER ||--o| PREFERENCE : personalizes
    USER o|--o{ TICKET : assigned_to
    CUSTOMER ||--o{ ORDER : places
    CUSTOMER ||--o{ PAYMENT : makes
    CUSTOMER ||--o{ TICKET : opens
    ORDER ||--o{ PAYMENT : paid_by
    ORDER o|--o{ TICKET : concerns
```

Customer codes, order codes, transaction codes, and ticket codes are unique. Orders allow `pending/confirmed/cancelled/delivered` order status and `processing/shipped/delayed/delivered` delivery status; each item has a positive integer quantity and a non-negative integer price, and the total must equal the item sum. Payments allow `successful/failed/pending` status and `not_required/not_initiated/pending/completed` refund status; failed payments require a reason and active refunds require an amount no greater than the payment. Tickets allow `payment/refund/product/delivery/general` categories, `low/medium/high/urgent` priorities, and `open/in_progress/resolved` statuses. Preferences accept only the eight registered component IDs and scores from 0 to 100, with 50 as the neutral default.

Order/payment amounts and order item prices are integers in minor units (paise for this demo). Mongoose schemas validate required fields, enums, and ranges; ticket write controllers also verify that referenced customers, orders, and agents exist and that an order belongs to the selected customer. No product, delivery, or refund collections are created.

## Supported intents and presentation queries

The five primary intent categories are `PAYMENT_FAILURE`, `REFUND_PENDING`, `DAMAGED_PRODUCT`, `DELIVERY_DELAY`, and `URGENT_TICKETS`. General information needs—such as customer details, complaint/order/payment/refund history, delivery state, or unresolved tickets—are composed as validated domains and filters rather than separate intents for every combination.

Try these natural-language commands after logging in:

- `Investigate failed payment of customer C101`
- `Customer C102 received a damaged product`
- `Show delayed delivery for C103`
- `Show pending refund of customer C104`
- `Show urgent unresolved tickets`
- `C106 ke failed payment aur pending refund dikhao`
- `Complaint of customer C103` or `C103 ki complaints dikhao`
- `Show complaints and payments of C103, prioritize payments`
- `Only show payment history of C103 without customer profile`

Customer-specific requests require a valid customer code or an existing workspace context. If the record is missing, the application asks for clarification or displays an empty state; it does not invent business records.

## Business API

All endpoints below require the authenticated agent cookie. The fictional business dataset is shared between authenticated agents; preferences are reserved for per-user data.

| Method and path | Behavior |
|---|---|
| `POST /api/auth/register` | Register an agent and issue the HTTP-only auth cookie. |
| `POST /api/auth/login` | Authenticate an agent and issue the HTTP-only auth cookie. |
| `POST /api/auth/logout` | Clear the auth cookie. |
| `GET /api/auth/me` | Restore the authenticated agent after a reload. |
| `GET /api/auth/csrf` | Issue the CSRF token required for state-changing requests. |
| `GET /api/customers?search=` | Search by customer code, name, or email (maximum 100 results). |
| `GET /api/customers/:customerCode` | Fetch the customer profile. |
| `GET /api/customers/:customerCode/orders` | Fetch that customer's orders and embedded items/delivery status. |
| `GET /api/customers/:customerCode/payments` | Fetch that customer's payments and refund status. |
| `GET /api/customers/:customerCode/tickets` | Fetch that customer's tickets. |
| `GET /api/tickets?priority=&status=` | Filter the shared ticket list by priority and/or status. |
| `POST /api/tickets` | Create a ticket using `customerCode`, optional `orderCode`, subject, description, category, and priority. The authenticated agent is assigned automatically. |
| `PATCH /api/tickets/:id` | Update status, priority, resolution notes, or assigned agent. References and status transitions are validated. |
| `GET /api/dashboard/stats` | Return customer/order/payment/ticket totals, open/urgent ticket totals, failed payment count, and pending refund count. |
| `POST /api/intent/detect` | Detect supported intents and customer context from an agent prompt. Requires authentication and CSRF protection. |
| `POST /api/workspace/generate` | Accept `prompt`, optional `currentCustomerCode`, `currentIntents`, and validated `currentRequirements`; return a scored component layout. |
| `GET /api/preferences` | Return the authenticated agent's pins, hidden panels, component scores, and latest workspace feedback (or neutral defaults). |
| `PATCH /api/preferences` | Apply a `pin`, `unpin`, `hide`, `show`, or `reset` action to the authenticated agent's preferences. |
| `POST /api/feedback` | Record workspace helpfulness, or adjust one named component's score by 10 points. |

`POST /api/intent/detect` accepts only `prompt` (1–2000 characters) and optional `currentCustomerCode`. It returns the five primary `intents`, a validated `requirements` object, `customerCode`, `urgency`, clarification fields, and `detectionMode` (`gemini` or `keyword`). Requirements contain supported data domains, customer context, validated filters, requested/excluded/prioritized registered component IDs, explicit-only mode, and an operation (`add`, `replace`, `remove`, or `context`). General requests such as order or complaint history do not need to be misclassified as a primary business intent. Customer-scoped data without valid context returns a clarification instead of a guessed customer.

Example request and response:

```json
{
  "prompt": "Show failed payments and pending refunds of customer C101.",
  "currentCustomerCode": null
}
```

```json
{
  "intents": ["PAYMENT_FAILURE", "REFUND_PENDING"],
  "customerCode": "C101",
  "requirements": {
    "domains": ["payments", "refunds"],
    "customerCode": "C101",
    "filters": {
      "paymentStatus": "failed",
      "refundStatus": "pending"
    },
    "requestedComponentIds": ["PaymentHistory", "RefundStatus"],
    "excludedComponentIds": [],
    "explicitOnly": false,
    "prioritizedComponentIds": [],
    "operation": "replace"
  },
  "urgency": "normal",
  "clarificationRequired": false,
  "clarificationQuestion": null,
  "detectionMode": "keyword"
}
```

The backend sends only the agent's prompt and current customer code to Gemini; customer records and other business data are never sent. Gemini is constrained to the five supported intent identifiers, registered domains/components/filters, and a JSON response schema, then the server validates every field and rejects unsupported intents or customer codes. When the SDK, API key, model, or response is unavailable or invalid, a deterministic JavaScript keyword fallback handles supported English/Hinglish phrases. Unsupported requests receive a clarification.

## Dynamic workspace engine

The dashboard submits the command, current customer context, previous intents, and previous requirements to `POST /api/workspace/generate`. The controller composes these according to the add/replace/remove/context operation, checks customer context again, and passes validated requirements to the workspace engine. An explicit-only follow-up such as “Only show payment history” retains applicable payment filters while narrowing visible panels. The engine is regular JavaScript: it never executes model-generated JSX, HTML, or code.

The registry IDs are defined in `frontend/src/features/workspace/componentRegistry.js`; backend metadata in `backend/src/constants/componentMetadata.js` describes the same eight components, their supported intents and data domains, relevance, required context, urgency relevance, default priority, and width bounds. The engine selects the union of matching requirements, removes duplicates, and excludes panels whose required context is missing. `CustomerProfile` and `TicketQueue` are default recommendations, not mandatory visible dependencies. Authentication and record scoping remain enforced by protected API routes and component `requiredContext`, even when a panel is excluded from a layout.

For each component, relevance is the maximum of its intent and data-domain relevance. Priority uses the weighted heuristic with an explicit-query priority bonus:

```text
priority = round(0.60 * intentRelevance
               + 0.25 * urgencyRelevance
               + 0.15 * userPreference)
         + explicitPriorityBoost (20, capped at 100)
```

New users receive a neutral preference score of 50 for every registered component. Component-level positive/negative feedback changes only that component's score by +10/-10, clamped to 0..100. Workspace-level helpfulness is recorded separately and does not change component scores. Pins raise the preference score only for relevant components and cannot bypass required context. Explicit exclusions override pins and recommendations. Explicit-only/included components override saved hides for that generated query without changing the saved preference; saved hides suppress other automatic recommendations. Recommendations are considered only outside explicit-only mode and still must be relevant. Components sort by priority, then metadata `defaultPriority`, then metadata order. Components below 40 are omitted unless pinned or explicitly requested. Preferred desktop widths are 12 columns at 80+, 6 at 60+, and 4 at 40+; metadata minimum/maximum widths clamp those choices. The renderer uses one column on mobile and the returned spans on wider screens. Validated status/category filters go to data-backed panels; a failed-payment filter does not treat pending payments as failed.

The response includes intents, validated requirements, customer context, urgency, clarification fields, detection mode, and ordered `components` with `componentId`, `priority`, `gridSpan`, `density`, and `filters`. Follow-up commands regenerate the workspace without a page reload. Contextual navigation links are created only for rendered components and scroll to their sections; the suggested workflow is a rule-based list of supported actions for those panels. Pinning, hiding, feedback, and preference reset are authenticated and user-scoped. Reset dashboard restores the generic view; reset personalization restores neutral scores and clears pins, hidden panels, and feedback. Adaptation is deterministic rule-based personalization, not a trained machine-learning model.

Preference request examples:

```json
{ "action": "pin", "componentId": "PaymentHistory" }
```

```json
{ "helpful": true, "componentId": "PaymentHistory" }
```

Send `{ "helpful": true }` or `{ "helpful": false }` without a component ID for workspace-level feedback; it does not change component scores. `PATCH /api/preferences` accepts `{ "action": "reset" }` to reset personalization.

`POST /api/tickets` accepts:

```json
{
  "customerCode": "C101",
  "orderCode": "ORD-101",
  "subject": "Payment failed after bank debit",
  "description": "The customer reports a debit but the order is not confirmed.",
  "category": "payment",
  "priority": "high"
}
```

`orderCode` is optional and, if supplied, must belong to `customerCode`. `PATCH /api/tickets/:id` accepts one or more of `status`, `priority`, `resolutionNotes`, and `assignedAgent` (a valid User ObjectId or `null`). Unsupported fields and invalid query/body values return a JSON `error` envelope with an appropriate 4xx status.

Ticket status transitions allow `open → in_progress`, `in_progress → resolved` (or back to `open`), and `resolved → in_progress`. Invalid transitions and references return a JSON error response.

## Backend request flow

Express mounts the route modules in `src/routes`. Each business router runs the existing JWT-cookie authentication middleware before its handlers. Validation middleware rejects unsupported fields and invalid query/body values, then controllers apply domain checks (customer/order ownership, existing agents, status transitions) and call the Mongoose models. Mongoose schema validation and indexes enforce field rules and unique codes; the centralized error middleware formats failures. Controllers return records read from MongoDB, not generated business data.

Run focused checks from the corresponding folder:

```powershell
# Backend (requires local MongoDB; tests use process-specific local databases)
Set-Location backend
npm test

# Frontend
Set-Location ..\frontend
npm test
npm run build
npm run lint
```

## Authentication flow

1. The client calls `GET /api/auth/me` on startup. A valid HTTP-only JWT cookie restores the agent; otherwise protected routes send the visitor to login.
2. Before a state-changing request, the Axios client fetches `GET /api/auth/csrf`. The server sets a signed, HTTP-only CSRF cookie and returns its random token in the response body. The client keeps that token in memory and sends it in `X-CSRF-Token`.
3. The server requires the configured frontend `Origin` and validates both the CSRF cookie signature and matching header before accepting registration, login, logout, or other mutations.
4. Registration validates fields and stores a bcrypt hash. Registration/login issue a signed, expiring JWT in an HTTP-only cookie (`SameSite=Strict` locally; `SameSite=None; Secure` in production for cross-origin hosting). Credentials and JWTs are not stored in local storage.
5. Logout clears the auth cookie. Authentication endpoints are rate-limited; errors use a consistent JSON envelope and do not expose password hashes.

In production, the backend allows credentials only from the exact `CLIENT_URL` origin and state-changing requests must pass both the signed double-submit CSRF token and an exact `Origin` check. The production cookie settings are necessary when the frontend and API are on separate Vercel and Render origins. Browsers or privacy settings that block third-party cookies may still prevent sessions on the default `*.vercel.app` + `*.onrender.com` domains. For reliable production authentication, use HTTPS custom domains under the same registrable domain (for example, `support.example.com` and `api.example.com`) or a same-origin API proxy. Do not solve cookie issues by disabling `Secure`, CORS credentials, CSRF, or authentication.

## Demo walkthrough

1. Register/login, search for a seeded customer, and note the default workspace.
2. Try: `Investigate failed payment of customer C101`.
3. Try: `Customer C102 received a damaged product`.
4. Try: `Why is customer C103's order delayed?`.
5. Try: `Show pending refund of customer C104`.
6. Try: `Show urgent unresolved complaints`.
7. Try: `Show failed payments and pending refunds of customer C106`.
8. Follow up with: `Also show order details`—the current customer and supported intent context are preserved.
9. Try general requests: `Complaint of customer C103`, `Show all orders of C103`, or `Show payment history of C103`.
10. Try constraints: `Only show payment history of C103`, `Show payments of C103 without customer profile`, or `Show complaints and payments of C103, prioritize complaints`.
11. Try Hinglish commands: `C103 ki complaints dikhao`, `C101 ka paisa kat gaya lekin payment fail ho gaya`, or `C103 ka order late kyu hai?`.
12. Mark a component useful/unnecessary, pin or hide it, regenerate a workspace, then reset personalization.

The default dashboard shows the generic set of panels. Adaptive workspaces render only the relevant registered components and provide anchors for those panels. No click-count or task-time comparison has been measured, so this README makes no quantitative efficiency claim.

## Known limitations

- The application uses fictional seeded support records; no real payment, refund, or courier transaction is performed.
- Intent categories and component selection are predefined and rule-based. Feedback adjusts bounded preference scores; it does not train a model.
- Gemini requires a user-provided backend key. The deterministic fallback supports the listed domains, filters, and common English/Hinglish phrasing; unfamiliar phrasings may still require clarification.
- No admin panel, advanced analytics, workspace history, or real payment/courier integrations are included.
- No trained machine-learning model, customer-facing login, or real transaction integration is included.

## Production deployment

The deployment target is a Vercel static frontend, Render Node/Express API, and the existing MongoDB Atlas database. Deployment is not performed by this project setup; create the services and configure secrets in their hosting dashboards.

### Deploy the backend to Render

1. Create a Render **Web Service** from the GitHub repository and set its **Root Directory** to `backend`.
2. Use `npm ci` as the build command and `npm start` as the start command. Do not use `npm run seed`.
3. Configure the Render environment variables below. Render provides `PORT`; the server listens on `process.env.PORT`.
4. In Atlas, use a least-privilege application database user and allow the Render service's outbound network access. Prefer a restricted IP/network policy over opening Atlas access to all addresses.
5. Wait for the service to become healthy at `https://<render-service>.onrender.com/api/health`; readiness requires a successful MongoDB connection.

| Render variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Existing Atlas URI for the intended application database (secret). |
| `JWT_SECRET` | New, private random value of at least 32 characters. |
| `CLIENT_URL` | Exact deployed frontend origin, such as `https://support.example.com`. |
| `GEMINI_API_KEY` | Existing Google Gen AI key (secret); omit it to use fallback. |
| `GEMINI_MODEL` | A supported model, for example `gemini-3.5-flash-lite`. |
| `ALLOW_REMOTE_SEED` | Leave unset or set to `false`. |

Never add secrets to the repository, a Dockerfile, or a frontend environment variable. The seed script checks `NODE_ENV` and refuses to seed production even if `ALLOW_REMOTE_SEED=true`.

### Deploy the frontend to Vercel

1. Import the GitHub repository in Vercel and set **Root Directory** to `frontend`.
2. Use `npm ci` as the install command, `npm run build` as the build command, and `dist` as the output directory.
3. Set the Vercel production environment variable `VITE_API_URL` to `https://<render-service>.onrender.com/api` (or the chosen API custom domain), then redeploy.
4. Set Render's `CLIENT_URL` to the exact Vercel production/custom-domain origin and redeploy the backend. The backend intentionally allows one exact origin; preview URLs are not automatically trusted.
5. Test registration, login, page refresh/session restoration, CSRF-protected mutations, logout, and one workspace query in a browser. Confirm both auth and CSRF cookies are present with `Secure` and `SameSite=None` when using separate hosting origins. For dependable sessions across browser privacy settings, use same-site custom domains or a same-origin proxy as described above.

Vercel environment variables are embedded in the browser bundle: only set `VITE_API_URL` there. The `frontend/vercel.json` filesystem-first fallback serves the React application for direct route access and page refreshes.

### GitHub upload commands

This workspace currently has no Git repository metadata, so its previous Git history and any earlier remote history cannot be inspected here. Before publishing, verify that an existing GitHub repository does not contain secrets in old commits. If credentials were ever committed, rotate them (MongoDB password, JWT secret, and Gemini key) and remove them from history before publishing; deleting a file in a new commit is not sufficient.

After confirming the staged file list contains no `.env` files or secrets, run these commands from PowerShell. The commit and push are intentionally left for you:

```powershell
Set-Location D:\SupportMorph
git init -b main
git add .gitignore README.md backend frontend
git status --short
git diff --cached --check
git diff --cached --name-only
# Verify the staged paths do not include .env files, node_modules, or generated output.
git commit -m "Prepare SupportMorph for public release"
$GitHubUrl = 'https://github.com/YOUR-USERNAME/SupportMorph.git' # Replace YOUR-USERNAME first.
git remote add origin $GitHubUrl
git push -u origin main
```

If you already have a remote repository, inspect its branch/history first rather than initializing over that workflow. Do not push until all secret and staged-file checks are clean.
