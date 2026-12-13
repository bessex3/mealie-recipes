# Essex House Recipes domain migration compatibility audit

## A. Executive summary

**Recommendation: approve remediation and a rehearsal before approving January 2027 cutover.** The static site is portable to the root of recipes.EssexTech.dev. Keep GitHub Pages, Cloudflare DNS and the existing photo Worker. Complexity is moderate because public URL identity also affects the clipboard, photo metadata, manual Mealie imports and the separate Sites MCP plugin. GitHub's redirect and initial certificate provisioning are the principal availability risks.

- Migration branch: `dev/essextech-domain-migration`, created in an isolated worktree after confirming the existing checkout was clean.
- Production baseline: `50346785ae86d96a392a866cdd89919dfd1fd661`. Pages reports GitHub Actions, no custom domain, and HTTPS enforcement active at the project URL. Workflow run 48226850957 succeeded for this baseline.
- Separate importer baseline and remote head: `c63dafa6d23c75730cf31d7533aac8bbe68f9fc2`. The importer working tree and its ignored working files were preserved.
- Live catalog: 17 unique recipe files, structurally identical recipe data to the generated catalog, seven photographed cards. Actual UI filter counts are Blackstone 9, Main Dish 5, Breakfast 2, Dessert 2, Main dishes 2, and one each for Burgers, Cookies, Desserts, Dinner, Pasta, Pizza, Sandwiches and Side dishes. Counts overlap. The UI merges case variants of Main dishes, but singular and plural labels remain distinct.

## B. Compatibility matrix

| Audit | Status | Evidence and recommended action |
|---|---|---|
| CA-01 Homepage | Passed | Runtime at both mounts. Inline CSS and relative asset scripts in `index.html:1–2`, no font or library CDN. GitHub, Mealie and Worker links are intentional external destinations. Preserve relative application links. |
| CA-02 Catalog | Change required | Runtime loaded the generated JSON, filters, search and navigation. `assets/recipe-catalog.js:3,66–79` uses the fixed project base only for clipboard and prompt fallback. `:108–137` revalidates relative JSON and caches last success by origin. Use an explicit, trusted public base. |
| CA-03 Recipe files | Passed with conditions | Runtime checked all 17 pages, first ingredient checkbox, parsed Recipe JSON-LD and checked local links and images. Source scan found relative navigation where present, no canonical link tags, and seven legacy absolute structured image URLs. Keep filenames, publisher attribution and instruction/ingredient content intact. Validate externally referenced sources separately if needed. |
| CA-04 Photography | Change required | Seven managed index entries resolve and seven images render in cards and recipe pages. `scripts/build-recipe-catalog.mjs:41–64` uses valid index paths or an embedded data URI fallback. Existing synthetic test covers both. Relative display paths work. `photo-admin/recipe.mjs:35–51` writes a legacy absolute schema image and removes it on deletion. Fix future writes and migrate existing schema images independently of photo binaries. |
| CA-05 Photo administration | Passed with conditions | Source and local route checks. `photo-admin/worker.mjs:29,59–112,189–207` pins the Worker origin, uses state/PKCE and exact Worker callback, host-only Secure/HttpOnly/SameSite=Lax cookies, expiring GitHub user tokens and owner ID. No cross-origin API integration is needed by the footer and there are no CORS relaxations to add. D1 stores hashed session IDs, the expiring token and expiry, with sign-out/cleanup (`schema.sql:1–10`, Worker `:245–249`). The editor uses same-origin API previews from branch blobs (`:227–235`), and atomic expected-head GitHub commits for HTML, index and photo (`:143–186`). `:192–193` restricts target to main or the photo development branch. Keep Worker address, ADMIN_ORIGIN, callback, CORS, cookies, owner, credentials, D1 and branch bindings. Eventually update the editor's public-site return link and schema image base. Live dashboard bindings and authenticated flows were not exercised. |
| CA-06 Mealie | Passed with conditions | Source, local JSON-LD and mocked adapter tests. Manual URL copy depends on public HTTPS and server reachability. No Mealie traffic. Automated integration remains on hold. After cutover the owner should paste one new-domain URL manually, leave ingredient parsing off, and compare title, quantities, instructions, times, servings and an authorized photo. Check the legacy URL only if needed to evaluate redirect compatibility. Avoid duplicate creation. |
| CA-07 Importer | Passed with conditions | Read-only review and 24 green tests. `extract.mjs:41–66,119–129` and `http.mjs:61+` extract and normalize source data with bounded allowlisted fetching. `render-draft.mjs:64,114,160` emits and validates schema and visible content. `SKILL.md:29–56` preserves source/editorial separation and publication review. The renderer is independent of the public host. Historical external-validation references can remain historical. Update current examples/fixtures in a separately approved importer task. `mealie.mjs:6,23–26` has an active old-base check, but the adapter stays disabled. |
| CA-08 Private ChatGPT plugin | Blocked | No matching hosted project or plugin surfaced via accessible Site ownership, personal plugin ownership and plugin search. No hosted configuration inspected. Confirm its actual source and settings with the owner. Keep the approved Sites MCP architecture and verify publication destination, generated public URLs, verification requests and draft approvals. See ET-006. This blocks certifying the plugin, with a separate release gate below. |
| CA-09 Mobile/browser | Passed with conditions | Desktop and Android/iOS viewport emulation in Chromium. Cache and clipboard behavior exercised locally. No committed service worker or manifest found. The new origin starts with empty localStorage and browser/HTTP cache. No app sessionStorage found and ingredient checkbox state is not migrated. Worker sessions stay on the Worker host. Verify native Safari and Chrome before release. Update bookmarks and recreate home-screen shortcuts after redirects are verified. |
| CA-10 Deployment | Passed with conditions | GitHub API reports workflow publishing, current project URL and no CNAME setting. `.github/workflows/pages.yml:19–25,27–50` builds `_site`, deploys only from main and checks main head. Use repository settings and DNS-only CNAME. Production DNS and certificate provisioning remain pending by design. |
| CA-11 Recovery | Passed with conditions | Source-based rollback plan below. Rehearse with a disposable site before release. Production rollback was not executed. |

