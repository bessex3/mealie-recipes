# Phase 5.2A verification record

- Account gate: owner confirmed Workers Free, two of 100 Workers and
  two of ten D1 databases before provisioning. Wrangler read-only listing
  confirmed two existing databases after the saved OAuth session refreshed.
- Baseline: importer `c63dafa6d23c75730cf31d7533aac8bbe68f9fc2`.
- Node 24 suite: 31 passed, 0 failed, 0 skipped. This comprises the
  unchanged original 24 and seven new fixture adapter tests.
- Wrangler 4.171.1 dry run compiled the Worker. Local workerd smoke
  passed owner rejection, create, approval, D1 persistence across Worker
  restart, edit invalidation and reapproval.
- Isolated deployment: `essex-recipe-import-fixture` Worker and
  `essex-recipe-import-fixture` D1. Migration 0001 succeeded. Deployed
  Worker version `4b546058-5008-4fb1-8401-e1e665686e3a`.
- Hosted smoke: public OAuth authorization-server and protected-resource
  documents returned valid issuer, resource and S256 metadata.
  Unauthenticated list and write tool requests returned 401.
- Pending owner setup: the hosted service is intentionally fail-closed
  until the dedicated GitHub OAuth App and predefined ChatGPT client
  bindings are installed. No hosted write or actual authenticated CPU
  measurement is claimed. Reported startup time and D1 migration
  execution time are not per-request Worker CPU measurements.
- Pending acceptance: install privately, then exercise create, edit and
  approve in an ordinary ChatGPT Plus web conversation and collect the
  hosted per-request CPU evidence for the 10 ms allowance. If the account
  cannot call write tools, stop at the Plus capability gate.

No paid activation, R2, live video calls, Mealie requests or production
deployment changes. Synthetic input URL:
`https://recipes.example/fixtures/lemon-rice`.

## Live OAuth compatibility correction

The first redacted live trace consumed callback state, then threw between
`github.exchange_start` and any upstream status. Local workerd reproduced
the exception: compatibility date `2026-12-01` rejects `redirect: "error"`
without `fetch_redirect_error`. The flag was enabled without changing
the date or relaxing redirect behavior.

All 31 automated tests passed again. Run the separate workerd regression
with `node redirect-regression.mjs <absolute Miniflare entry file>`. It
proved that legacy mode rejects before sending the synthetic POST and
that the opt-in sends it successfully while a 307 target is never called.

Corrected hosted fixture version `3c5d14ff-2992-43a3-8f76-c775d3d06e6d`.
The previous and new binding metadata and available values matched,
including the fixture D1 binding and presence of all secret bindings.
Live unauthenticated discovery still returned 401 and its redacted
marker reached the capture. Hosted authenticated flow and write CPU
measurements remain pending the owner's fresh connection.
