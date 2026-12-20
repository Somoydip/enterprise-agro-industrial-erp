# Enterprise Agro-Industrial ERP Suite

Automated Gate Telemetry, Offline PWA and Pure FAQ CMR Platform for rice mills, built from the KIIT B.Tech CSE major project report (75 pages, Miller codes M220101 and M220102).

## What it does

A complete working ERP web app covering the full lifecycle: farmer procurement at mandis, weighbridge gate operations with a 100 kg anti-theft tare guardrail, Transit Pass acceptance, Release Order burndown, milling at exactly 68.00% outturn with 0% FRK, Pure FAQ quality inspection, Delivery Challans in standard 29,000 kg / 580-bag lots, in-transit pipeline tracking, depot Acceptance Certificate reconciliation, statutory Registers I, II and III, Form 5A weekly verification, transporter freight settlements with TDS under Section 194C, flyash brick production, and a SHA-256 hash-chained audit console.

All 21 enterprise views from Chapter 15.3 of the report are implemented across the five sidebar clusters, with eight RBAC roles: OWNER, MILL_MANAGER, WEIGHBRIDGE_OPERATOR, FIELD_OPERATOR, MILLER, QUALITY_INSPECTOR, ACCOUNTANT, TRANSPORTER.

## Run locally

```bash
npm start          # serves on http://localhost:4173
npm test           # 37 tests: calculation engine plus 7 simulations
```

No build step and no dependencies. Any static host works, including Vercel (`vercel.json` included).

## Demo credentials

Seeded demonstration data only. Change every PIN before any real deployment.

| User | Role | PIN |
|---|---|---|
| Somoydip Chakraborty | OWNER | 1001 |
| Rajesh Mohanty | MILL_MANAGER | 1002 |
| Tapan Kumar | WEIGHBRIDGE_OPERATOR | 1003 |
| Bikash Mahapatra | FIELD_OPERATOR | 1004 |
| Sunil Rout | MILLER | 1005 |
| Debendra Nayak | QUALITY_INSPECTOR | 1006 |
| Manoj Sahoo | ACCOUNTANT | 1007 |
| Lohar Transport | TRANSPORTER | 1008 |

## Architecture, honestly

- **This demo build** is a self-contained static PWA. Data persists in the browser (localStorage), field procurement queues offline in IndexedDB with UUID idempotency and syncs on reconnect, and a service worker caches the app shell. There is no server database in the demo, and demo PIN auth is not production security.
- **Production path** is specified and ready to build against: PostgreSQL schema with foreign keys, indexes and invariant check constraints in `db/schema.sql`, REST API with server-side RBAC in `docs/API.md`, and the full design in `docs/ARCHITECTURE.md`. Requirement traceability F01 to F42 is in `docs/TRACEABILITY.md`.
- **Hardware** (RS-232 weighbridge, ANPR camera, SMS, WhatsApp, thermal printing, GPS, ESP32) sits behind adapters. In the demo the weighbridge and ANPR are simulators and are labelled SIMULATED in the UI. Browser serial uses Web Serial where available, with a local gateway alternative documented.

## Mathematical engine

`calc-engine.js` is a separate, pure, independently testable module. Integer kilograms and integer paise throughout, no floating point in statutory or financial paths.

- Bag tare ceiling: PP 55 g, Jute 580 g, ceiling per bag type.
- Stepped moisture deduction: 0% up to 17.0%, 1.25% per point to 19.0%, then 2.5% base plus 1.75% per point.
- CMR outturn 68.00%, broken 3%, husk 20%, bran 6%.
- Tare drift guardrail: alert beyond 100 kg from rolling mean, mandatory supervisor override reason.
- TDS Section 194C: 1% individual, 2% corporate, half-up paise rounding.
- Pure FAQ limits: moisture 14%, broken 25%, damaged 3%, chalky 5%, inorganic foreign matter 0.5%.
- Register I invariants enforced: Col D - Col K = Col N and Col E - Col L = Col N.

## Tests and simulations

`npm test` runs 37 tests, all passing at delivery: 30 calculation-engine unit tests using report formulas and viva examples as vectors, plus 7 simulations (full season lifecycle across both mills, tare-drift anomaly injection, offline sync replay idempotency, moisture boundary sweep, statutory invariant stress over 5,000 register days, concurrent dispatch against finite stock, and a 240-voucher settlement batch). Actual simulation output is printed by the test run.

## Deploy

Static deploy: import the repository into Vercel (framework preset Other, no build command, output root) or run `npx vercel deploy --prod`. For production data, provision PostgreSQL, apply `db/schema.sql`, and implement the API in `docs/API.md` behind the same frontend.

## Project structure

```
index.html  styles.css  app.js  data.js  calc-engine.js
sw.js  manifest.webmanifest  icon.svg
tests/   calc-engine.test.js  simulations.test.js
db/      schema.sql
docs/    ARCHITECTURE.md  API.md  TRACEABILITY.md
```
