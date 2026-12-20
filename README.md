# EstateOS — Multi-Tenant Pakistan Real Estate & Property Operations Platform

EstateOS is a full-stack multi-tenant real estate operations platform built for Pakistan's property market (Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Sialkot, Hyderabad, Quetta, Gilgit, and Muzaffarabad).

## 5-Command Local Setup

```bash
npm install
cp .env.example .env
npm run media:manifest
npm run test:isolation
npm run dev
```

For production PostgreSQL + Redis deployment:

```bash
docker compose up --build -d
DATABASE_URL="postgresql://estateos:change_me_in_env@localhost:5432/estateos" npm run seed:scale
```

## Key Architecture & Deliverables

- **Multi-Tenancy & RBAC**: Six roles (`SUPER_ADMIN`, `AGENCY_OWNER`, `PROPERTY_MANAGER`, `LANDLORD`, `TENANT`, `MAINTENANCE_STAFF`). Business records are scoped strictly by authenticated session `agency_id`; cross-agency ID requests return `404`.
- **PostgreSQL Schema (`db/migrations/001_estateos_schema.sql`)**: Normalized Pakistan geography (`provinces`, `cities`, `colonies`), agencies, branches, properties, units, leases, immutable append-only `ledger_entries` (guarded by trigger `trg_ledger_immutable`), maintenance tickets, viewings, documents, and `audit_logs`.
- **10,000+ Synthetic Scale Pipeline (`src/db/seed-scale.ts`)**: Batched deterministic generator marking every synthetic record with `is_synthetic = TRUE` and `DEMO_DATA` attribution.
- **Real-Data Importer (`src/db/importer.ts`)**: CSV/JSON bulk importer with Zod validation, deduplication, PK phone normalization, and CNIC/NTN masking (`is_synthetic = FALSE`).
- **Smart Media Kit (`scripts/generate-media-manifest.ts`)**: Expands 60 base asset definitions into **1,120** catalog entries (`public/assets/manifest.json` & `manifest.csv`) paired with `SafePropertyImage.tsx` lazy loading and SVG fallback.
- **Geospatial Intelligence**: Built-in interactive Pakistan SVG map explorer with viewing pin drop, nearby amenities, Haversine nearest-technician ticket routing, and Google Maps directions deep links. Set `VITE_GOOGLE_MAPS_API_KEY` in `.env` when connecting live map tiles.
- **Agentic AI Copilot (`server/gemini.ts`)**: Server-side `@google/genai` Interactions API wrapper (`gemini-helium`) enforcing Human-in-the-Loop confirmation modals for `LEASE_TERMINATION`, `RENT_WAIVER`, `PAYOUT_RELEASE`, and `ROLE_CHANGE`.
- **Founder Profile**: Muhammad Rizwan (*Founder & Platform Architect*), avatar slot `/public/assets/owner-muhammad-rizwan.jpg` with clean `MR` initials fallback.

## 5-Minute Viva Demo Script

1. **Public Portal & Geography (60s)**: Open EstateOS home, filter listings by Sindh/Karachi or Punjab/Lahore, inspect a golden-hour photo in the lightbox, and show structured Pakistan provinces/cities/colonies.
2. **Map Explorer & Viewing Request (45s)**: Click **Drop Viewing Pin**, select a property marker to inspect coordinates/nearby amenities, and submit a viewing request to show masked phone confirmation.
3. **RBAC Login & Multi-Tenant Overview (60s)**: Sign in as **Agency Owner (Karachi — Clifton Crest Realty)**. Walk through KPIs, 6-month PKR cashflow chart, and Muhammad Rizwan's Founder card.
4. **Lease State Machine & Append-Only Ledger (60s)**: Transition a lease (`DRAFT → ACTIVE`), append a new rent payment ledger entry, and click **Export CSV**. Emphasize that direct balance editing is prohibited.
5. **10k+ Scale, Importer & Human-in-the-Loop Copilot (75s)**: Filter the **10k+ Agencies** directory (`DEMO_DATA`), run **Validate & Mask** on the sample CSV showing deduplication + CNIC masking, then open **Copilot** and confirm an owner-gated payout proposal logged straight into **Audit & RBAC**.
