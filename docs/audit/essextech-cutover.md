# EssexTech.dev cutover and recovery runbook

**Production execution requires separate approval.** Retain GitHub Pages and the
existing Photo Admin Worker. Operator and observer should agree on the window,
rollback authority, and a way to communicate outside the recipe site.

## Pre-cutover

1. Read GitHub Pages settings and the remote main SHA. Compare to
   `50346785ae86d96a392a866cdd89919dfd1fd661`. Record the latest successful
   deployment, legacy URL, current HTTPS setting, DNS and nonsecret Worker
   configuration. Check the domain ownership verification TXT and keep it.
2. Review interim commits. Bring the remediation forward selectively onto current
   main for approval. Retain every legitimate recipe and photo edit. In a conflict,
   use the current photo index and preserve new binaries and attribution. Never
   reset main. Rebuild and record current counts and a known photographed deep link.
3. Verify both test suites, browser mounts, and photo editor checks. Coordinate a
   brief pause on publication/photo writes during the cutover itself. Review the
   hosted plugin with its owner or record explicit deferral of plugin use.
4. Before changing DNS, deploy approved remediation with the legacy
   `PUBLIC_RECIPE_BASE` (or leave it unset). Verify old links, structured photos and
   catalog. Stage the approved Worker update with the legacy value if needed.
   Confirm the authenticated editor opens and previews a photo without writing.

## Domain mapping and HTTPS

5. In GitHub **Settings → Pages → Custom domain**, enter
   `recipes.essextech.dev` and save. Keep GitHub Actions as the source.
   **This save can cause legacy GitHub Pages URLs to redirect**, potentially before
   the destination has working DNS or TLS. No repository CNAME is needed for
   workflow publishing.
6. In Cloudflare create only the **DNS-only CNAME** named `recipes` pointing
   to `bessex3.github.io`, TTL Auto. The target has no project path. Resolve
   conflicting records for that name only under cutover approval. Do not enable
   the proxy. Cloudflare Universal SSL does not terminate DNS-only traffic.
7. Check the authoritative CNAME, independent recursive resolvers and the Pages
   DNS status. Query an authoritative Cloudflare nameserver with
   `dig @<authoritative-nameserver> recipes.essextech.dev CNAME +noall +answer`
   and confirm the same target from an independent resolver. Test the old root and representative legacy deep links from a
   fresh browser. Observe the redirect chain and retain the original filenames.
8. Wait for a valid GitHub Pages certificate, without disabling certificate
   checks. Verify HTTPS hostname, chain, expiry and content. Enable or confirm
   **Enforce HTTPS** and verify the HTTPS redirects. The .dev domain requires
   HTTPS and offers no HTTP fallback. GitHub advises allowing up to 24 hours
   for HTTPS availability or DNS propagation.
9. **Proposed availability budget for owner approval:** no known user-facing
   outage outside the maintenance window. During the window sample both public
   addresses every minute. If legacy access redirects to an unavailable site
   for five consecutive minutes on independent clients, roll back. Use a
   90-minute staffed window with a 60-minute provisioning cutoff only while
   legacy access is usable. Reserve the final 30 minutes for rollback and
   verification. Escalate if legacy recovery remains unconfirmed 15 minutes
   after starting rollback. The rehearsal confirmed certificate readiness
   about 42 minutes after positive public DNS and restored legacy access
   within about two minutes of the reported rollback saves. Treat incorrect DNS, unexpected host redirects,
   broken photo/recipe content, or insecure TLS as immediate stop conditions.
   DNS and cached redirects may delay recovery. An in-place migration cannot
   guarantee uninterrupted service. If the owner requires that guarantee,
   stop before step 5 and agree on a separate continuity approach.

## Configuration activation and acceptance

10. Once the custom endpoint and redirects pass, open GitHub **Settings →
    Secrets and variables → Actions → Variables** and set the repository variable `PUBLIC_RECIPE_BASE=https://recipes.essextech.dev/`.
    Changing the variable alone does not rebuild Pages. Dispatch the existing
    workflow on current main under release approval and verify the deployed SHA.
    In the same window set the production Worker variable to that exact value
    and deploy the approved Worker version. Keep the Worker address, OAuth,
    GitHub App, cookies, D1 bindings and recipe branch intact.
11. Open the new root and every recipe deep link. Check catalog counts against
    current main, filters including Blackstone, search, photos, checkbox
    interaction, correct copied URLs and valid Recipe JSON-LD with absolute
    public image URLs. Confirm the old links redirect to the equivalent HTTPS
    paths. Check native Android Chrome and iOS Safari.
12. As the owner, verify Worker login, return link, and an authenticated recipe
    preview. Only if separately approved, test an actual photo change and confirm
    the resulting recipe schema URL and the Pages rebuild.
13. In the separately managed Sites MCP plugin, verify the deployed public URL
    setting, GitHub repository and branch, repo-scoped credentials, owner-only
    authentication, private draft/evidence stores, URLs in previews/receipts,
    and exact-version approval rejection after a draft changes. Verify status
    checks on a test publication. Existing approved drafts whose rendered
    bytes or publication destination changes require new approval. Keep Mealie
    automation disabled.
14. Separately, have the owner manually import one approved URL into Mealie
    with ingredient parsing off. Confirm title, ingredients, instructions, times
    and photo retrieval, and avoid duplicates. The migration test suite makes
    no Mealie requests.
15. Share the new HTTPS URL once accepted. Existing bookmarks and Android/iOS
    home-screen shortcuts may follow the redirect. Replace them so they point
    directly at the new domain. The new origin starts with a fresh catalog cache.
    No checkbox state is carried over, and the editor session stays on its Worker.
16. Record acceptance with DNS/TLS checks, deployed SHA, recipe counts, passing
    site and editor checks, and the plugin and manual Mealie decisions. Keep
    monitoring both URLs and resume writes after the acceptance checkpoint.

## Rollback

- Halt migration writes. Restore the previously approved public base in Actions
  and the Worker if activated. Remove or restore only the new DNS record and
  clear the Pages custom domain in close succession, withdrawing the CNAME first
  so an unclaimed GitHub Pages name is never deliberately left advertised.
  Keep domain verification and unrelated DNS, and confirm Pages HTTPS on the
  legacy endpoint. Track cached redirect behavior in a fresh browser.
- Prefer reverting individual migration changes in a forward commit from
  current main. Preserve new recipes, photo binaries, and current index entries.
  Adjust managed image metadata against the current index. Keep the existing
  Actions source and authorize any recovery deployment explicitly.
- Verify the current catalog count, deep links, structured photos, copied URL and
  authenticated preview on the legacy address. Record recovery time and SHA.
  Do not declare recovery until the legacy HTTPS URL works from independent
  clients. Cached DNS and redirects can outlast the configuration change.

## Optional live rehearsal

Request separate approval for a disposable Pages repository and an unadvertised
test hostname under EssexTech.dev. Use fixture-only content. Follow the same
Pages-first, DNS-only, TLS, old-deep-link and rollback sequence. Measure timing
and remove only rehearsal settings afterward. Local TLS verifies client trust
and route behavior. It cannot predict GitHub's certificate queue or DNS timing.

[GitHub custom-domain sequence](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) · [GitHub Pages HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) · [Cloudflare DNS and proxy behavior](https://developers.cloudflare.com/dns/proxy-status/)
