# Essex House Recipes design system

Phase 6.5 candidate for owner visual review. Original production source
`db127628`. Phase 6 comparison source `d515944`. Design development
continues on `dev/essex-house-recipes-phase-6`.

## Palette comparison and recommendation

| Role | Original production | Phase 6 before review | Phase 6.5 candidate |
| --- | --- | --- | --- |
| Brand | Forest Green `#263D35` on the catalog and modern recipes. Some legacy recipes use brown or dark teal. | Forest controls alongside the existing recipe variants. | Forest header, primary controls and centered footer. |
| Page canvas | Catalog `#F8F5EF`. Recipe variants `#FAF7F0`, `#F8F6F1`, and dark `#101B1B`. | Catalog and About `#F8F5EF`, recipe variants carried forward. | Production Cream `#F8F5EF` and ink `#292E29` form the shared screen canvas. The dark Dirty Tacos layout pairs its forest header with the cream recipe body. |
| Accent | Catalog eyebrow `#E2C49B`. Newer recipe eyebrow `#E3CFAB`. Brown and amber accents on older recipes. | Action icons use forest. Story panel has a warm edge. Footer tagline used muted gray text. | Warm Gold `#E3CFAB` on forest for the italic tagline, header accents and dark-surface focus. Pale story surface and restrained warm edge retained. |
| Surfaces and boundaries | White cards, three decorative catalog tile colors and several pale borders. | White card and action surfaces, more control border/radius variations. | White cards, existing decorative tile swatches, quiet warm border `#DDD6CA`, and a stronger control border `#79877C`. |
| States | Green, brown and gold checked states and several distinct hover/focus rules. | Shared recipe actions with their own states alongside the legacy controls. | Forest checkbox accent, sage-tinted hover and pressed states, and a dark warm focus outline on light surfaces. |

The candidate retains the catalog's established cream and Forest Green.
Recommend approving the owner-concept colors for the following future
semantic roles. Their exact swatches appear in the local style guide.

| Owner-concept color | Proposed usage |
| --- | --- |
| Forest Green `#263D35` | Existing brand color for primary controls and header and footer backgrounds. Use white or gold foregrounds on forest. |
| Warm Gold `#E3CFAB` | Existing newer recipe accent. Use on forest for taglines, header accents and dark-surface focus. |
| Warm Cream `#F5F2E9` | Optional future canvas refinement. Candidate uses the established `#F8F5EF`. |
| Sage Green `#658B76` | Decorative accent or a non-text state indicator paired with a visible label. White on Sage is 3.81:1, below the 4.5:1 normal-text target. |
| Muted Forest `#52675D` | Optional muted text on a light canvas. It measures 5.43:1 on proposed Warm Cream. |
| Soft Gray Green `#D2D9D4` | Optional panel or selected-state fill with a strong boundary as needed. Forest text on this fill is 8.11:1. |

## Inventory and changes

| Area | Inconsistencies found | Candidate standard |
| --- | --- | --- |
| Typography | Five inline recipe stylesheet families. Older h1 and h2 styles often used system sans, while the catalog and recent imports used Georgia. | Georgia for h1–h3, system sans for body and controls, one visible h1 per public page. Recipe title uses a responsive 2–3 rem scale. Catalog hero uses 2.25–4 rem. |
| Colors | Warm cream, biscuit, brown and dark teal recipe variants. Several distinct checkbox accents and status colors. | Forest, cream, ink, paper and shared semantic accents. Legacy inline recipe styles retain structural rules for standalone use. The generated public screen applies the shared skin. |
| Buttons and icons | Homepage and recipe actions used different font weights, strokes and radii. Legacy reset buttons and checkbox colors varied. | Shared 44 px controls, 8 px corner radius, reliable focus, hover, pressed and disabled states. Icons support explicit text labels. |
| Borders and shadows | Legacy 6–14 px radii, multiple beige borders and inconsistent dialog elevation. | 8 px controls and 14 px panels. Cards use borders without elevation. Dialog has one soft shadow. |
| Navigation and footer | Old homepage footer mixed management links into public navigation. Phase 6 had a light footer with a subdued tagline. | Centered forest footer with gold italic tagline, Home, Recipes and About. Admin uses a secondary disclosure. |
| Header and responsive layout | Header heights, title scale, main widths and gutters differed. | Shared forest header where a header exists, shared typography, catalog width 68.75 rem and recipe width up to 47 rem. Preserve recipe photo placement and authored content flow. |
| Cards, search, and category | Styles were embedded in the homepage and shared little with recipe controls. | Catalog styles are in the shared sheet, retaining card photo dimensions and category/search behavior. Controls wrap at narrow widths. |
| Ingredient and instruction checkboxes | Browser-default appearance and mixed accents. Some checked text lost contrast due to reduced opacity. | Native checkboxes with forest accent, visible checked states, 44 px labels where available, and readable completed text. Source markup and click behavior stay intact. |
| Print dialog and stories | Separate color, radius and spacing declarations entered during Phase 6. | Shared colors, borders, typography and tokens. The family story remains an understated warm panel. |

## Standards for future pages

Public build output loads `assets/public-design.css` before public
experience component CSS. Use shared custom properties for brand,
semantic colors, spacing, radii, borders, focus, typography and dialog
elevation. Spacing uses 4, 8, 12, 16, 24 and 32 px equivalents with
fluid 16–32 px gutters. Grids use wrapping, minimum viable card widths
and content-driven breakpoints. Keep older recipe-specific
layout styles in source templates for standalone compatibility. New public
pages can opt into the shared page skin and semantic classes.

The current importer renderer was reviewed. It already uses Forest Green,
Production Cream, Georgia headings, system body text and 44 px checklist
targets, with its own inline standalone styles. Newly imported Recipe
JSON-LD pages receive the shared skin through the existing build. Keep
review draft HTML standalone. A future importer template consolidation
should share visual tokens while preserving offline previews, the versioned
renderer and all content validation. No active renderer deployment is part
of the website change.

The Photo Admin interface was reviewed from repository source. It already
matches Forest Green, Production Cream, Georgia and 44 px controls. Its
control border, focus color, upload fieldsets and destructive Remove
action use local values. Reuse the design tokens in a later private admin
release. Keep descriptive labels, an explicit destructive action treatment
and the authenticated boundary. The Admin disclosure in public navigation
is a layout choice and carries no access-control responsibility.

## Accessibility and print

Contrast checks use WCAG relative luminance. White on Forest is 11.66:1,
Gold on Forest 7.65:1, body ink on Production Cream 12.72:1, muted text
on Production Cream 6.54:1, control boundary on white 3.77:1, and
light-surface focus on Production Cream 5.43:1. Use at least 4.5:1 for
normal text and 3:1 for large text, necessary component boundaries and
focus. Keep keyboard focus visible and use more than color for states.

US Letter printing keeps the Phase 6 monochrome cookbook layout, with
photo, story and link options. Screen theme and footer colors are excluded
from the print presentation.

## Owner decisions remaining

Approve the use of the shared light recipe canvas, including the Dirty
Tacos recipe that previously used dark teal. Confirm whether to retain
Production Cream or adopt the proposed Warm Cream in a future release,
and approve or defer the proposed Sage Green, Muted Forest and Soft Gray
Green accents. Review the existing About copy and approve visual changes
before release. No release approval is implied by this design preview.