## C. Issue register

| ID | Severity | Evidence and affected files | Resolution and dependencies | Required test and migration gate |
|---|---|---|---|---|
| ET-001 | High | `assets/recipe-catalog.js:3,66–79`, both mounts copy old URL | Inject a trusted public base via build configuration. Maintain relative navigation. In preview/local, use an explicit public base only when intended, or disable public copy when absent. | Assert both production configurations, clipboard fallback, unpublished previews. **Gate: yes.** |
| ET-002 | Low | Importer `README.md:153`, `PHASE-2.md` legacy URLs; `mealie.mjs:6,23–26` actively validates old base | Label historical URLs and update current examples. If Mealie ever resumes, explicitly validate approved origins and paths and verify safe redirect and duplicate handling. | Mock both origins without contacting Mealie. **Gate: no while adapter is disabled.** |
| ET-003 | Medium | `assets/recipe-catalog.js:4,108–137`, origin-bound cache; bookmarks and home-screen shortcuts | Keep legacy redirects and publish instructions to replace shortcuts, without exporting browser state. | Fresh profile, legacy deep links, Android Chrome and iOS Safari. **Gate: redirects and native smoke tests.** |
| ET-004 | High | Relative links/photos verified. Seven legacy schema images in Blackstone_Breakfast_Crunchwraps, Blackstone_Grilled_Cheese_Sloppy_Joes, Blackstone_Supreme_Pizza, Blackstone_Cajun_Tortellini, Blackstone_Parmesan_Chicken, Dirty_Tacos_Blackstone_Mobile and Blackstone_Jalapeno_Popper_Smash_Tacos HTML (Recipe JSON-LD). No canonical tags. | Change managed image URL output and affected fields only. Consider build-time canonical HTML tags from trusted configuration, with no changes to original source attribution. Coordinate Worker updates. | Check URLs, HTTP/image MIME and deep paths from both origins. **Gate: yes for structured photo portability.** |
| ET-005 | High | `photo-admin/recipe.mjs:1,35–51`, `photo-admin/public/index.html:11`, Worker `:143–186` | Provide configured public recipe base and return link. Keep admin origin and callbacks. Coordinate against latest main and test using dev/mocks. Existing footer config can remain. | Owner sign-in/read preview, mock or dev add/remove, concurrent head rejection, later authorized production smoke. **Gate: yes for editor continuity.** |
| ET-006 | High | Hosted Sites MCP configuration unavailable; importer `SKILL.md:29–56` documents local review only | Obtain read-only access or a redacted config/code export. Check website base separately from repo/branch, GitHub permissions, hosted auth/callbacks, private draft/evidence storage, exact-version approval, receipts and status probes. Preserve current hosted architecture. | Verify test draft and receipt links, stale approval rejection and duplicate handling in approved test destination. **Gate: yes for plugin cutover; site-only release requires the owner to explicitly defer plugin use or confirm independence.** |
| ET-007 | High | Pages API, workflow `:19–50`, GitHub custom domain docs | Provision GitHub Pages HTTPS before promoting new links. Cloudflare Universal SSL doesn't serve traffic for a DNS-only record. GitHub redirects may start during provisioning. | Verify DNS, certificate hostname and old deep links without bypassing TLS. **Gate: yes.** |
| ET-008 | Low | README `:16–18` describes root/main publishing without clarifying Actions; workflow and API identify actual deployment source | Correct documentation; keep Actions and `_site`. Avoid CNAME repository file for this workflow. | Check Pages source and branch gating. **Gate: no.** |

