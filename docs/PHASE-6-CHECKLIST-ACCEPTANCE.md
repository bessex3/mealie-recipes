# Phase 6 permanent checklist standards

The owner passed all eight physical Android checks for checkpoint
`85707de`. This follow-up implements the approved permanent
checklist standards on the same isolated development branch.

Ingredient labels and checkboxes remain on the left. Checked ingredient
text is struck through. Each numbered instruction card now has a
right-side checkbox with an explicit step label, and checking it keeps
the text fully readable. Each section header has its own upper-right
Clear All. It clears only that section, including its saved selections.
Both control layouts provide at least 44 × 44 px touch targets.

The public build shares the behavior across legacy pages and imported
grouped instructions. It retains existing ingredient selections from the
same browser origin and stores instruction choices under a separate key.
Only the public screen view uses the controls. The compact print view,
source recipe files, catalog, managed photos, and approved metadata
badges remain intact.

The focused Chromium acceptance suite covered all 17 pages at desktop,
tablet and Android-sized touch profiles. It verified accessible names,
control dimensions and positions, toggling, reload persistence, both
directions of independent clearing, readable checked instructions,
metadata colors and print. A synthetic recipe rendered by the actual
Node importer passed the same public checklist integration. The full
Phase 6 browser suite and focused website and importer tests also passed.

The Android preview is for final physical-device owner acceptance. No
production release, provider calls or Cooking Mode additions were made.
