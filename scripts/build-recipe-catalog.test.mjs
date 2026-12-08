import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildCatalog } from './build-recipe-catalog.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'recipe-catalog-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'assets', 'recipe-photos'), { recursive: true });
  await writeFile(join(root, 'assets', 'recipe-photos', 'index.json'), '{}');
  const add = (file, recipe) => writeFile(join(root, file),
    '<main></main><script type="application/ld+json">' +
    JSON.stringify({ '@type': 'Recipe', name: 'Test', recipeCategory: 'Dinner', ...recipe }) + '</script>');
  return { root, add };
}

test('retains primary categories and maps only controlled keywords', async t => {
  const { root, add } = await fixture(t);
  await add('Griddle.html', { recipeCategory: [' Dinner ', 'dinner', '  Side   dishes '], keywords: ['blackstone, CAMPING', ' Blackstone '] });
  await add('Cookies.html', { recipeCategory: 'Dessert', keywords: 'cookies, cookie dough' });
  await add('Legacy.html', { recipeCategory: 'Pasta' });
  const { catalog } = await buildCatalog(root);
  const categories = Object.fromEntries(catalog.recipes.map(recipe => [recipe.file, recipe.categories]));
  assert.deepEqual(categories, {
    'Cookies.html': ['Dessert', 'Cookies'],
    'Griddle.html': ['Dinner', 'Side dishes', 'Blackstone'],
    'Legacy.html': ['Pasta']
  });
});

test('rebuilds from current filenames and excludes non-recipes', async t => {
  const { root, add } = await fixture(t);
  await add('Cookies.html');
  await add('index.html');
  await writeFile(join(root, 'Utility.html'), '<h1>Utility</h1>');
  const names = async () => (await buildCatalog(root)).catalog.recipes.map(recipe => recipe.file);
  assert.deepEqual(await names(), ['Cookies.html']);
  await rename(join(root, 'Cookies.html'), join(root, 'Cookies (1).html'));
  assert.deepEqual(await names(), ['Cookies (1).html']);
  await rm(join(root, 'Cookies (1).html'));
  assert.deepEqual(await names(), []);
});

test('flags accidental copies while preserving genuinely different recipes', async t => {
  const { root, add } = await fixture(t);
  const recipe = { name: 'Cookies', recipeInstructions: ['Bake.'] };
  await add('Cookies.html', recipe);
  await add('Other Cookies.html', recipe);
  await add('Cookies (1).html', { ...recipe, recipeInstructions: ['Chill.'] });
  assert.equal((await buildCatalog(root)).catalog.recipes.length, 3);
  await add('Cookies (1).html', recipe);
  await assert.rejects(buildCatalog(root), /Cookies \(1\)\.html.*Cookies\.html/);
});

test('reads managed and embedded photographs without editing recipes', async t => {
  const { root, add } = await fixture(t);
  const photo = 'assets/recipe-photos/0123456789abcdef0123456789abcdef.jpg';
  await writeFile(join(root, 'assets', 'recipe-photos', 'index.json'), JSON.stringify({ 'Managed.html': photo }));
  await add('Managed.html');
  await writeFile(join(root, 'Embedded.html'),
    '<main><img src="data:image/webp;base64,AAAA"></main>' +
    '<script type="application/ld+json">{"@type":"Recipe","name":"Embedded"}</script>');
  const { recipes } = (await buildCatalog(root)).catalog;
  assert.equal(recipes.find(recipe => recipe.file === 'Managed.html').photo, photo);
  assert.equal(recipes.find(recipe => recipe.file === 'Embedded.html').photo, 'data:image/webp;base64,AAAA');
});
