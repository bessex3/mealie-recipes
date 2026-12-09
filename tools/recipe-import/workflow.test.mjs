import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectVideo, videoTarget } from './video.mjs';
import { renderDraft, validateDraftHtml } from './render-draft.mjs';
import { extractRecipe } from './extract.mjs';

const selected = 'https://www.youtube.com/watch?v=9PkdXF6BHJ0';
const response = data => Response.json(data);

test('YouTube intake uses the selected URL, details and transcript, and records actual charges', async () => {
  const paths = [];
  const result = await collectVideo(selected, { key: 'fixture', fetcher: async (url, options) => {
    assert.equal(url.origin, 'https://api.scrapecreators.com');
    assert.equal(url.searchParams.get('url'), selected);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['x-api-key'], 'fixture');
    paths.push(url.pathname);
    return paths.length === 1 ? response({
      credits_charged: 1, credits_remaining: 9, title: 'Fixture video', channel: { title: 'Example Creator' },
      descriptionLinks: [{ url: 'https://publisher.example/recipe' }], thumbnail: 'https://images.example/cover.jpg'
    }) : response({ credits_charged: 1, credits_remaining: 8,
      transcript_only_text: 'Cook the rice.', transcript: [{ start: 0, text: 'Cook the rice.' }] });
  } });
  assert.deepEqual(paths, ['/v1/youtube/video', '/v1/youtube/video/transcript']);
  assert.deepEqual(result.credits, { consumed: 2, remaining: 8 });
  assert.equal(result.evidence.transcript, 'Cook the rice.');
  assert.equal(result.evidence.creator, 'Example Creator');
  assert.equal(result.evidence.photoCandidates[0].reuse, 'unverified');
  assert.deepEqual(result.evidence.linkCandidates, ['https://publisher.example/recipe']);
});

test('TikTok intake requests native captions in one call and skips paid AI', async () => {
  let count = 0;
  const result = await collectVideo('https://www.tiktok.com/@cook/video/123', {
    key: 'fixture', fetcher: async url => {
      count++;
      assert.equal(url.pathname, '/v2/tiktok/video');
      assert.equal(url.searchParams.get('get_transcript'), 'true');
      assert.equal(url.searchParams.has('use_ai_as_fallback'), false);
      return response({ credits_charged: 1, credits_remaining: 7, transcript: 'WEBVTT\nNative captions',
        aweme_detail: { author: { nickname: 'Cook' }, desc: 'Recipe https://example.org/rice.' } });
    }
  });
  assert.equal(count, 1);
  assert.equal(result.evidence.status, 'ready');
  assert.deepEqual(result.evidence.linkCandidates, ['https://example.org/rice']);
});

test('blocked or failed provider request stops and does not guess credit usage', async () => {
  const result = await collectVideo(selected, { key: 'fixture', fetcher: async () => new Response(null, { status: 403 }) });
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].httpStatus, 403);
  assert.equal(result.credits.consumed, null);
  assert.throws(() => videoTarget('https://youtube.com.evil.example/watch?v=9PkdXF6BHJ0'));
  await assert.rejects(collectVideo(selected, { key: '', fetcher: () => assert.fail() }), /Bind SCRAPECREATORS_API_KEY/);
});

test('review renderer preserves quantities and step grouping, escapes supplied data and flags gaps', () => {
  const draft = { title: 'Rice </script><script>bad()</script>', ingredients: ['1 cup rice (185 g)'],
    instructions: [{ name: 'Cook', steps: [{ text: 'Simmer.' }] }],
    originalSourceUrl: 'https://publisher.example/recipe', estimates: ['Salt to taste'],
    sources: [{ label: 'Unsafe', url: 'javascript:bad()' }] };
  const html = renderDraft(draft);
  const recipe = extractRecipe(html).recipe;
  assert.equal(recipe.name, draft.title);
  assert.deepEqual(recipe.recipeIngredient, draft.ingredients);
  assert.equal(recipe.recipeInstructions[0]['@type'], 'HowToSection');
  assert.equal(recipe.isBasedOn, draft.originalSourceUrl);
  assert.equal(recipe.prepTime, undefined);
  assert.equal(recipe.image, undefined);
  assert.match(html, /Estimated or approximate: Salt to taste/);
  assert.match(html, /Missing: Servings/);
  assert.doesNotMatch(html, /<script>bad|javascript:/);
  assert.match(html, /type="checkbox"/);
  assert.equal(validateDraftHtml(html, draft).status, 'valid');
  assert.throws(() => renderDraft({ ...draft, cookingTime: 'about one hour' }), /ISO 8601/);
});
