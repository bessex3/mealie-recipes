# EssexTech.dev live infrastructure rehearsal

## Preparation checkpoint

Production cutover remains outside this rehearsal. The local remediation
commit `09522204a29c485c8065fd2a700fa299f96092ca` was verified on a clean
`dev/essextech-domain-migration` checkout. Remote production main was
`50346785ae86d96a392a866cdd89919dfd1fd661` and the importer branch remained
`c63dafa6d23c75730cf31d7533aac8bbe68f9fc2`. The production Pages API returned
workflow hosting with no custom domain.

| UTC | Observation |
|---|---|
| 2026-12-13 shortly before 03:11:24 | Signed-in GitHub API showed `bessex3`. The proposed repository returned HTTP 404 and was absent from the owned repository listing. Public repositories qualify for GitHub Pages on GitHub Free. |
| 2026-12-13 after 03:11:24 | Google Public DNS returned no A, AAAA or CNAME answers for the rehearsal hostname. This is preflight only, from one resolver. |
| 2026-12-13 03:11:44 | GitHub repository creation was attempted. The integration returned HTTP 403, “Resource not accessible by integration.” |

Only synthetic fixture files were prepared locally in
`/workspace/work/essextech-live-rehearsal/site/`. They include a root page, a
nested page, a relative SVG and a link with two query parameters. The marker is
`essex-rehearsal-v1`. The live deployment and its timing remain pending.

## Resume sequence

1. The repository owner creates the empty public repository
   `bessex3/essextech-infrastructure-rehearsal` and grants the Codex connector
   access to that repository, retaining existing selections. If the integration
   cannot administer Pages, coordinate the repository-only Pages setting with
   the owner. No credentials are needed from the owner in chat.
2. Publish only the synthetic site and verify the temporary default project
   URL at root and nested paths. Record creation and deployment times and
   confirm production Pages remains unchanged.
3. Coordinate a live window with the owner. Start observing the temporary
   legacy endpoint before setting the rehearsal custom domain in Pages. After
   the repository claims the domain, the owner sets a **DNS-only CNAME** named
   `rehearsal` pointing to `bessex3.github.io` with TTL Auto. Capture the
   owner's save time. Leave the recipes hostname and existing DNS untouched.
4. Record first authoritative CNAME, first positive public-recursive answers
   and first successful certificate validation separately. Capture status,
   redirects, certificate errors, hostname and trust, HTTPS enforcement,
   deep-link query preservation and relative asset retrieval. Treat the
   first successful poll as an upper bound at its polling resolution.
5. Coordinate removal of the rehearsal CNAME with the owner and clear only
   the temporary Pages custom domain. Record time until the default address
   works directly again and until DNS no longer routes to rehearsal. Preserve
   evidence before asking whether to archive or delete the temporary repository.
   Deletion requires approval.

The proposed five- and thirty-minute production thresholds remain provisional.
No public rehearsal timing was collected at this checkpoint. The existing local
simulations and production cutover runbook still apply. No deployment, DNS
changes, production writes, Mealie access, paid API use or costs occurred.

