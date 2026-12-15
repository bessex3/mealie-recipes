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
test. Native sharing and printing on the owner's phone and approval of the
About copy remain part of visual acceptance.

Phase 7 owns the authenticated administration landing page and any decision
to consolidate the existing links. Phase 8 owns favorites and serving
adjustment. Cooking mode, shopping lists and meal planning remain deferred.

## Phase 6.5 visual consistency follow-up

The Phase 6.5 candidate uses `assets/public-design.css` for shared public
tokens and component styles. `docs/ESSEX-DESIGN-SYSTEM.md` records the
palette comparison, component inventory, accessibility measurements and
open decisions. The local component guide source is
`docs/phase-6-style-guide.html`; the Pages build excludes it.

Review evidence includes original production, Phase 6 before, and updated
recipe and footer comparisons, the local guide, desktop/mobile previews and
print PDFs. All 17 pages were checked in Chromium at desktop and mobile
widths. The catalog remains identical to the original with eight managed
photos. Website tests, importer tests in the separate checkout, and the
workerd redirect regression were rerun. Owner approval is pending on the
palette and light recipe canvas. No production release is authorized.
