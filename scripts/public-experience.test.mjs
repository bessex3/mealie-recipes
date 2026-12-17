import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildCatalog } from './build-recipe-catalog.mjs';
import { publicExperience } from './public-experience.mjs';
import { photoIndex, readRecipe, recipeFile } from '../photo-admin/recipe.mjs';

const root = new URL('../',import.meta.url);

test('all published recipes use the shared header and stylesheet without legacy inline themes', async () => {
  const { catalog } = await buildCatalog(root.pathname);
  const expected=[];
  for (const file of (await readdir(root)).filter(name=>recipeFile.test(name))) {
    if (readRecipe(await readFile(new URL(file,root),'utf8'))) expected.push(file);
  }
  assert.ok(expected.length);
  assert.deepEqual(catalog.recipes.map(card=>card.file).sort(),expected.sort());
  const managed=JSON.parse(await readFile(new URL(photoIndex,root),'utf8'));
  for (const [file,photo] of Object.entries(managed))
    assert.equal(catalog.recipes.find(card=>card.file===file)?.photo,photo,file);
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

test('shared metadata retains authored ranges and omits unspecified values', async()=>{
  const bake=await readFile(new URL('../Tater_Tot_Breakfast_Casserole.html',import.meta.url),'utf8');
  const rendered=publicExperience(bake,{file:'Tater_Tot_Breakfast_Casserole.html',recipe:true});
  const metadata=rendered.match(/<dl class="essex-recipe-metadata"[\s\S]*?<\/dl>/)?.[0];
  assert.match(metadata,/Bake<\/dt><dd>45–60 minutes/);
  assert.match(metadata,/Active<\/dt><dd>25 minutes/);
  assert.match(metadata,/Total<\/dt><dd>9 hours 25 minutes/);
  assert.match(metadata,/Chill<\/dt><dd>Overnight/);
  assert.doesNotMatch(metadata,/Prep<\/dt>|Cook<\/dt>/);
  const original=await readFile(new URL('../Spaghetti_with_Meat_Sauce.html',import.meta.url),'utf8');
  assert.doesNotMatch(publicExperience(original,{file:'Spaghetti_with_Meat_Sauce.html',recipe:true}),/class="essex-recipe-metadata"/);
});

test('future importer HTML contributes only reported times and yields',()=>{
  const html='<html><head><script type="application/ld+json">'+JSON.stringify({
    '@type':'Recipe',name:'Future fixture',recipeYield:'46 cookies'
  })+'</script></head><body><header><h1>Future fixture</h1></header><main><dl>'+
    '<div><dt>Baking time</dt><dd>20–23 minutes</dd></div><div><dt>Freezing time</dt><dd>1 hour</dd></div>'+
    '<div><dt>Resting time</dt><dd>Not specified</dd></div><div><dt>Author</dt><dd>Test &amp; Author</dd></div>'+
    '</dl></main></body></html>';
  const rendered=publicExperience(html,{file:'Future_fixture.html',recipe:true});
  const metadata=rendered.match(/<dl class="essex-recipe-metadata"[\s\S]*?<\/dl>/)?.[0];
  assert.match(metadata,/Yield<\/dt><dd>46 cookies/);
  assert.match(metadata,/Bake<\/dt><dd>20–23 minutes/);
  assert.match(metadata,/Freeze<\/dt><dd>1 hour/);
  assert.doesNotMatch(metadata,/Rest<\/dt>|Total<\/dt>|Author/);
  assert.match(rendered,/<dt>Author<\/dt><dd>Test &amp; Author<\/dd>/);
});
