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
