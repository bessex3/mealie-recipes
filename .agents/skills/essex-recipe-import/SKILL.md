---
name: essex-recipe-import
description: Prepare reviewable Essex House Recipes drafts from YouTube or TikTok, a public recipe site, or user-provided transcripts, HTML, JSON-LD or notes.
---

# Essex recipe import

Use the repository checkout containing this skill. Run the tools from
`tools/recipe-import` with Node.js 24 and `npm ci`. Use a fresh ignored directory
under `outputs/` for each review. Never include credentials or publisher
evidence in commits.

1. Classify the input. For YouTube or TikTok, run
   `NODE_USE_ENV_PROXY=1 node video.mjs '<video-url>' outputs/<new-run>`.
   Cloud environments that supply the key through a secret binding should
   expose `SCRAPECREATORS_API_KEY`. Never ask for the value in chat or print it.
   Read the ignored intake JSON. Report actual credits charged and remaining
   from the provider. If one is absent, mark it unknown and do not infer it
   from an earlier balance. Avoid repeat requests. Use native captions and
   stop on access restrictions. Accept an existing authorized response or
   user-supplied transcript when the API is unavailable.
2. For website input or a candidate written recipe, verify the source and
   review robots.txt and known applicable terms. Attempt ordinary retrieval
   of public recipe pages if no known restriction applies. Record unavailable
   terms or other unresolved access or reuse questions for publication review.
   Honor paywalls, authentication, and explicit restrictions. Stop on a
   block and do not bypass security controls. Use `cli.mjs` to extract the
   recipe, or accept user-supplied HTML, JSON-LD, or recipe notes as a fallback.
3. Keep raw publisher data, video evidence, and editorial draft separate.
   Distinguish a published original from changes demonstrated in the video.
   Preserve factual ingredients, quantities, methods, temperatures, times,
   and servings. Write descriptions and cooking instructions in original
   wording. Omit publisher articles and personal stories. Always identify the
   original author and source URL. Prefer confirmed written quantities when
   describing the written version.
   Use the transcript for demonstrated changes and record timestamps where
   available. Stop for clarification if sources conflict on an essential
   step or if a single recipe cannot be isolated confidently. List cover
   and written image URLs as photo candidates. Do not embed or copy images
   until reuse is approved.
4. Write an evidence-based draft JSON using the normalized recipe shape
   in the tool README. Include `sources`, `notes`, `missing`, `estimates`
   and `differences`. Preserve named ingredient groups in review notes when
   important. Put customary measures first when the source supports them,
   preserve original weights alongside any conversion, and disclose every
   approximation. Do not convert time without evidence that it is recipe
   time. Keep ingredient and instruction text consistent across visible HTML
   and JSON-LD. List missing photo rights, yield, or timing separately.
5. Run `node render-draft.mjs outputs/<run>/draft.json outputs/<run>/recipe.html`.
   Review the draft, mobile layout, checkboxes, attribution, and structured
   data. The local round trip checks Schema.org Recipe fields used by the
   site's catalog. A Mealie import is a separate test.
6. Present results and request review. Leave production recipes, GitHub
   Pages, Workers, and Mealie untouched until separately approved. Resolve
   any recorded access or reuse concerns before public publication.

## Mealie verification before approval

For an already published Essex recipe and an authorized Mealie integration
test, use the read-only preflight CLI documented in the tool README. Confirm
the account and destination scope, duplicate result, and scrape comparison.
Stop for explicit approval before invoking recipe creation. If the request
is blocked by a gateway, report it and leave Mealie untouched.
