# Essex House Recipes public website decisions

Phase 6 uses icon-and-label recipe actions, a traditional family cookbook
print layout and public footer navigation with the approved family tagline.
The published recipe catalog remains the public browsing surface.

Mealie remains an optional integration. Public recipe actions use the
existing canonical recipe URL configuration. The current administration
links remain available under a secondary Admin disclosure while Phase 7
plans a private administration destination. A disclosure does not replace
the authentication on any destination.

Family, imported and personal recipe presentation share the same Recipe
JSON-LD and rendering compatibility. Optional family and personal content
uses a separate, text-only presentation record. Handwritten documents and
source evidence have a separate private lifecycle.

The isolated Phase 6 branch is ready for visual review. The About copy
requires owner approval before release. Favorites, serving adjustment,
cooking mode, shopping lists and meal planning remain deferred. Secure
publishing, importer production release and refresh acceptance remain
in their own workstreams.

Phase 6.5 centralizes public screen styling while retaining the original
catalog cream, Forest Green, shared Georgia headings and system text.
The centered forest footer uses the approved gold italic tagline.
Proposed owner-concept cream, sage, muted forest and gray-green values
are available as swatches for approval. See [design standards and decisions](ESSEX-DESIGN-SYSTEM.md).

## Final Phase 6.5 owner decisions

- Approved Warm Cream `#F5F2E9` as the shared canvas, the light recipe
  theme, the supporting colors with WCAG restrictions, and a single
  branded forest header on all recipe pages.
- Retain the centered forest footer and the gold italic tagline. Keep
  existing management links under the secondary Admin disclosure.
- Use the approved personal About copy and defer any family photograph.
- The shared design system is mandatory for public pages and future
  administration. Existing and future imported recipes inherit it
  from the public build. Standalone drafts and print preserve their
  separate use cases.
- Production release remains gated on separate explicit approval.

## Phase 6.5 recipe component consistency

- Use shared numbered instruction cards in the public screen renderer for
  all recipe pages. Preserve authored text, order, grouping and the compact
  numbered print layout.
- Keep recipe details and attribution as supplied. Omit absent optional
  content. The existing importer output inherits the recipe treatment through
  the public screen renderer.
- The owner approved left ingredient checkboxes with strike-through, numbered
  instruction cards with right checkboxes and readable text, and independent
  Clear All controls and saved states. Both use 44 × 44 px target sizes and
  accessible labels. Advanced Cooking Mode, timers, serving adjustments and
  progress tracking remain deferred to Phase 8.