`new URL('./', window.location.href)` resolves the expected directory at both public mounts, but also emits localhost or private preview origins and may follow a noncanonical alias. It is suitable for relative navigation or local asset discovery. For Copy Mealie URL, canonical links and photo schema, use one explicitly configured **public** HTTPS base per release, with URL construction from validated filenames and photo paths. Keep preview behavior explicit and preserve publisher URLs in attribution.

## D. Test results and limits

Node v24.22.3 and Chromium 156 on Linux. Used current production main and a separate, unmodified importer checkout. Commands:

- `node --test` in the migration worktree: **4 passed, 0 failed, 0 skipped**. No dedicated checked-in Worker suite or other production test suite was found.
- `npm --prefix tools/recipe-import test` in the importer checkout: **24 passed, 0 failed, 0 skipped**. Mocked video, Mealie and network-policy tests, extraction and renderer coverage.
- `node scripts/build-recipe-catalog.mjs /workspace/work/essex-domain-built`: built 17 recipes. Read the public catalog via curl and compared all entries with the generated artifact.
- `node docs/audit/domain-browser.cjs ../essex-domain-built ../essex-live-catalog.json`: two isolated local mounts using the same generated files, each with desktop, Pixel 7 and iPhone 13 viewport profiles. **6 profiles passed, 0 failed.** Each profile loaded all 17 recipes and decoded seven recipe images. The legacy clipboard payload appeared in every profile. The harness captures clipboard payload via a stub and aborts external requests. It checks local links, image decode, viewport overflow, browser console errors, filters, search, navigation and basic Recipe shape. It is not a native Safari, operating-system clipboard, external link availability, or full Schema.org validator test.
- Inline Node assertions exercised photo edits in memory for seven managed photos, plus Worker rejection of wrong origin, wrong write Origin, missing session, and unapproved branch. No D1, OAuth or GitHub photo writes were used.
- `gh api repos/bessex3/mealie-recipes/pages` and read-only Actions queries identified current Pages configuration and baseline deployment. GitHub official domain/HTTPS and Cloudflare proxy/DNS documentation reviewed.

Live OAuth, D1, plugin behavior, new DNS/TLS, remote redirect behavior and manual Mealie import were outside runtime validation. Publisher links were preserved and inspected, with external availability excluded. Native device assistance is recommended for shortcuts, clipboard and editor smoke tests.

## E. Remediation sequence

1. **Approve code changes separately.** Low complexity: parameterize the public recipe base for the site, retain relative links, test old/new copy values and preview fallback. Keep generated catalog output out of source. Correct README.
2. Moderate complexity: coordinate photo writer base and editor return link with existing managed schema image fields. Use narrow changes to `photo-admin/recipe.mjs`, Worker configuration/asset rendering as appropriate, and seven recipe schema image values. Preserve filenames, photos, index, attribution and all creative/editorial fields. Test photo edits against a recent branch head; pause production photo writes during the final coordination window if needed.
3. Review Sites MCP configuration separately. If it stores a public base, update it under its own approval, preserve repo/branch routing, and revalidate immutable draft approvals tied to exact bytes and destination. Keep Mealie disabled.
4. Run both suites, strict dual-mount browser checks, mocked Worker tests and native Android/iOS smoke tests. Rehearse TLS and rollback on an isolated test site if approved. Obtain cutover approval and record a rollback deadline before any settings or production edits.

## F. Production cutover and rollback

