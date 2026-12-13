# mealie-recipes
Essex House Recipes

## Version 1.2 photo administration

The recipe library stays on GitHub Pages. The separate Cloudflare Worker runs the
photo editor and checks the GitHub account ID of the repository owner before it
creates an editor session. Uploads are cropped and compressed in the browser.
The Worker accepts only bounded baseline JPEGs and rejects EXIF and other
arbitrary application metadata. The GitHub token stays in the Worker's D1
database for the session, which lasts at most 30 minutes. The browser keeps an
opaque session cookie. D1 rows are removed on sign-out or expiration cleanup.

### Set up a development editor

1. Confirm the Pages publishing source in **Settings → Pages**. The site
   currently publishes from the root of `main`. Keep development writes on
   `dev/v1.2-photo-management`.
2. In the owner's Cloudflare account, enable the Worker Free plan and reserve
   a `workers.dev` subdomain. With Wrangler authenticated, run
   `npx wrangler d1 create essex-house-photo-admin-dev` from `photo-admin/`.
3. In the `bessex3` GitHub account, register a private GitHub App available only
   on this account. Set the callback to the exact Worker origin followed by
   `/oauth/callback`. Enable expiring user authorization tokens, turn off
   webhooks, request **Contents: Read and write**, and install the app only on
   `mealie-recipes`. The editor uses a client secret for the OAuth exchange. It
   does not require an installation private key.
4. Copy `wrangler.example.toml` to `wrangler.toml` and fill in the origin, public
   GitHub App client ID, and D1 ID. Keep the origin free of a trailing slash.
   Run `npx wrangler d1 execute essex-house-photo-admin-dev --remote --file=schema.sql`.
5. When deployment is authorized, put the client secret directly into Cloudflare
   with `npx wrangler secret put GITHUB_CLIENT_SECRET` and deploy with
   `npx wrangler deploy`. Configure the secret outside source control and avoid
   posting it in chat. Open the development Worker directly to test sign-in.

### Manage a photograph

Sign in with GitHub, select a recipe, and choose **Take a photo**, **Choose
from gallery**, or **Crop current photo**. Adjust the crop and save. To remove
a photo, use **Remove photo** and confirm. Browser-supported HEIC can be
opened directly. If the browser cannot open it, use a JPEG export.

The editor commits the image, image index, and recipe metadata together.
If the branch changes while the editor is open, reload and make the crop
again. On the production branch, allow time for GitHub Pages to build. A
photo removed from the current site can still be recovered from Git history,
which is public. A previously imported Mealie recipe may need to be refreshed
or reimported to pick up the updated image.

### Release and recovery

After separate release approval, configure a production Worker and a
separate D1 database. Add the production OAuth callback to the GitHub App.
Set the production Worker's `RECIPE_BRANCH` to `main` and set the production
Worker origin in `assets/photo-admin-config.js`. Confirm the Pages destination
and that the app can write under the repository's branch rules. Exercise an
owner photo commit and confirm the Pages deployment, then check the public
card, standalone recipe, and Mealie import. Keep the development editor on
its development branch.

To revoke a browser session, sign out. To revoke the app's GitHub access, revoke
its authorization from the GitHub account settings or uninstall the app.
Rotate the client secret if it is exposed. To undo a photo edit, revert the
whole photo commit so the index, HTML, and image asset agree.

## V1.2.1 catalog maintenance

Keep each recipe's primary category in Schema.org `recipeCategory`. The
catalog accepts a single string or an existing array and displays the first
nonempty category on the card. Additional filters come from exact keywords
in the controlled mapping in `scripts/build-recipe-catalog.mjs`. Use
`Blackstone` for Blackstone recipes. The `cookies` keyword also populates the
existing Cookies filter. Keyword and category comparisons ignore differences
in case and repeated whitespace. Other keywords remain recipe metadata.

The catalog is generated from the same checkout as the deployed pages. Root
HTML files with valid Recipe JSON-LD become cards. The filename determines
the link. If a canonical file and a numbered upload copy appear to be the
same recipe, resolve the build error by reviewing both files in GitHub.
Choose the canonical URL and make any cleanup in a reviewed commit.

The build reads the existing recipe photo index and supports embedded
images. An unavailable catalog leaves the last successful catalog visible
when browser storage is available. A cached card can still point to an older
page until the next successful refresh.

### Validate a change locally

Run these commands from the repository root with Node.js 24. Use a new
output directory each time.

```sh
node --test scripts/build-recipe-catalog.test.mjs
node scripts/build-recipe-catalog.mjs /tmp/essex-recipes-preview
python3 -m http.server 3000 --directory /tmp/essex-recipes-preview
```

Open the local homepage and confirm Blackstone shows eight recipes. Verify
search, the canonical cookie URL, and the Dirty Tacos photo. For authenticated
regression testing, use a development editor and test add, crop, replace,
and remove. Confirm a photo commit on a branch with the workflow triggers a
catalog build before switching production publishing. In Mealie, import
representative recipe URLs with **Parse recipe ingredients after import**
unchecked.

### Release and rollback

The workflow validates development pushes and pull requests. Only `main`
can deploy Pages. After release approval, switch **Settings → Pages → Build
and deployment → Source** to **GitHub Actions**, then merge the approved
changes and confirm the Pages deployment. If the workflow already ran before
the source was switched, rerun it on the current `main` commit.

To roll back, revert the release on `main` and restore **Deploy from a branch**
with `main` and `/ (root)` in Pages settings. Verify the successful Pages
build and the live homepage. If later photo updates or other changes landed,
review the revert diff to preserve those commits.

## Public recipe addresses

The catalog uses relative navigation and a generated public URL configuration.
For an isolated build, run `node scripts/build-recipe-catalog.mjs <unused-output-directory>`
with `PUBLIC_RECIPE_BASE` unset. Copy Mealie URL is disabled in that build and
managed Recipe JSON-LD images use relative paths.

GitHub Actions uses the repository Actions variable `PUBLIC_RECIPE_BASE` for
production builds. An unset variable keeps the existing GitHub Pages URL.
Only the exact GitHub Pages production base and the future EssexTech.dev
recipe base are accepted. The workflow leaves the value empty on development
branches and pull requests. Generated configuration and catalog JSON belong
in the build output.

For the production photo editor, use the corresponding Worker runtime variable
`PUBLIC_RECIPE_BASE`. The production editor falls back to the existing Pages
base when the variable is absent. The development editor defaults to relative
structured image paths. Keep `ADMIN_ORIGIN` and OAuth settings tied to the
Worker itself.

Activate the EssexTech.dev base in both environments only after validating the
custom domain certificate and redirects. Follow the
[cutover and rollback runbook](docs/audit/essextech-cutover.md).
