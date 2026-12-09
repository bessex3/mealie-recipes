# Essex recipe import proof of concept

This standalone Node.js 24 tool extracts Recipe JSON-LD and produces review
data. The repository catalog, recipes, photo editor, and deployment workflows
are independent of it.

## CLI

Run from this directory:

```sh
npm ci
npm test
mkdir -p outputs
node cli.mjs https://publisher.example/recipe --host publisher.example --out outputs/run-1
node cli.mjs https://publisher.example/recipe --html /path/to/authorized.html --out outputs/run-2
node cli.mjs https://publisher.example/recipe --jsonld /path/to/authorized.json --out outputs/run-3
```

Review robots.txt and known applicable terms before adding a host. Use
ordinary retrieval for publicly accessible recipes when no known restriction
applies. Unavailable terms are recorded as a publication review item.
Stop at paywalls, sign-in requirements, explicit access restrictions, and
security controls. Repeat `--host` for reviewed redirect targets. `--html` reads authorized HTML. `--jsonld` reads a manually supplied,
authorized standalone JSON-LD object, array or graph using the same selector.
`--image-host` opts approved hosts into HEAD-only image probes, limited to 10
URLs per run. A reachable image grants no reuse rights. `--video URL` records
a separate reference and performs no video access or extraction. Use a new
output directory for each run.

| Output | Contents |
|---|---|
| `original.json` | Original Recipe object, resolved reference nodes, and selected JSON-LD script text |
| `normalized.json` | Structured fields for review, including exact ingredient strings and ordered instruction sections |
| `report.json` | Retrieval outcome, extraction diagnostics, per-field status, counts, and image probe results |
| `adaptation-reference.json` | Optional video reference, separate from the publisher recipe |

Fields can be **present**, **derived**, **missing**, **ambiguous**, or
**not-evaluated** when access prevents inspection. For example, the canonical
page link is a derived source URL if the Recipe object supplies no URL.
Missing optional metadata is a finding. Exit code 2 means a unique Recipe
was unavailable. Exit code 1 means the invocation or output write failed.

`outputs/` is ignored by Git. Keep input HTML, downloaded imagery, and
publisher JSON there or outside the repository. Nothing in this tool fetches
photos for redistribution or writes to the production site.

## Editorial review

Extract factual ingredients, quantities, methods, temperatures, times, and
servings. Rewrite descriptions and instructions in original wording.
Preserve creator credit and original source URLs. Exclude publisher prose
outside the recipe, personal stories, and photographs without reuse permission.
Keep raw extraction local and separate from the review draft. Flag conflicting
values and unresolved access or usage concerns before publication. If direct
retrieval is unavailable, use authorized HTML, JSON-LD, or manually supplied
recipe facts.

## Programmatic interface for a future skill

```js
import { extractJsonLd, extractRecipe, normalizeRecipe, fieldNames } from './extract.mjs';
import { retrieve } from './http.mjs';

const fetched = await retrieve('https://publisher.example/recipe', {
  allowedHosts: new Set(['publisher.example'])
});
if (fetched.outcome === 'retrieved') {
  const extraction = extractRecipe(fetched.html, { pageUrl: fetched.url });
  const { normalized, fields, references } = normalizeRecipe(extraction);
  // extraction.recipe retains the original object; extraction.scriptSource
  // retains the selected script text. Treat all results as untrusted data.
}
```

`extractRecipe(html, { pageUrl })` returns selection status, original data,
candidate diagnostics, and a local reference index. It does no I/O.
`normalizeRecipe(extraction)` returns normalized values, the field report,
and any reference nodes used. Only explicit image metadata is reported as
attribution or licensing. References are resolved within the document.
A source image URL alone supplies neither attribution nor licensing.
The function does not mutate the source object. Treat returned objects as
read-only because some normalized values share references with source data.

## Evaluation

The parser and normalizer use JavaScript and parse5 and have no Node-specific
I/O. This makes them candidates for a Cloudflare Worker bundle, subject to
bundle and CPU tests. The HTTP module uses Node DNS and TLS socket address
pinning. A Workers integration would need an independently reviewed fetch
adapter with equivalent destination and redirect restrictions. The local
transport supports direct HTTPS sockets and does not use proxy environment
variables.

