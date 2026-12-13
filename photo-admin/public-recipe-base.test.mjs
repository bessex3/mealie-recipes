import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import worker from './worker.mjs';
import { editRecipe, readRecipe, setRecipeImage } from './recipe.mjs';
import { essexTechRecipeBase, legacyRecipeBase, publicRecipeBase } from './public-recipe-base.mjs';

const photo = 'assets/recipe-photos/0123456789abcdef0123456789abcdef.jpg';
const replacement = 'assets/recipe-photos/abcdef0123456789abcdef0123456789.webp';
const html = '<main><label><input type="checkbox">Salt</label></main>' +
  '<script type="application/ld+json">{"@type":"Recipe","name":"Test","author":{"name":"Creator"},"recipeIngredient":["Salt"]}</script>';

test('only accepts the two exact public bases or an empty preview configuration', () => {
  for (const base of ['', legacyRecipeBase, essexTechRecipeBase]) assert.equal(publicRecipeBase(base), base);
  for (const base of ['http://localhost:8000/', 'https://preview.example/', 'https://192.168.1.1/',
    legacyRecipeBase + '?preview=1', 'https://recipes.essextech.dev.evil.example/', null]) {
    assert.throws(() => publicRecipeBase(base), /approved Essex/);
  }
});

test('adds, replaces and removes recipe images without changing non-image JSON-LD or ingredients', () => {
  for (const base of ['', legacyRecipeBase, essexTechRecipeBase]) {
    const added = editRecipe(html, photo, base);
    assert.equal(readRecipe(added).recipe.image, base + photo);
    assert.ok(added.includes('src="' + photo + '"'));
    const replaced = editRecipe(added, replacement, base);
    assert.equal(readRecipe(replaced).recipe.image, base + replacement);
    assert.ok(!replaced.includes(photo));
    const removed = editRecipe(replaced, undefined, base);
    assert.deepEqual(readRecipe(removed).recipe, readRecipe(html).recipe);
    assert.ok(removed.includes('<label><input type="checkbox">Salt</label>'));
    assert.ok(!removed.includes('<img'));
    assert.ok(!setRecipeImage(html, photo, base).includes('<img'));
  }
  assert.throws(() => editRecipe(html, photo, 'https://preview.example/'), /approved Essex/);
});

test('Worker serves its configured return link and rejects unauthenticated or cross-origin writes', async () => {
  const origin = 'https://admin.example';
  const markup = await readFile(new URL('./public/index.html', import.meta.url), 'utf8');
  const env = {
    ADMIN_ORIGIN: origin,
    RECIPE_BRANCH: 'main',
    ASSETS: { fetch: () => new Response(markup, { headers: { 'content-type': 'text/html', etag: '"asset"' } }) }
  };
  for (const base of [legacyRecipeBase, essexTechRecipeBase]) {
    const bindings = { ...env, PUBLIC_RECIPE_BASE: base };
    const response = await worker.fetch(new Request(origin), bindings);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Security-Policy'), /connect-src 'self'/);
    assert.equal(response.headers.get('etag'), null);
    assert.ok((await response.text()).includes('href="' + base + '"'));
    assert.equal((await worker.fetch(new Request(origin + '/api/recipes'), bindings)).status, 401);
    assert.equal((await worker.fetch(new Request(origin + '/api/photo', {
      method: 'DELETE', headers: { Origin: new URL(base).origin }
    }), bindings)).status, 403);
  }
  assert.equal((await worker.fetch(new Request('https://other.example/'), env)).status, 403);
  assert.equal((await worker.fetch(new Request(origin), { ...env, RECIPE_BRANCH: 'dev/other' })).status, 503);
  assert.equal((await worker.fetch(new Request(origin), { ...env, PUBLIC_RECIPE_BASE: 'https://preview.example/' })).status, 500);
});
