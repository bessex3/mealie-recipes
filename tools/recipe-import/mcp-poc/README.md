# Essex Recipe Import — Phase 5.2A

This is an isolated synthetic MCP write test from importer baseline `c63dafa`.
The deployment cannot publish recipes, call ScrapeCreators, contact Mealie,
fetch arbitrary URLs, or write to GitHub. It uses the original importer
renderer and a fictional fixture. The sole supported edit in this test is
changing its title. The published recipe site and Photo Admin Worker are
independent.

## Security and persistence

The Streamable HTTP endpoint uses an explicitly registered confidential
ChatGPT client, exact redirect matching, authorization-code/PKCE (S256),
and protected-resource metadata. No public registration or unauthenticated
draft tools are exposed. A separate GitHub OAuth App checks the numeric
repository-owner ID. GitHub credentials stay server-side, and the GitHub
access token is used only to resolve that ID and is then discarded.
The browser login is bound to one-time state with a secure host-only cookie
and a separate upstream PKCE challenge. Only hashes of bearer credentials
and authorization codes persist. The grant and token are bound to this
Worker's MCP URL. Tokens expire after one hour. Reauthorization is required
after expiry. There is no refresh-token endpoint in the proof.

The only hosted database is the dedicated fixture D1 database. Optimistic
matching of id, owner, and version makes updates atomic. Create is
idempotent by draft ID. An identical edit retry of the preceding version
returns the same result, and older retries fail safely. Approval keys the
exact version and rendered bytes. Edits invalidate approval in the same
update. Duplicate approval does not extend its lifetime. The fixture
draft expires after 14 days, and approval expires after at most 24 hours.
Daily cleanup removes expired fixture drafts and transient OAuth records.
No production evidence, diagnostic, or audit tables are created. Any future
production workflow must retain drafts 90 days, raw evidence 30 days,
approvals 24 hours, diagnostics 7 days, and audit 1 year. Never log OAuth
request headers, code, state, access tokens, draft evidence, or tool bodies.

## Local verification

From `tools/recipe-import`, use Node 24, run `npm ci` and `npm test`.
The original 24 tests are unchanged. Seven new adapter tests cover
authorization, owner rejection, fixture/rendering, duplicate and concurrent
requests, version invalidation, expiration, and mocked end-to-end OAuth.
These are independent of the original Phase 5.1 compatibility tally.

For the workerd smoke test, use Wrangler 4.171.1 and its Miniflare
installation. From this directory run:

```sh
wrangler deploy --dry-run --config wrangler.toml --outdir /tmp/essex-mcp-bundle
cd /tmp/essex-mcp-bundle
node /absolute/path/to/mcp-poc/local-smoke.mjs /absolute/path/to/miniflare/dist/src/index.js ./worker.js
```

The smoke test seeds an ephemeral **local** D1 store through Miniflare,
checks responses of the compiled Worker, then restarts the isolate to
prove persistence. This never seeds any hosted token. Use the Cloudflare
Workers dashboard CPU metrics after authenticated hosted test requests.
Local elapsed time and a successful build are not proof that production
invocations stay within Workers Free's 10 ms CPU time. Record measured
request CPU, outcomes, and repeat count without copying secrets or logs.

## Isolated hosted setup and integration gate

The tracked config uses a placeholder database and loopback origin.
With Workers Free and an available D1 slot verified, create only the
fixture Worker and its fixture D1. Put their actual database ID and
HTTPS origin in the ignored `wrangler.deploy.toml`, apply migrations to
that binding, and deploy from that explicit config. Use an exact HTTPS
origin, without a trailing slash. Never reuse production bindings.

Register a **new GitHub OAuth App**, with the fixture Worker origin as
homepage and `<fixture-origin>/github/callback` as callback. Enter its
client ID and secret as Worker runtime bindings `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET`.

Configure ChatGPT's **Add custom MCP server** with
`<fixture-origin>/mcp`, OAuth, and predefined credentials. Choose a
unique `MCP_CLIENT_ID` and a strong random `MCP_CLIENT_SECRET`. Put them in
Worker bindings and the corresponding ChatGPT fields. Copy the exact
ChatGPT callback shown in the setup UI into `MCP_REDIRECT_URI`. If the UI
does not offer predefined credentials or a compatible callback, stop and
record the limitation. Do not add permissive client registration or relax
the redirect checks. Put secrets directly in the Cloudflare/ChatGPT settings
or use Wrangler's secret prompt. Do not send values in chat or commit them.

In an ordinary ChatGPT web conversation, select the private fixture MCP
plugin. Request `create_test_draft` with a fresh ID and
`https://recipes.example/fixtures/lemon-rice`. Review the returned
ingredients, instructions, attribution, and gaps. Approve revision 1
using its digest after explicit owner approval. Edit the title with its
version, verify revision 1 approval now fails, and approve revision 2
with the new digest. In another conversation retrieve the same ID. Check
that unauthenticated access is rejected and that tool confirmations label
the write tools correctly. Keep Phase 5.2A isolated. If Plus cannot invoke
the write tools, stop for an account decision.

Account owner verified Workers Free and eight available D1 slots before
this work. No R2, paid APIs, subscription changes, production secrets,
or production deployment are needed for this proof.
