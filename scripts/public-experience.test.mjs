import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildCatalog } from './build-recipe-catalog.mjs';
import { publicExperience } from './public-experience.mjs';
import { readRecipe } from '../photo-admin/recipe.mjs';

const root = new URL('../',import.meta.url);

test('all published recipes use the shared header and stylesheet without legacy inline themes', async () => {
  const { catalog } = await buildCatalog(root.pathname);
  assert.equal(catalog.recipes.length,17);
  assert.equal(catalog.recipes.filter(card=>card.photo).length,8);
  for (const {file} of catalog.recipes) {
    const original = await readFile(new URL(file,root),'utf8');
    const page = publicExperience(original,{file,recipe:true});
    assert.equal((page.match(/<header\b/g) ?? []).length,1,file);
    assert.match(page, /<body[^>]*><header class="essex-site-header essex-recipe-header">/,file);
    assert.match(page, /href="assets\/public-design\.css"/,file);
    assert.doesNotMatch(page, /<style\b|style="[^"]*(?:background|color:)\s*:/i,file);
    assert.deepEqual(readRecipe(page)?.recipe,readRecipe(original)?.recipe,file);
    assert.equal((page.match(/type="checkbox"/g) ?? []).length,(original.match(/type="checkbox"/g) ?? []).length,file);
    assert.ok((original.match(/<img\b/g) ?? []).length === (page.match(/<img\b/g) ?? []).length,file);
  }
  const css=await readFile(new URL('assets/public-design.css',root),'utf8');
  assert.match(css,/--essex-cream:\s*#f5f2e9\b/i);
  assert.match(css,/--essex-forest:\s*#263d35\b/i);
  assert.doesNotMatch(css,/#f8f5ef|#101b1b|#214744/i);
});

test('a newly rendered standalone recipe inherits the same public design during the build', () => {
  const source = '<html><head><style>body{background:#101b1b}</style></head><body><header><div><h1>New recipe</h1><p>Recipe description.</p></div></header><main><h2>Ingredients</h2></main></body></html>';
  const page = publicExperience(source,{file:'New recipe.html',recipe:true});
  assert.match(page,/<header class="essex-site-header essex-recipe-header">/);
  assert.match(page,/<h1>New recipe<\/h1><p>Recipe description\.<\/p>/);
  assert.doesNotMatch(page,/<style\b|#101b1b/);
  assert.throws(()=>publicExperience('<html><head></head><body></body></html>',{file:'Missing.html',recipe:true}),/Expected exactly one recipe title/);
});