1. Snapshot current main SHA, Pages source/domain/HTTPS settings, latest successful deployment, DNS values and relevant public URL settings, without copying secrets. Check domain ownership verification remains valid and preserve its TXT. Recheck latest recipe count and capture a known photo and deep recipe URL. Coordinate readiness with the photo Worker and Sites plugin owners.
2. Stage and approve release changes. Keep old-base behavior until the new endpoint is verified. In a scheduled window go to **bessex3/mealie-recipes → Settings → Pages → Custom domain**, enter `recipes.essextech.dev` and save. Keep GitHub Actions as source. With this source GitHub ignores repository CNAME files and creates none.
3. In Cloudflare create **CNAME** name `recipes`, target `bessex3.github.io`, **DNS only** (gray cloud), TTL Auto. Exclude the project path from the DNS target. Remove conflicting records for that name only if verified and approved. Do not use wildcard DNS, change apex routing, or enable proxying for this launch. DNS-only means Cloudflare manages resolution and GitHub handles HTTPS and traffic.
4. Check authoritative DNS and GitHub's DNS check. Wait for a valid GitHub Pages certificate for the custom hostname, then verify/enable **Enforce HTTPS** when available. Validate without skipping certificate checks. The .dev TLD is HSTS-preloaded, so HTTP is not a fallback. GitHub documents up to 24 hours for DNS propagation or HTTPS availability. Verify the original URL continuously because Pages may redirect it while TLS is pending. A single in-place Pages mapping cannot guarantee zero interruption during provisioning. If uninterrupted old-address access is a hard release requirement, rehearse the certificate transition and obtain explicit sign-off on the residual risk before using this plan.
5. Once HTTPS passes, activate the new public base in approved site/Worker changes and plugin settings as applicable. Verify root home, all recipe deep links, old project-path redirects, filters, photo assets and schema, copy URL, and the Worker footer/sign-in link. Sample authenticated editor read-only paths. Run the owner-approved manual Mealie check separately. Promote bookmarks and shortcuts only after validation.
6. Roll back on redirect to an unavailable host, failed HTTPS outside the agreed window, missing content/assets, publication or editor regressions. Pause publication/photo actions while restoring settings if needed. Remove or revert the new **recipes** DNS record and remove the repository custom domain in close succession (DNS first to avoid pointing an unclaimed name at Pages). Keep verification TXT, Actions workflow and all other DNS untouched. Recheck DNS and legacy Pages directly from a fresh browser, accounting for cached redirects and DNS. Restore public URL variables/metadata selectively. If code must be reverted, create a forward revert from current main that preserves intervening recipe and photo commits. Resolve overlapping image metadata against the current index and never reset or force-push main. Run the usual Pages deployment only with rollback authorization, verify the catalog count against current main, photos, exact links and editor access, and record the recovery SHA.

