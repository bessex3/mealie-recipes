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

## Final technical verification (December 15, 2026 UTC)

Phase 5.2A passed the functional gate. The owner reported connected GitHub
OAuth and successful create, read, edit and approve from ordinary ChatGPT
Plus conversations. This included retrieving a Codex-created draft in
another conversation, rejecting its prior approval after an edit, and
creating a second draft in a new conversation. The public HTTPS Worker
and remote D1 supply the service and state independently of a personal
computer or Codex runtime. No publishing tool exists in the fixture.

### Durable records

Read-only remote D1 inspection confirmed two distinct fixture records:

| Draft ID | Title | Version | Approval | Draft expiry (UTC) |
|---|---|---:|---|---|
| lemon-rice-mxo0w0jl-psr3yf | Fixture Lemon Rice - Revised | 2 | Version 2, matching digest, valid at inspection; expires Dec 16 01:35:01 | Dec 29 01:29:22 |
| lemon-rice-mxo15i27-t8ln3a | Fixture Lemon Rice | 1 | Unapproved | Dec 29 01:35:53 |

Local rendering from the tracked fixture reproduced both D1 digests exactly
using their respective titles, confirming the ingredient, instruction,
attribution and gap fields under the same renderer. The fixture schema does
not store creation, modification or approval timestamps separately. The
14-day draft and 24-hour approval rules imply creation around Dec 15
01:29:22 and 01:35:53 UTC and version 2 approval around 01:35:01 UTC,
respectively. Those are inferred timestamps; the edit time is unavailable.
The database records one current revision and one current approval per draft.
Editing clears the approval fields atomically. The older version and
approval are overwritten, so their history is established by the owner's
test and the regression suite rather than retained D1 rows. Retained
production history remains future work.

### Security and regression

The fixture Worker has its own D1, GitHub OAuth and MCP bindings. The active
release retains compatibility date 2026-12-01 and fetch_redirect_error.
A hosted anonymous MCP request returned 401. Both stored token rows matched
the verified owner and exact MCP resource; no token values were queried.
Source and tests enforce short-lived hashed bearer tokens, fixed
fixture:drafts scope, exact client/redirect and resource matching, S256 PKCE,
one-time state bound to a secure host cookie, and atomic consumption of
authorization codes. Non-owner and stale credential rejection passed in
local tests. No live non-owner sign-in was attempted.

All 31 automated tests passed (24 original and 7 fixture). The workerd
redirect regression passed. The preserved redacted capture contained 15
stage lines, all matching the expected labels/status format and no sensitive
values. The old capture ended before the later successful OAuth flow; it
does not constitute a complete historical Cloudflare or upstream log
audit. Durable Worker observability was unset on the inspected version.

### Hosted usage and cost boundary

Cloudflare aggregate telemetry during the acceptance interval starting
Dec 15 01:29 UTC reported 70 fixture invocations and no runtime errors,
with CPU p50 1.836 ms and p99 10.681 ms. Across the sampled Dec 14–15
period there were 113 fixture invocations, no runtime errors, p50 1.667 ms
and p99 10.760 ms. These windows include real authenticated traffic but
the available metrics do not segregate actual write calls from reads,
protocol requests or diagnostics. No CPU termination was observed.
The p99 near/above the nominal 10 ms ceiling warrants route-level timing
before expanding the workload; the aggregate is not a per-operation pass.
Cloudflare documents rollover CPU that can permit higher quantiles without
runtime errors.

Fixture D1 counted 122 rows read and 55 written across both sampled UTC
dates (94 read queries and 29 write queries, including setup/verification).
The database occupies 57,344 bytes. Combined with both Photo Admin databases
the three occupy 114,688 bytes. Shared observed Worker usage was 246
requests across sampled scripts and the two dates, versus 100,000/day on
Free. Shared D1 usage for Dec 14 was 235 rows read and 45 written; for the
partial Dec 15 sample, 107 read and 18 written. These are observed
figures, not production projections. The owner verified Free before
provisioning. No paid activation, R2 operations or plan changes were made
by this project. The account subscription and R2 APIs returned 403 for this
session, so current account-wide billing, charges, and R2 activation status
cannot be independently certified. There is no R2 fixture binding.

### Architecture and cleanup

The approved fixture implementation uses an isolated Cloudflare Workers
Free remote MCP server, its own D1, and GitHub OAuth with a predefined
ChatGPT client. This replaced the earlier Sites foundation proposal.
Evidence is synthetic and embedded in source for this phase, rather than
hosted in R2. Keep Node-based protected website retrieval and approved
publishing in later GitHub Actions phases. Mealie stays disabled. Future
production retention remains drafts 90 days, raw evidence 30 days,
approvals 24 hours, diagnostics 7 days, audit 1 year. Fixture drafts expire
in 14 days, and fixture approvals in at most 24 hours.

Recommended cleanup for separate approval: remove temporary per-hop OAuth
and per-request success/unauthorized markers, and terminate any temporary
tail session. Retain only bounded operational events for final auth failure
category, sanitized numeric upstream status or throttling, and runtime/CPU
outcome. Keep callback URLs, codes, headers, cookies, tokens, identity and
recipe bodies out of logs. Do not enable raw invocation logs for OAuth.
Recheck bindings and run the suites after the approved cleanup. No Worker
code or deployment was changed during this verification.

### Independent Photo Admin check

Read-only GitHub inspection confirmed production commit db127628 changed
the cookie recipe HTML, one JPG and the photo index. Its Pages run succeeded,
and the indexed image returned HTTPS 200 with image/jpeg at the custom
domain. The live public-base asset still reported the legacy address during
this check. No Photo Admin, DNS, production or Actions settings were changed.

### OAuth diagnostic cleanup — 2026-12-15

Deployed logging-only source commit `f993bf2` to the isolated fixture Worker
as version `53867a07-07fa-4dd1-ab0a-6041d0e7b5a0`. All 24 importer tests,
7 fixture tests, and the separate workerd redirect regression passed.
Wrangler deployed with `--keep-vars`. The deployment retained the fixture
D1 binding, public origin, OAuth redirect binding, four OAuth secret
bindings, fetch redirect compatibility flag, and existing cleanup schedule.
No migrations or draft mutations were run.

The Worker emits fixed final OAuth rejection categories, numeric upstream
HTTP statuses on rejection (including throttling), and fixed request or
unexpected fixture-operation failure categories. It no longer emits
per-stage traces or routine MCP authentication successes and rejections.
Application logs omit request details, credentials, OAuth material,
identity data, and recipe contents.

An unauthenticated MCP request returned HTTP 401. One authenticated read
through the existing private ChatGPT connection returned the revised
Lemon Rice draft with its approval still valid. No connection problems
were observed. The connector does not expose Worker CPU per tool call.
The previously recorded aggregate timing cannot separate authenticated
reads from writes. No benchmark draft was created without usable
per-call telemetry. The fixture remains conditionally accepted pending
separate authenticated read and write CPU measurements.
