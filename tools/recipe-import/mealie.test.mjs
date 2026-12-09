import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApprovedRecipe, findDuplicate, mealieClient, preflight, publishedRecipeUrl } from './mealie.mjs';

const url = 'https://bessex3.github.io/mealie-recipes/Spicy_Oklahoma_Onion_Smash_Burgers.html';
const recipe = { '@type': 'Recipe', name: 'Spicy Oklahoma Onion Smash Burgers',
  recipeIngredient: ['1 bun', '3 oz chuck'], recipeInstructions: [{ text: 'Toast.' }, { text: 'Cook.' }],
  recipeYield: '1 burger' };
const account = { username: 'owner', group: 'Example', groupId: 'g1', groupSlug: 'example',
  household: 'Home', householdId: 'h1', householdSlug: 'home', admin: false };
const stored = { ...recipe, orgURL: url, groupId: 'g1', householdId: 'h1',
  recipeIngredient: recipe.recipeIngredient.map(originalText => ({ originalText, unit: null, food: null })) };
const fetcher = async () => new Response('<script type="application/ld+json">' + JSON.stringify(recipe) + '</script>');

function mock({ created = false, timeout = false, mismatch = false, initial = [], preview = recipe } = {}) {
  const calls = [];
  const request = async (path, body) => {
    calls.push({ path, body });
    if (path === '/api/users/self') return { ...account, tokens: [{ token: 'must-not-escape' }] };
    if (path.startsWith('/api/recipes?')) return { page: 1, total_pages: 1,
      items: created ? [{ id: 'r1', slug: 'burger', orgURL: url }] : initial };
    if (path === '/api/recipes/test-scrape-url') return preview;
    if (path === '/api/recipes/create/url') {
      created = true;
      if (timeout) throw new Error('Connection failed');
      return 'burger';
    }
    if (path === '/api/recipes/burger') return mismatch ? { ...stored, householdId: 'different' } : stored;
    assert.fail('Unexpected endpoint');
  };
  return { request, fetcher, calls };
}

test('binds bearer credentials only to fixed Mealie origin, refuses redirects and maps auth failures', async () => {
  const request = mealieClient({ token: 'fixture', fetcher: async (target, options) => {
    assert.equal(target.origin, 'https://mealie.wells.gg');
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    assert.equal(options.redirect, 'error');
    return Response.json({ detail: 'untrusted body' }, { status: 401 });
  } });
  await assert.rejects(request('/api/users/self'), /HTTP 401/);
  await assert.rejects(request('https://example.org/'), /Invalid Mealie destination/);
  assert.throws(() => publishedRecipeUrl('https://bessex3.github.io/another-project/Recipe.html'));
  assert.equal(publishedRecipeUrl(url + '?abc=1#card'), url);
});

test('preflight checks scope, duplicates, and scrape shape without creating or parsing ingredients', async () => {
  const fake = mock();
  const plan = await preflight(url, fake);
  assert.equal(plan.ready, true);
  assert.deepEqual(plan.account, account);
  assert.deepEqual(plan.preferences, { parseIngredients: false, includeTags: false, includeCategories: false });
  assert.deepEqual(fake.calls.at(-1), { path: '/api/recipes/test-scrape-url', body: { url, useOpenAI: false } });
  assert.equal(fake.calls.length, 3);
  const bad = await preflight(url, mock({ preview: { ...recipe, recipeYield: '10 burgers' } }));
  assert.equal(bad.ready, false);
});

test('paginates and flags canonical URL and title or slug collisions separately', async () => {
  const result = await findDuplicate(async path => path.includes('page=1&')
    ? { page: 1, total_pages: 2, items: [{ id: 'A', orgURL: url + '#test', slug: 'other' }] }
    : { page: 2, total_pages: 2, items: [{ id: 'B', name: recipe.name, slug: 'burger' }] }, url, recipe);
  assert.deepEqual(result.matches.map(match => match.kind), ['source-url', 'title-or-slug']);
  assert.equal(result.scanned, 2);
});

test('approval is bound to the source and account and duplicates are left untouched', async () => {
  const fake = mock({ initial: [{ id: 'a', slug: 'same-title', name: recipe.name }] });
  const plan = await preflight(url, fake);
  assert.equal(plan.ready, false);
  await assert.rejects(createApprovedRecipe(url, 'a'.repeat(64), fake), /changed since approval/);
  assert.equal((await createApprovedRecipe(url, plan.approvalId, fake)).outcome, 'duplicate');
  assert(!fake.calls.some(call => call.path === '/api/recipes/create/url'));
});

for (const [label, options, expected] of [
  ['returns and verifies the created record', {}, 'created'],
  ['reconciles a lost reply without submitting a second create', { timeout: true }, 'reconciled'],
  ['surfaces stored scope differences', { mismatch: true }, 'created']
]) {
  test(label, async () => {
    const fake = mock(options);
    const plan = await preflight(url, fake);
    const result = await createApprovedRecipe(url, plan.approvalId, fake);
    assert.equal(result.outcome, expected);
    assert.equal(result.verified, !options.mismatch);
    assert.equal(result.checks.ingredients.match, true);
    assert.deepEqual(fake.calls.filter(call => call.path === '/api/recipes/create/url'),
      [{ path: '/api/recipes/create/url', body: { url, includeTags: false, includeCategories: false } }]);
    assert(!fake.calls.some(call => call.path.startsWith('/api/parser')));
  });
}