The HTTP adapter uses explicit HTTPS host allowlists and checks all resolved
addresses, pins the selected address for TLS, caps redirects at three and
HTML at 4 MiB, and applies a 12-second deadline. Image HEAD requests require
separately approved hosts. Authentication challenges, HTTP 403, and rate
limits are reported. JSON-LD is parsed as inert data without executing
scripts or resolving external JSON-LD contexts. A future HTML generator must
escape untrusted strings and embed JSON-LD safely.

Synthetic output fits the local recipe format conceptually. A renderer would
need to emit valid Schema.org Recipe JSON-LD from reviewed data and preserve
ingredient strings, ordered steps, and collection rules. A real Mealie
import and Cloudflare Worker runtime test are outside this POC.

All three Allrecipes inputs report `policy-blocked` before any recipe page
request. The publisher's public access notice requires prior written
permission for automated scraping. Metadata completeness and image
availability therefore remain unverified for those recipes. See
https://www.allrecipes.com/robots.txt. A useful next phase is to run the same
parser on publisher-authorized exports or sources that permit automated access.

See [Phase 2 validation](PHASE-2.md) for real-world results and the fallback hierarchy.

## Version 1 review workflow

See the [Codex skill](../../.agents/skills/essex-recipe-import/SKILL.md) for
the shared video, website and manual workflow. The skill assembles the draft
from evidence. The CLI performs deterministic retrieval, extraction and
rendering. It does not infer measurements from text.

For video intake, provide `SCRAPECREATORS_API_KEY` using a secret binding.
YouTube uses video details and requests native captions separately only if
the details response lacks them. TikTok uses its video details endpoint with
native captions enabled. Credit usage comes from the returned provider fields.

```sh
NODE_USE_ENV_PROXY=1 node video.mjs 'https://www.youtube.com/watch?v=9PkdXF6BHJ0' outputs/video-review
node render-draft.mjs outputs/video-review/draft.json outputs/video-review/recipe.html
```

The renderer accepts the normalized titles, ingredients, instructions,
authors, times, servings, categories, cuisine, keywords and nutrition.
Add `sources` as an array of `{label, url}` and `notes`, `missing`,
`estimates` and `differences` as arrays of strings. Each instruction is
`{text, name?}` or a section with `{name?, steps}`. Use ISO 8601 times. The renderer formats visible durations in words while
preserving the original ISO durations in Recipe JSON-LD. Use `activeTime`
for a display-only active duration, and `bakingTime` for a display-only
duration or two ISO endpoints such as `["PT45M", "PT60M"]`. Neither field
fills the structured cook time.
The CLI validates one Schema.org Recipe object by round trip and emits a
mobile-friendly draft with checkboxes and source notes. Photo candidates
remain review evidence and are kept out of the draft's image metadata.

## Mealie API preflight

Bind `MEALIE_API_TOKEN` as an HTTP secret restricted to `mealie.wells.gg`.
Use a Mealie account in the intended destination group and household.

```sh
NODE_USE_ENV_PROXY=1 node mealie.mjs https://bessex3.github.io/mealie-recipes/Spicy_Oklahoma_Onion_Smash_Burgers.html
```

The CLI verifies the authenticated account, reads the published Recipe
JSON-LD, checks the visible recipe catalog for duplicate URLs and names, and
runs Mealie's non-creating scrape preview. It reports comparisons without
outputting account credentials or existing recipe contents. Exit code 2
means a duplicate or mismatch needs review. A Cloudflare HTML error is an
access problem and does not establish whether Mealie accepts the token.

There is no create command in the CLI. A future confirmed ChatGPT action can
call `createApprovedRecipe(url, approvalId)` after explicit approval. The ID
binds the source data and destination scope, and is separate from the
authorization performed by the ChatGPT action. The adapter reruns preflight
before submitting one create request, keeps tag and category import off,
skips ingredient parsing, and checks the stored result using its slug. On a
potentially committed request failure, it checks for an existing recipe
before returning and does not automatically submit another create.
