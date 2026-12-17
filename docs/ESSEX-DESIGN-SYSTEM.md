# Essex House Recipes design system

Owner-approved Phase 6.5 standard. Original production source
`db127628`. Phase 6 comparison source `d515944`. Design development
continues on `dev/essex-house-recipes-phase-6`.

## Palette comparison

| Role | Original production | Phase 6 before review | Phase 6.5 approved design |
| --- | --- | --- | --- |
| Brand | Forest Green `#263D35` on the catalog and modern recipes. Some legacy recipes use brown or dark teal. | Forest controls alongside the existing recipe variants. | Forest header, primary controls and centered footer. |
| Page canvas | Catalog `#F8F5EF`. Recipe variants `#FAF7F0`, `#F8F6F1`, and dark `#101B1B`. | Catalog and About `#F8F5EF`, recipe variants carried forward. | Warm Cream `#F5F2E9` and Body Ink `#292E29` form the shared screen canvas for every recipe. |
| Accent | Catalog eyebrow `#E2C49B`. Newer recipe eyebrow `#E3CFAB`. Brown and amber accents on older recipes. | Action icons use forest. Story panel has a warm edge. Footer tagline used muted gray text. | Warm Gold `#E3CFAB` on forest for the italic tagline, header accents and dark-surface focus. Pale story surface and restrained warm edge retained. |
| Surfaces and boundaries | White cards, three decorative catalog tile colors and several pale borders. | White card and action surfaces, more control border/radius variations. | White cards, existing decorative tile swatches, quiet warm border `#DDD6CA`, and a stronger control border `#79877C`. |
| States | Green, brown and gold checked states and several distinct hover/focus rules. | Shared recipe actions with their own states alongside the legacy controls. | Forest checkbox accent, sage-tinted hover and pressed states, and a dark warm focus outline on light surfaces. |

## Approved master palette

| Color | Semantic usage |
| --- | --- |
| Forest Green `#263D35` | Headings, primary controls, headers and footers |
| Warm Gold `#E3CFAB` | Taglines, decoration and dark-surface focus |
| Warm Cream `#F5F2E9` | Shared screen canvas, superseding Production Cream |
| Body Ink `#292E29` | Primary body text |
| Paper White `#FFFFFF` | Cards and controls |
| Warm Border `#DDD6CA` | Decorative panel boundaries |
| Control Border `#79877C` | Interactive boundaries |
| Sage Green `#658B76` | Supporting accents |
| Muted Forest `#52675D` | Dividers and secondary elements |
| Soft Gray Green `#D2D9D4` | Secondary text on dark surfaces |

## Inventory and changes

| Area | Inconsistencies found | Approved standard |
| --- | --- | --- |
| Typography | Five inline recipe stylesheet families. Older h1 and h2 styles often used system sans, while the catalog and recent imports used Georgia. | Georgia for h1–h3, system sans for body and controls, one visible h1 per public page. Recipe title uses a responsive 2–3 rem scale. Catalog hero uses 2.25–4 rem. |
| Colors | Warm cream, biscuit, brown and dark teal recipe variants. Several distinct checkbox accents and status colors. | Forest, cream, ink, paper and shared semantic accents. Legacy inline recipe styles retain structural rules for standalone use. The public build removes legacy embedded presentation and supplies shared structure and styles. |
| Buttons and icons | Homepage and recipe actions used different font weights, strokes and radii. Legacy reset buttons and checkbox colors varied. | Shared 44 px controls, 8 px corner radius, reliable focus, hover, pressed and disabled states. Icons support explicit text labels. |
| Borders and shadows | Legacy 6–14 px radii, multiple beige borders and inconsistent dialog elevation. | 8 px controls and 14 px panels. Cards use borders without elevation. Dialog has one soft shadow. |
| Navigation and footer | Old homepage footer mixed management links into public navigation. Phase 6 had a light footer with a subdued tagline. | Centered forest footer with gold italic tagline, Home, Recipes and About. Admin uses a secondary disclosure. |
| Header and responsive layout | Header heights, title scale, main widths and gutters differed. | Single branded forest header on every generated recipe, shared typography, catalog width 68.75 rem and recipe width up to 47 rem. Preserve recipe photo placement and authored content flow. |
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
layout styles in source templates for standalone compatibility. All new public pages and private administration pages must follow the shared tokens,
components and responsive layout standards. The approved About copy is maintained
in `about.html`. Future Photo Admin branding work follows these standards while
preserving its access controls.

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

Contrast uses WCAG relative luminance. Require 4.5:1 for normal text
and 3:1 for large text, necessary component boundaries and focus. Keep
focus visible and convey states with native controls and labels. Sage
with white text is below the normal-text threshold. Reserve gold text
for dark surfaces. Disabled controls must remain recognizable.

US Letter printing uses the monochrome cookbook layout, with photo,
story and link options. Screen branding and footer are excluded.

## Acceptance

The design system is mandatory for future work. The generated-recipe
regressions verify the shared header and stylesheet, removal of legacy
styles, structured-data preservation and recipe content controls. The
browser suite checks the applied design on desktop and narrow viewports.
Physical-device review and production release are separate checkpoints.

## Recipe structure

Use one branded title and navigation, the authored subtitle when available,
and a recipe photo near the top of the content when supplied. Use the shared
action bar before the ingredients. Show only supplied time, yield, and
serving information. Preserve the author's distinctions among active,
preparation, cooking, baking, and total time. Apply the checklist treatment
to authored ingredient controls and keep existing group headings.

The shared public renderer recognizes the existing instructions heading,
ordered lists (including grouped lists), and legacy step cards. Each authored
step gets a white panel with a Warm Border, 14 px radius, Forest Green step
label, Body Ink content and shared spacing. Number continuously across
the recipe and preserve authored group headings, step titles, markup,
links, and checkbox nodes. Future imports inherit this treatment through
their ordered-list output. The original list or card content is readable
even when the enhancement cannot run.

Use optional story, tip and note treatments only when corresponding authored
content exists. Keep contributor and creator attribution and original source
links with the relevant authored content. Use the shared footer. The neutral
print layout remains independently generated from Recipe JSON-LD in compact
numbered cookbook form. Progress tracking and other Cooking Mode features are deferred to Phase 8.

## Header metadata and checklists

Use the shared recipe metadata badges. Warm Cream backgrounds pair with
Forest Green text and current-color icons. Display authored, supported
fields only, including specific stage durations when available. Preserve
ranges and qualifiers. Use shared native checkbox controls. Ingredient checkboxes sit on the left,
and completed ingredient text is struck through. Instruction numbers stay
on the left of each card, with a completion checkbox on the right and
fully readable step text in either state. Keep step grouping and order.

Place a Clear All control in the upper-right of each section. Its
accessible name identifies the section. Use explicit step labels for
instruction checkboxes and at least 44 × 44 px touch targets. Persist
checks per recipe and section on the device. Clearing a section clears
its own checks and saved state. The compact print layout omits both
sets of controls. Future imports inherit the shared component from the
public build.
