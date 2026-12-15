# Phase 6 development and acceptance

**GO for owner visual acceptance.** Development baseline
`db127628d85909fc0e206b3ec6f6beea92c5dbfa` on production main. Isolated
branch `dev/essex-house-recipes-phase-6`. Baseline and candidate both
contain 17 recipes and eight managed recipe photos. Catalog JSON was
compared against the baseline and matched. The production recipe HTML
files and photo assets were outside the development diff.

| Phase | Result |
| --- | --- |
| 6.1 | Share, Print and Copy Link use visible labels and icons. Native share cancellation is silent. Clipboard failure displays a selectable permanent link. Builds with no trusted public URL expose Print. |
| 6.2 | Letter print output uses a cookbook layout with opt-in controls shown before native print. Photo, story and link default on when available. Browser print produces numbered directions and ingredient checkboxes. |
| 6.3 | Optional family subtitle, contributor and story, and personal notes, tips and history are rendered as text. Current recipes and their Recipe JSON-LD are preserved. |
| 6.4 | Responsive Home, Recipes and About navigation, the family tagline, and secondary Admin disclosure. The existing GitHub, authenticated Photo Admin, and Mealie links are available within Admin. |

## Changed files

- `index.html`, `assets/recipe-catalog.js` and `scripts/build-recipe-catalog.mjs`
  integrate the public experience into the current catalog and Pages build.
- `scripts/public-experience.mjs`, `assets/public-experience.js` and
  `assets/public-experience.css` provide the footer, action bar, print and
  optional presentation support.
- `about.html` holds the proposed About page for owner review.
- `scripts/phase6-browser.mjs` exercises the candidate in Chromium.
- `docs/DECISIONS.md` and this document record the decisions and acceptance.

## Optional recipe presentation

An optional inert script with type `application/json` and ID
`essex-recipe-presentation` can sit alongside the existing Recipe JSON-LD.
Use a JSON object. For family recipes set `kind` to `family` and supply
`subtitle`, `storyHeading`, `story` and `contributor` as available.
For personal recipes use `kind: "personal"` and optional `subtitle`,
`notes`, `tips` and `history`. The author and source stay in the
existing recipe data. Imported recipes can use their existing markup.
The renderer ignores invalid or empty values, uses text nodes, and splits
story paragraphs on blank lines. When generating the inert script, escape
less-than signs as JSON Unicode escapes before inserting the serialized
record into HTML. Public presentation accepts no raw HTML for these fields.

The approved Mary's Peanut Butter Pie story was exercised from a local
fixture file outside Git. Its recipe body uses synthetic ingredients and
directions, and the image is explicitly labeled as a layout sample. The
handwritten source and the family recipe were outside the public build
and catalog.

## Proposed About copy

**About our recipe collection**

Essex House Recipes is a place to keep family favorites, share new
discoveries, and remember the people who passed recipes along.

**Recipes and the memories they hold**

Some recipes carry a story, a note from the cook, or a tip worth keeping.
We include those details when we know them. When a recipe comes from
another cook, we credit the creator and link to the source when available.

A “Browse the recipe collection” link returns visitors to the existing
catalog. The design uses the site's forest-green header, cream surface,
Georgia headings and readable single column.

## Verification and review artifacts

Seven main-branch tests, 46 importer and fixture tests in their separate
checkout, and the workerd redirect regression passed. Browser tests covered
all 17 recipe pages, legacy and custom canonical bases, encoded filenames,
unconfigured previews, search, nine Blackstone results, footer links, native
sharing with an emulated browser API, cancellation and copy fallback,
keyboard access, 44-pixel mobile buttons and mobile/tablet overflow. The
browser suite also exercised print control defaults and independent
toggles, photo/story absence, safe story handling, personal metadata,
config cancellation and post-print restoration.

Chromium's PDF output is US Letter. The family layout is one page with all
defaults and one page with photo and story disabled. A separate 65-step
synthetic fixture spans three nonblank pages and includes its final step.
Native OS share targets and the platform print dialog are items for
owner visual acceptance on physical devices.

Review files are in `/workspace/output` and kept outside Git. They include
before and after recipe screenshots at desktop and mobile widths, homepage
screenshots, the family story views, the mobile footer, the print controls,
and three PDF versions.

## Approval boundary

The isolated branch and local builds are the Phase 6 deliverables.
Production, repository variables, DNS, the active MCP Worker, OAuth,
D1 and the importer checkout were outside the change. The existing
trusted URL configuration controls shared links. Coordinate any domain-base
change separately. Photo Admin was checked through its existing unit test
and footer link. An authenticated production photo write was outside this
test. Native sharing and printing on the owner's phone remain part of visual acceptance.

Phase 7 owns the authenticated administration landing page and any decision
to consolidate the existing links. Phase 8 owns favorites and serving
adjustment. Cooking mode, shopping lists and meal planning remain deferred.

## Final Phase 6.5 acceptance

Production reference is `db127628`, original Phase 6 is `d515944`,
and the previous visual candidate is `aab24ae`. The final revision is
on `dev/essex-house-recipes-phase-6`; the package manifest gives its SHA.

The final build uses the owner-approved Warm Cream canvas and branded
Forest Green header on all 17 recipes, including legacy pages. The
centered footer and gold italic tagline are preserved. The About page
uses the exact approved owner copy. The catalog still contains 17
recipes, eight managed photos and nine Blackstone recipes. Raw recipe
sources were unchanged and transformed recipe JSON-LD and checkbox and
image counts were verified. The generated public version of a future
standalone import automatically receives the same design.

| Test | Result |
| --- | --- |
| Website, catalog and Photo Admin URL unit tests | 9 passed |
| Importer, fixture and foundation regressions at `84df4de` | 46 passed |
| workerd redirect regression | Passed |
| Chromium desktop and mobile, plus representative tablet views | Passed. All recipes checked for a single branded header, light canvas, footer, actions, checklists and mobile overflow |
| Sharing, clipboard and printing | Passed browser simulations and representative PDF checks. US Letter sample PDFs span one, one and three pages |
| Physical Android/iOS native share and print | Pending owner review |

Measured WCAG relative luminance contrast:

| Pair | Ratio |
| --- | --- |
| White header text on Forest Green | 11.66:1 |
| Warm Gold tagline and dark focus on Forest Green | 7.65:1 |
| Body Ink on Warm Cream | 12.37:1 |
| Control Border on white and Warm Cream | 3.77:1 and 3.37:1 |
| Forest Green on hover and pressed fills | 9.88:1 and 9.08:1 |
| Light-surface focus outline on Warm Cream | 5.28:1 |
| Disabled text on Warm Cream | 6.36:1 |
| Soft Gray Green on Forest Green | 8.11:1 |
| White on Sage, and Warm Gold on Warm Cream | 3.81:1 and 1.36:1. Excluded for standard text |

The preview uses the existing trusted custom-domain URL for copy/share.
Those actions reference public recipe URLs while navigation in the preview
stays relative. The preview has no unpublished family fixture. Photo Admin
remains an existing external production link under Admin. Avoid using it
for a preview test write.

GO for owner acceptance. Separate approval is required for release.
