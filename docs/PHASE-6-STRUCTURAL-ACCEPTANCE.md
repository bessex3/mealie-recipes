# Phase 6.5 recipe component review

## Implementation and audit

The comparison starts at `18ae0ea` on `dev/essex-house-recipes-phase-6`.
All 17 recipes are accounted for in `component-audit.json`. The public
renderer handles 127 authored steps, including 29 existing instruction
checkboxes on four recipes. It decorates existing nodes instead of
recreating instructions from structured data.

| Component | Observed variations and applied standard |
| --- | --- |
| Title and subtitle | Prior Phase 6.5 build already uses one branded title header. Existing subtitle and description markup stays in that header where authored. |
| Photos | Eight managed images remain near the top of recipe content, with existing sizing and no photo placeholders. |
| Timing and yield | Legacy lines, pills and definition lists differ in available fields. Keep value and label pairings and style the existing pill and summary patterns. No missing value is synthesized. |
| Recipe actions | Keep the shared Share, Print and Copy Link bar before ingredients. Public links still depend on the configured trusted base. |
| Ingredients | Keep authored ingredient groups, checkbox nodes, and independent legacy reset behavior. |
| Instructions | Replace the visual differences between legacy labeled cards, legacy cards with checkboxes, ordered lists and grouped ordered lists. Style all as white numbered cards in a single continuous sequence. Preserve authored headings and all step text. |
| Stories, tips and notes | Use the existing optional family story component, the shared warm callout for authored tips and notes, and preserve meaningful recipe-specific sections including nutrition. The guide and test use illustrative family content. |
| Attribution and source links | Keep authored notes, contributor details and original links. Browser comparisons verify rendered main content and link targets against the previous branch build. |
| Header navigation and footer | Shared branding and navigation from the previous phase remain present on every recipe. |

The deployed importer was outside the change. Its ordinary and grouped
ordered-list output fits the shared public renderer. The browser suite also
exercises an imported-style synthetic recipe. The expanded browser
regression fails for missing required headings, navigation, cards,
numbering or card styles and for discrepancies in authored text, links,
image references or checkbox counts compared with the prior build.

## Test evidence

- 9 website, catalog and Photo Admin URL unit tests passed.
- 46 importer, fixture and foundation tests passed. The separate workerd
  redirect regression also passed.
- Chromium checked all 17 recipes at desktop and mobile widths, compared
  authored content with the previous build, matched card counts to Recipe
  JSON-LD and exercised existing step checkboxes and the legacy reset where
  available. The built catalog still matches the original 17-recipe baseline,
  including eight managed photos and nine Blackstone recipes.
- Print samples still use compact ordered lists on US Letter. The synthetic
  long recipe spans three pages. The screen cards do not participate in that
  print layout.
- The review package includes 34 instruction screenshots and three prior
  desktop views. Compare Dirty Tacos for legacy checkbox cards, Texas Sheet
  Cake for sibling grouped lists, and Beef Tips and Gravy for nested grouped
  lists. The component guide includes an interactive prototype for the
  proposed progress and reset controls. Chromium exercised both controls.
- Desktop and mobile captures are browser results. Native device interaction
  remains an owner review item.

No production deployment or merge took place. The design change is ready for
owner review. Approve the progress and reset proposal separately if desired.
