import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectVideo, videoTarget } from './video.mjs';
import { formatDuration, renderDraft, validateDraftHtml } from './render-draft.mjs';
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


test('formats publisher and standard ISO durations with readable units', () => {
  for (const [raw, label] of [
    ['PT1S', '1 second'], ['PT5M1.5S', '5 minutes 1.5 seconds'],
    ['PT1H', '1 hour'], ['PT9H25M', '9 hours 25 minutes'],
    ['P0Y0M0DT9H25M0.000S', '9 hours 25 minutes'],
    ['P1DT2H', '1 day 2 hours'], ['PT0M', '0 minutes']
  ]) assert.equal(formatDuration(raw), label);
  assert.equal(formatDuration(undefined), undefined);
  for (const invalid of ['PT', 'P1DT', '25 min', 'PT1M1H']) assert.throws(() => formatDuration(invalid));
});

test('renders active and baking separately and preserves schema durations unchanged', () => {
  const draft = { title: 'Casserole', ingredients: ['1 egg'], instructions: [{ text: 'Bake.' }],
    preparationTime: 'PT1H', cookingTime: 'PT1H15M', totalTime: 'P0Y0M0DT9H25M0.000S',
    activeTime: 'PT25M', bakingTime: ['PT45M', 'PT60M'] };
  const html = renderDraft(draft);
  assert.match(html, /<dt>Prep time<\/dt><dd>1 hour<\/dd>/);
  assert.match(html, /<dt>Cook time<\/dt><dd>1 hour 15 minutes<\/dd>/);
  assert.match(html, /<dt>Active time<\/dt><dd>25 minutes<\/dd>/);
  assert.match(html, /<dt>Baking time<\/dt><dd>45–60 minutes<\/dd>/);
  assert.match(html, /<dt>Total time<\/dt><dd>9 hours 25 minutes<\/dd>/);
  const { recipe } = extractRecipe(html);
  assert.equal(recipe.prepTime, draft.preparationTime);
  assert.equal(recipe.cookTime, draft.cookingTime);
  assert.equal(recipe.totalTime, draft.totalTime);
  assert.equal(recipe.activeTime, undefined);
  assert.equal(recipe.bakingTime, undefined);
  const withoutCook = renderDraft({ ...draft, cookingTime: undefined });
  assert.doesNotMatch(withoutCook, /<dt>Cook time<\/dt>/);
  assert.equal(extractRecipe(withoutCook).recipe.cookTime, undefined);
  assert.throws(() => renderDraft({ ...draft, bakingTime: ['PT45M'] }), /range requires two/);
});