Official references: [GitHub custom domain setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) · [GitHub HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) · [Cloudflare proxy status](https://developers.cloudflare.com/dns/proxy-status/) · [Cloudflare DNS record types](https://developers.cloudflare.com/dns/manage-dns-records/reference/dns-record-types/) · [.dev HTTPS requirements](https://www.registry.google/domains/dev/)

## G. Enhancement parking lot

- PL-001 Move photo administration to an EssexTech.dev subdomain.
- PL-002 Evaluate Cloudflare Workers for recipe website hosting.
- PL-003 Evaluate Cloudflare R2 for recipe photography.
- PL-004 Create the EssexTech.dev central landing page.
- PL-005 Establish centralized authentication for future applications.

Audit only. No production writes, account changes, API credits, purchases or recurring expenses. Request approval for remediation and rehearsal before proceeding. Production cutover requires separate approval.

## Remediation and isolated rehearsal update

The isolated branch began clean at audit commit `8cdf43a`. Remote main still
resolved to `50346785ae86d96a392a866cdd89919dfd1fd661`. No interim production
commits were observed. A fresh pull of the public catalog still matched 17
unique recipes, seven photographed cards and nine Blackstone entries.
The importer branch remained at `c63dafa6d23c75730cf31d7533aac8bbe68f9fc2`.

| Issue | Remediation result |
|---|---|
| ET-001 / R-001 | Implemented. The build validates the exact configured public base, generates the browser configuration and leaves copy disabled for unconfigured local and development builds. Filenames are percent-encoded as one path segment. Internal links stay relative. Actions defaults to the current production URL. |
| ET-004 / R-002 | Implemented. Seven sources store portable managed image paths. The build converts managed images to absolute URLs from the photo index for configured releases. Local builds retain relative image metadata. Source and built output comparison found no recipe changes beyond managed image metadata. |
| ET-005 / R-003 | Implemented in source. The Worker renders the return link from the validated configuration and uses that base on photo writes. Owner checks, origin, session and branch mechanisms are preserved. Local mocked add, crop, replace and remove passed with both public bases and relative development metadata. |
| ET-003, ET-008 / R-004 | README and runbook cover Actions configuration, origin-scoped storage, mobile shortcuts, manual Mealie validation and recovery. Native device checks remain a release gate. |
| ET-002 | Historical importer references and the disabled Mealie adapter remain on the separate branch. |
| ET-006 | Discovery found no matching project in the accessible Sites, plugin ownership or plugin search results. Hosted configuration remains unverified. The runbook records exact checks for read-only access and a separate hosted validation. |
| ET-007 | Local TLS and redirects rehearsed. GitHub certificate timing, authoritative DNS propagation and external redirect behavior remain production or separately approved rehearsal checks. |

### Updated compatibility matrix

| Audit | Status | Remediation evidence or remaining dependency |
|---|---|---|
| CA-01 Homepage | Passed | Browser-tested relative links and generated configuration at both mount paths. |
| CA-02 Catalog | Passed | Same catalog as live. Both configured clipboard bases and encoding tested. Local and preview copy disabled. |
| CA-03 Recipe files | Passed | All 17 recipes validated. Compared 51 built recipe files against baseline for visual markup and JSON-LD semantics. |
| CA-04 Photography | Passed | Seven card and recipe images decode. The three builds yielded matching managed image URLs or relative paths. |
| CA-05 Photo administration | Passed with conditions | Mocked authenticated photo workflow and rejection checks passed. Hosted owner login and actual D1 bindings await authorized smoke testing. |
| CA-06 Mealie | Passed with conditions | Local schema and mocked adapter tests only. Manual owner validation remains separate. |
| CA-07 Importer | Passed with conditions | 24 tests passed at the original importer SHA. Disabled adapter host validation is still legacy. |
| CA-08 Private ChatGPT plugin | Blocked | Hosted configuration unavailable. Read-only access or owner verification and a test publication are required before certifying this component. |
| CA-09 Mobile/browser | Passed with conditions | Mobile viewport checks passed in Chromium. Native Android/iOS and installed shortcut behavior remain to verify. |
| CA-10 Deployment | Passed with conditions | Verified local TLS, hostname mismatch rejection and simulated redirects. GitHub provisioning and DNS-only mapping await approval. |
| CA-11 Recovery | Passed with conditions | Restored legacy mount in the simulation. Runbook includes scoped forward reverts and an outage budget requiring owner approval. |

### Reproduction and release gates

- `node --test` produced 7 passing tests, including the original four catalog
  tests and three new configuration/Worker tests. No tests failed or skipped.
  `npm --prefix ../mealie-recipes/tools/recipe-import test` produced 24 passing
  importer tests, no failures or skips.
- Build with `PUBLIC_RECIPE_BASE` set separately to each approved URL, then build
  with it unset. Run `node docs/audit/domain-browser.cjs <build> <live-catalog-json>
  <cert.pem> <key.pem> '<expected-base-or-empty>' [local-hostname]` for each.
  Use a self-signed localhost certificate with SANs for DNS localhost and IP
  127.0.0.1. Node verifies positive trust and rejects both missing trust and
  mismatched names. Chromium pins only the local test key. The harness aborts
  external browser requests. Final result: 24 browser profiles passed across
  both mounts and desktop/Android/iOS profiles, with legacy, future, local and
  a separate localhost preview origin. The initial run found that Playwright's separate
  HTTP client did not inherit the Chromium certificate pin. The harness now uses
  the already verified Node HTTPS client with its explicit local trust anchor.
- Local mocked Worker UI test used an in-memory SQLite session store and GitHub
  fixtures across desktop, iPhone and Android viewports. There were no API calls
  to GitHub from that harness, D1 requests, Mealie requests or provider credits.
- [Production cutover and recovery runbook](essextech-cutover.md) includes DNS,
  TLS, legacy redirect timing, explicit stop conditions and selective rollback.
  A live temporary-domain rehearsal requires separate approval.