[GitHub Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

## Default site checkpoint

The owner created the public rehearsal repository at 03:14:37 UTC on
2026-12-13. The synthetic fixture was pushed to its main branch and the push
was confirmed by 03:19:23 UTC (`0d6d269`). The Pages creation endpoint then
returned HTTP 403, “Resource not accessible by integration.” The owner needs
to enable Pages in the temporary repository settings before public verification.
No rehearsal custom domain or DNS changes were made.

The default Pages deployment succeeded at 03:22:50 UTC on 2026-12-13.
Its Actions run began at 03:22:26 UTC, an elapsed 24 seconds. At 03:22:57
UTC the project URL displayed the fixture marker over HTTPS. The nested
page with query parameters returned the expected marker and the public SVG
matched the deployed fixture. A direct request to the production site succeeded.
At 03:23:05 UTC the Pages custom-domain update returned HTTP 403 with
“Resource not accessible by integration.” The custom-domain and DNS changes
require the owner's coordinated manual steps. An HTTP observer was started for
the two rehearsal deep links.

## Custom-domain observation

On 2026-12-13 the owner confirmed both manual saves. Exact save times
were not supplied. The observer first received the custom deep link over
the Cloud proxy at 03:29:17 UTC. The preceding 03:29:02 probe failed at the
proxy CONNECT layer, so it does not establish a GitHub certificate error.
Google DNS gave no CNAME at 03:30:06 UTC. At about 03:30:13 UTC both Google
and Cloudflare recursive DNS returned the expected CNAME and 300-second TTL.
These are observation bounds from the queried vantage points.

The proxied custom homepage returned the fixture marker and the SVG returned
HTTP 200 with its expected media type. At 03:30:30 UTC the cache-busted legacy
deep link returned HTTP 200 without a Location redirect. The Pages API
reported the custom domain, no certificate status and HTTPS enforcement off.
The Cloud proxy presented its own certificate. A direct TLS connection was
unavailable from the environment, so public GitHub certificate issuance and
hostname verification remain unconfirmed. The production homepage returned
HTTP 200. No production changes were made.

After the owner retried, the Pages UI still reported `InvalidDNSError`.
At 03:33:43 UTC public DNS showed the correct CNAME and GitHub Pages
IPv4/IPv6 targets. No apex CAA was returned and the CNAME target's CAA
permitted Let's Encrypt. The observer recorded the first legacy deep-link
301 at 03:33:36 UTC, following a 200 at 03:33:21. The redirect preserved
the path and both query parameters and used HTTP while enforcement was
off. GitHub still reported no certificate status. This establishes that
redirects can begin before HTTPS readiness is confirmed.

## Certificate and redirect validation

Owner reports for December 12 EST, converted to December 13 UTC:

| Event | EST | UTC |
|---|---|---|
| GitHub reported certificate active | 11:12 PM | 04:12 |
| First owner-confirmed Android HTTPS access, including image and navigation | 11:13 PM | 04:13 |
| Enforce HTTPS enabled and confirmed | 11:14 PM | 04:14 |

Public recursive DNS was first confirmed from both queried resolvers at about
03:30:13 UTC. Certificate readiness reported by the owner followed that
observation by about 42 minutes. Neither the DNS save time nor the exact start
of GitHub provisioning is known. The first observed legacy redirect at
03:33:36 UTC preceded confirmed Android HTTPS access by about 39 minutes.
That is a window between observations, not a measured outage duration.

At 04:16:27 UTC the GitHub API independently reported the certificate approved
for rehearsal.essextech.dev and HTTPS enforcement enabled. Certificate
Transparency via Cert Spotter independently listed a Let's Encrypt YR2
certificate containing the exact hostname. Its validity start was 03:12:37 UTC
on December 13, which is not a certificate deployment or readiness timestamp.
Direct TLS was blocked by the Cloud network, and its HTTPS proxy uses its own
certificate. Owner-confirmed Android access provides the external browser
check. A direct origin chain inspection from the Cloud remains unverified.

The custom HTTP deep link returned 301 to the equivalent HTTPS URL. The
legacy HTTPS deep link returned 301 to the custom HTTP URL, then 301 to
HTTPS. The final response was HTTP 200, retained both test and version query
parameters, and matched the deployed nested fixture byte for byte. The
public SVG also matched its fixture. Production returned HTTP 200.

The proposed 30-minute readiness threshold would have expired before confirmed
certificate readiness in this rehearsal. Keep a short availability trigger
for confirmed user-facing failures. Treat readiness and availability as separate
clocks. A longer provisioning window alone does not prevent an interruption.
Finalize the production recommendation after measuring rollback.

## Controlled rollback handoff

Wait for a coordinated start, then capture both legacy and custom baselines.
The owner removes only the rehearsal CNAME in Cloudflare and clears the
rehearsal repository's custom domain in close succession, recording each
save time. Retain the repository and Pages source. Probe the legacy root,
nested page and SVG for direct 200 responses without a custom-domain redirect.
Check independent resolvers for CNAME withdrawal and report positive cache
persistence separately. Keep production settings and DNS untouched.

### Rollback validation checkpoint

The owner reported both removals saved, without exact timestamps. The 30-minute
observer ran from 04:19:28 through 04:49:23 UTC on December 13. At the last
sample all three legacy URLs still redirected and both queried resolvers still
returned the rehearsal CNAME. At 22:13 UTC, fresh checks reproduced those
results. GitHub Pages still reported the rehearsal custom domain, and main
still contained the GitHub-created CNAME file. Both public resolvers returned
the target with a 300-second TTL. Recovery and DNS withdrawal are unverified,
and no elapsed rollback time can be established. Production returned HTTP 200.

## Successful rollback on December 13

The owner reported both manual saves at about 5:19 PM EST (22:19 UTC).
GitHub recorded the rehearsal CNAME deletion commit `38cd610` at 5:19:18 PM
EST. From 5:20:32 through 5:20:51 PM EST the recovery probe confirmed the
default Pages URL, HTTPS enforcement and main at root. The homepage,
nested page and SVG each returned a direct HTTPS 200 and matched the
local fixtures byte for byte. The deep link with both query parameters
also returned 200 directly. Plain HTTP redirected to HTTPS on the
default hostname. These observations put confirmed recovery within about
two minutes of the reported saves. The precise transition time is unknown.

Google and Cloudflare public DNS had no CNAME, A or AAAA answer during
the same batch. At 5:21:03 PM EST both again returned no CNAME.
The first disappearance and duration of any stale cache are unknown.
The rehearsal repository remains public, retained and served by Pages.
Production Pages configuration and remote main and importer SHAs are
unchanged. An initial production probe timed out, and a fresh probe
returned HTTP 200. No costs were incurred.

## Production timing recommendation

Replace the 30-minute readiness cutoff with a proposed 60-minute
provisioning budget within a 90-minute staffed window. Reserve 30
minutes for rollback and verification. Apply the 60-minute budget only
while legacy access remains usable from independent clients. The
rehearsal took about 42 minutes from positive recursive DNS to reported
certificate readiness. This is an observation from one run and offers
no provider timing guarantee.

Keep the five-minute availability trigger for a confirmed legacy access
failure, including redirects to an unavailable HTTPS endpoint. Probe
every minute from two independent clients and start rollback immediately
for incorrect targets, insecure certificates or missing content. Escalate
if legacy HTTPS recovery is unconfirmed 15 minutes after rollback starts.
The successful restoration was observed within about two minutes, but
DNS, CDN and browser caches can outlast the configuration change.

If continuous availability is mandatory, hold the in-place cutover until
a continuity plan is approved. A redirect was observed before HTTPS was
confirmed, and the actual interruption duration was not measured.
