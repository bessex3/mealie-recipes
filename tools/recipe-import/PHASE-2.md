# Phase 2 real-world extraction validation

## Retrieval and parser results

The workspace's normal HTTP route retrieved all five test pages as HTML with
HTTP 200, using curl to stage bytes under ignored `outputs/`. For the three
Essex URLs, the CLI's direct socket attempt failed with ECONNREFUSED in this
workspace. The staged runs exercised the same extraction and normalization
logic through `--html`. The results establish extraction from published
HTML and leave the CLI's direct retrieval unverified in this environment.

| Source | Result |
|---|---|
| [Dirty Tacos on the Blackstone](https://bessex3.github.io/mealie-recipes/Dirty_Tacos_Blackstone_Mobile.html) | One Recipe, 19 ingredients, 10 steps |
| [Extra Chewy Chocolate Chip Cookies](https://bessex3.github.io/mealie-recipes/Extra_Chewy_Chocolate_Chip_Cookies.html) | One Recipe, 11 ingredients, 8 steps |
| [Texas Sheet Cake](https://bessex3.github.io/mealie-recipes/Texas_Sheet_Cake.html) | One Recipe, 15 ingredients, 12 steps |
| [Wikibooks Cookbook Chocolate Chip Cookies](https://en.wikibooks.org/wiki/Cookbook:Chocolate_Chip_Cookies) | HTML via documented API, zero Recipe JSON-LD nodes |
| [Wikibooks Cookbook Whole Wheat Pancakes](https://en.wikibooks.org/wiki/Cookbook:Whole_Wheat_Pancakes) | HTML via documented API, zero Recipe JSON-LD nodes |

Wikibooks is part of Wikimedia. Its documented [HTML REST endpoint](https://www.mediawiki.org/wiki/Wikimedia_REST_API)
and [API etiquette for automated clients](https://www.mediawiki.org/wiki/API:Etiquette)
provide a supported retrieval path. Requests were sent serially with a
descriptive user agent. Both pages contain recipes in visible content, but all
18 fields were missing from the expected Recipe JSON-LD format. Results do
not establish the availability of other formats or rights for particular
images. Consult [Wikimedia's terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use)
and applicable asset licenses before reuse.

## Field completeness

P means present, D means derived, and M means missing from the selected
Recipe metadata. There were no ambiguous fields in the three Essex results.

| Field | Dirty Tacos | Cookies | Texas Sheet Cake |
|---|---|---|---|
| Title | P | P | P |
| Description | P | P | P |
| Author | P | M | P |
| Original source URL | P | D | D |
| Publication date | M | M | M |
| Prep time | P | M | M |
| Cook time | P | P | P |
| Total time | P | M | M |
| Servings | P | M | P |
| Ingredients | P | P | P |
| Instructions | P | P | P |
| Categories | P | P | P |
| Cuisine | P | M | M |
| Keywords | P | P | P |
| Nutrition | M | M | M |
| Photo URLs | P | M | M |
| Image attribution | M | M | M |
| Image licensing | M | M | M |
| Present / derived / missing | 14 / 0 / 4 | 7 / 1 / 10 | 9 / 1 / 8 |

For each Essex page, the original Recipe object matched independently parsed
JSON-LD and its exact script text was found in the served HTML. Every
ingredient and step matched the visible page in order after whitespace
normalization. Dirty Tacos' visible heading has an emoji, and Cookies uses an
em dash where JSON-LD uses a hyphen. The other title matched exactly. Dirty
Tacos' photo returned HTTP 200 with image/jpeg. A derived URL points to the
observed recipe page and does not establish independent original attribution.

Bare JSON-LD extracted from these same pages produced byte-identical
original and normalized outputs to the HTML path. The report records the
different input method. Eleven synthetic tests passed, including malformed
bare JSON-LD and parity between the HTML and JSON-LD entry points.

## Standards and fallback hierarchy

The normalized records have enough for a basic recipe draft with title,
description, ingredients, instructions and categories. They cannot
regenerate all Essex editorial details. Recipe Notes, source and video links
beyond the main Recipe URL, disclosures, ingredient groups (including Texas
Sheet Cake frosting), and display-only instruction section headings are
outside the structured data in these examples. Family provenance or recipe
dates in visible prose need review before mapping them to structured fields.
Cookie authorship and servings were neither guessed nor invented.
Photo reuse needs independent licensing review. A renderer must still
preserve stable URLs, provide mobile-friendly checkboxes, escape untrusted
data, and validate generated Recipe JSON-LD. Mealie was not accessed.

1. Retrieve HTML directly using an authorized publisher route and use its
   Recipe JSON-LD. Prefer a documented API or export where the publisher
   directs automated users there.
2. If direct fetch is restricted or the runtime cannot reach the publisher,
   accept authorized HTML or standalone JSON-LD through `--html` or
   `--jsonld`. Record the input method and keep the original data.
3. For permitted sources with no Recipe JSON-LD, use a documented structured
   feed or a reviewed, source-specific adapter. Keep the original and label
   any fields derived from visible content.
4. If those options are unavailable, use a manually entered or edited draft
   with attribution. Leave uncertain or unavailable fields for review.
   Keep video adaptations separate throughout.

Next, validate an authorized external source with actual Recipe JSON-LD,
then prototype a reviewable draft renderer and test it against the Essex
standards before any publish integration.
