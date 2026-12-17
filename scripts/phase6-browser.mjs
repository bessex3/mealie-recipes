import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { publicExperience } from './public-experience.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ESSEX_PLAYWRIGHT ?? 'playwright');
const temp = await mkdtemp(join(tmpdir(),'essex-phase6-'));
const output = resolve(process.env.ESSEX_REVIEW_OUTPUT ?? join(temp,'review'));
await mkdir(output,{recursive:true});
const baseline = process.env.ESSEX_BASELINE;
const legacy = 'https://bessex3.github.io/mealie-recipes/';
const custom = 'https://recipes.essextech.dev/';
const roots = {};
const phase6 = process.env.ESSEX_PHASE6_BEFORE;
const sheet = join(output,'contact-pages');
await mkdir(sheet,{recursive:true});
for (const [path, base] of [['legacy',legacy],['custom',custom],['preview','']]) {
  roots[path] = join(temp,path);
  execFileSync(process.execPath,['scripts/build-recipe-catalog.mjs',roots[path]],{
    env:{...process.env,PUBLIC_RECIPE_BASE:base}
  });
}
const catalog = JSON.parse(await readFile(join(roots.legacy,'assets/recipe-catalog.json'),'utf8'));
assert.equal(catalog.recipes.length,17);
assert.equal(catalog.recipes.filter(recipe=>recipe.photo).length,8);
if (baseline) {
  roots.before = baseline;
  assert.deepEqual(JSON.parse(await readFile(join(baseline,'assets/recipe-catalog.json'),'utf8')),catalog);
}
const syntheticPhoto = 'data:image/svg+xml;base64,'+Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="260"><rect width="600" height="260" fill="#e9dfcd"/><rect x="18" y="18" width="564" height="224" rx="10" fill="none" stroke="#a98455"/><text x="300" y="137" text-anchor="middle" font-family="Georgia" font-size="25" fill="#263d35">Photo layout sample</text></svg>'
).toString('base64');
const fixtureFile = 'Family recipe #1 %.html';
const presentation = process.env.ESSEX_FAMILY_FIXTURE
  ? JSON.parse(await readFile(process.env.ESSEX_FAMILY_FIXTURE,'utf8'))
  : {title:'Synthetic family recipe',subtitle:'Synthetic subtitle',storyHeading:'Family notes',
    story:'A family story.\n\n<img src=x onerror=window.unsafe=true>',contributor:'Fixture contributor <b>example</b>'};
const recipe = {'@context':'https://schema.org','@type':'Recipe',name:presentation.title,
  author:{'@type':'Person',name:'Synthetic test author'},recipeYield:'Synthetic yield',
  recipeIngredient:['1 cup synthetic ingredient'],
  recipeInstructions:Array.from({length:5},(_,index)=>({text:`Fixture step ${index+1}. Stir the synthetic ingredients, check their texture, and continue with the next step when ready.`}))};
const scriptJson = data => JSON.stringify(data).replaceAll('<','\\u003c');
for (const root of Object.values(roots).filter(path => path !== baseline)) {
  const html = '<!doctype html><html lang="en"><head><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">' +
    '<style>body{font:16px system-ui;background:#f8f5ef;color:#263d35;margin:0}main{max-width:42rem;margin:auto;padding:1.25rem}h1{font:clamp(28px,6vw,48px) Georgia}img{max-width:100%;max-height:250px;object-fit:cover}</style>' +
    '<script type="application/ld+json">'+scriptJson(recipe)+'</script><script type="application/json" id="essex-recipe-presentation">'+
    scriptJson({...presentation,kind:'family'})+'</script></head><body><main><h1>'+presentation.title.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</h1><figure><img alt="Synthetic photo layout sample" src="'+syntheticPhoto+'"></figure>' +
    '<h2>Ingredients</h2><label><input type="checkbox">Synthetic test ingredient</label><section><h2>Instructions</h2><ol><li><label><input type="checkbox"><span>Synthetic layout fixture.</span></label></li></ol></section></main></body></html>';
  await writeFile(join(root,fixtureFile),publicExperience(html,{file:fixtureFile,recipe:true}));
  const longFile = 'Synthetic multipage recipe.html';
  const longRecipe = {...recipe,name:'Synthetic multipage recipe',
    recipeInstructions:Array.from({length:65},(_,i)=>({text:`Synthetic step ${i+1}. Stir the test mixture and continue to the next instruction when ready.`}))};
  const long = html.replace(scriptJson(recipe),scriptJson(longRecipe)).replace(scriptJson({...presentation,kind:'family'}),
    scriptJson({kind:'personal',notes:'Personal note fixture',tips:'Cooking tip fixture',history:'History fixture'}));
  await writeFile(join(root,longFile),publicExperience(long,{file:longFile,recipe:true}));
}
await writeFile(join(roots.legacy,'style-guide.html'), await readFile('docs/phase-6-style-guide.html'));
if (phase6) roots.phase6 = phase6;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png'};
const server = createServer(async (req,res)=>{
  const [,realm,...segments]=new URL(req.url,'http://localhost').pathname.split('/');
  try {
    const path=segments.map(decodeURIComponent).filter(Boolean).join('/')||'index.html';
    if (!roots[realm] || path.split('/').includes('..')) throw new Error();
    const data=await readFile(join(roots[realm],path));
    res.setHeader('Content-Type',types[path.slice(path.lastIndexOf('.'))] ?? 'application/octet-stream');
    res.end(data);
  } catch { res.statusCode=404; res.end(); }
});
await new Promise(resolveServer=>server.listen(0,'127.0.0.1',resolveServer));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.ESSEX_CHROMIUM ?? '/usr/bin/chromium',args:['--no-sandbox']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:1000}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.calls=[];
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async url=>{ if(window.copyDenied) throw new Error('Denied'); window.calls.push(['copy',url]); }
    }});
    Object.defineProperty(navigator,'share',{configurable:true,writable:true,value:async data=>{
      if(window.shareCanceled) throw new DOMException('Cancelled','AbortError');
      window.calls.push(['share',data]);
    }});
    window.print=()=>{window.calls.push(['print']);};
  });
  const cookies='Extra_Chewy_Chocolate_Chip_Cookies.html';
  const frameRecipe = async target => {
    await target.evaluate(async () => {
      await Promise.all([...document.images].map(image=>image.decode().catch(()=>{})));
      document.querySelector('h1').scrollIntoView({block:'start'});
    });
  };
  if (baseline) {
    await page.goto(origin+'/before/'+cookies);
    await frameRecipe(page);
    await page.screenshot({path:join(output,'before-recipe-desktop.png')});
    await page.goto(origin+'/before/');
    await page.locator('#recipes .card').first().waitFor();
    await page.screenshot({path:join(output,'before-home-desktop.png')});
  }
  if (phase6) {
    await page.goto(origin+'/phase6/'+cookies);
    await frameRecipe(page);
    await page.screenshot({path:join(output,'phase-6-before-design-recipe.png')});
    await page.locator('.essex-footer').screenshot({path:join(output,'phase-6-before-design-footer.png')});
    await page.goto(origin+'/phase6/Dirty_Tacos_Blackstone_Mobile.html');
    await page.screenshot({path:join(output,'phase-6-before-dirty-tacos.png')});
  }
  await page.goto(origin+'/legacy/style-guide.html');
  const checklist = page.locator('#guide-checklist');
  const guideIngredient=page.locator('#guide-ingredients input');
  await guideIngredient.check();
  await checklist.getByRole('checkbox').first().check();
  await checklist.screenshot({path:join(output,'step-controls.png')});
  await checklist.getByRole('button',{name:'Clear all instructions'}).click();
  assert.equal(await checklist.getByRole('checkbox').first().isChecked(),false);
  assert.equal(await guideIngredient.isChecked(),true);
  await page.screenshot({path:join(output,'design-style-guide.png'),fullPage:true});
  await page.getByRole('button',{name:'Preview print options'}).click();
  await page.getByRole('dialog').screenshot({path:join(output,'design-style-guide-dialog.png')});
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').count(),0);
  await page.goto(origin+'/legacy/');
  await page.locator('#recipes .card').first().waitFor();
  assert.equal(await page.locator('#recipes .card').count(),17);
  await page.locator('#search').fill('Texas Sheet');
  assert.equal(await page.locator('#recipes .card').count(),1);
  await page.locator('#search').clear();
  await page.locator('#category').selectOption('blackstone');
  assert.equal(await page.locator('#recipes .card').count(),9);
  await page.locator('#category').selectOption('');
  const footer = page.getByRole('navigation',{name:'Footer navigation'});
  await footer.getByRole('link',{name:'About'}).click();
  await page.getByRole('heading',{name:'More Than Just Recipes'}).waitFor();
  await page.getByRole('heading',{name:'Preserving Our Family Traditions'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Browse Our Recipes',exact:true}).getAttribute('href'),'index.html#recipe-library');
  await page.screenshot({path:join(output,'about-desktop.png'),fullPage:true});
  await page.getByRole('navigation',{name:'Footer navigation'}).getByRole('link',{name:'Recipes'}).click();
  assert.equal(new URL(page.url()).hash,'#recipe-library');
  await page.locator('.essex-footer summary').click();
  assert.equal(await page.getByRole('link',{name:'Manage photos'}).isVisible(),true);
  await page.screenshot({path:join(output,'after-home-desktop.png'),fullPage:true});
  const instructionsDir = join(output,'instructions');
  await mkdir(instructionsDir,{recursive:true});
  const componentAudit = [];
  const legacyPage = phase6 && await browser.newPage({viewport:{width:1280,height:1000}});
  const instructionHeading = target => target.getByRole('heading',{level:2,name:/^(instructions|cooking steps)$/i}).first();
  async function instructionEvidence(target, file) {
    await target.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image=>image.decode().catch(()=>{})));
      window.scrollTo(0,0);
    });
    const titleBox = await instructionHeading(target).boundingBox();
    const lastBox = await target.locator('.essex-instruction-card').last().boundingBox();
    const width = target.viewportSize().width;
    await target.screenshot({path:join(instructionsDir,file),fullPage:true,clip:{
      x:0,y:Math.floor(titleBox.y),width,height:Math.ceil(lastBox.y+lastBox.height-titleBox.y+12)
    }});
  }
  async function authoredContent(target) {
    return target.locator('main').evaluate(main => {
      const clone = main.cloneNode(true);
      clone.querySelectorAll('.essex-instruction-number, .essex-ingredient-controls, .essex-checklist-clear').forEach(node=>node.remove());
      return {text:clone.textContent, links:[...clone.querySelectorAll('a')].map(a=>a.getAttribute('href')),
        photos:[...clone.querySelectorAll('img')].map(image=>image.getAttribute('src')),
        controls:[...clone.querySelectorAll('input[type=checkbox]')].filter(box=>!box.closest('.essex-instruction-card')).length};
    });
  }
  for (const [index,card] of catalog.recipes.entries()) {
    await page.goto(origin+'/legacy/'+encodeURIComponent(card.file));
    assert.equal(await page.getByRole('group',{name:'Recipe actions'}).count(),1,card.file);
    assert.equal(await page.locator('.toolbar .essex-recipe-actions').count(),0,card.file);
    assert.equal(await page.locator('body').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(245, 242, 233)',card.file);
    const header=page.locator('body > header.essex-recipe-header');
    assert.equal(await page.locator('header').count(),1,card.file);
    assert.equal(await header.locator('h1').count(),1,card.file);
    assert.equal(await header.getByRole('navigation',{name:'Primary navigation'}).count(),1,card.file);
    assert.equal(await page.getByRole('navigation',{name:'Footer navigation'}).count(),1,card.file);
    assert.equal(await page.getByRole('heading',{name:'Ingredients',exact:true}).count(),1,card.file);
    assert.equal(await page.getByRole('heading',{level:2,name:/^(instructions|cooking steps)$/i}).count(),1,card.file);
    assert.equal(await header.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(38, 61, 53)',card.file);
    assert.equal(await header.locator('.essex-header-brand').evaluate(node=>getComputedStyle(node).color),'rgb(255, 255, 255)',card.file);
    assert.equal(await page.locator('head style').count(),0,card.file);
    assert.equal(await page.locator('link[href="assets/public-design.css"]').count(),1,card.file);
    for (const name of ['Share','Print','Copy Link'])
      assert.ok(await page.getByRole('group',{name:'Recipe actions'}).getByRole('button',{name,exact:true}).isVisible(),card.file);
    const cards = page.locator('.essex-instruction-card');
    const expected = await page.evaluate(() => {
      const linked = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
      const count = entries => [entries].flat().reduce((sum, entry) =>
        sum + (entry?.itemListElement ? count(entry.itemListElement) : 1),0);
      return count(linked.recipeInstructions);
    });
    assert.equal(await cards.count(),expected,card.file);
    const numbers = await cards.locator('.essex-instruction-number').allTextContents();
    assert.deepEqual(numbers,Array.from({length:numbers.length},(_,i)=>'Step '+(i+1)),card.file);
    const style = await cards.first().evaluate(node=>{
      const css=getComputedStyle(node);
      return [css.backgroundColor,css.borderTopColor,css.borderRadius,css.color,
        getComputedStyle(node.querySelector('.essex-instruction-number')).color];
    });
    assert.deepEqual(style,['rgb(255, 255, 255)','rgb(221, 214, 202)','14px','rgb(41, 46, 41)','rgb(38, 61, 53)'],card.file);
    if (legacyPage) {
      await legacyPage.goto(origin+'/phase6/'+encodeURIComponent(card.file));
      assert.deepEqual(await authoredContent(page),await authoredContent(legacyPage),card.file);
      if (['Dirty_Tacos_Blackstone_Mobile.html','Texas_Sheet_Cake.html','Beef_Tips_And_Gravy_With_Butter_Parsley_Rice.html'].includes(card.file)) {
        await instructionHeading(legacyPage).evaluate(node=>node.scrollIntoView());
        await legacyPage.screenshot({path:join(instructionsDir,'before-'+card.file.replace('.html','.png'))});
      }
    }
    componentAudit.push({file:card.file,cards:numbers.length,structuredSteps:expected,
      ...await page.locator('main').evaluate(main=>({
        sections:[...main.querySelectorAll('h2')].map(h=>h.textContent.trim()),
        instructionGroups:[...main.querySelectorAll('.essex-instruction-group > h3')].map(h=>h.textContent.trim()),
        header:[...document.querySelectorAll('.essex-recipe-header :is(h1,.sub,.essex-subtitle,.meta,.stats,p)')].map(el=>el.textContent.trim()),
        metadata:(main.querySelector(':scope > dl, :scope > .meta')?.textContent.trim() ?? ''),
        photos:[...main.querySelectorAll('img')].map(image=>image.getAttribute('src')),
        ingredientCheckboxes:[...main.querySelectorAll('input[type=checkbox]')].filter(box=>!box.closest('.essex-instruction-card')).length,
        instructionCheckboxes:main.querySelectorAll('.essex-instruction-card input[type=checkbox]').length,
        authoredSources:[...main.querySelectorAll('a[href^="https:"]')].map(a=>a.getAttribute('href'))
      }))});
    const stepCheck = cards.locator('input[type=checkbox]').first();
    if (await stepCheck.count()) {
      await stepCheck.check();
      assert.equal(await stepCheck.isChecked(),true,card.file);
      const reset = page.getByRole('button',{name:'Reset checks',exact:true});
      if (await reset.count()) await reset.click();
      else await stepCheck.uncheck();
      assert.equal(await stepCheck.isChecked(),false,card.file);
    }
    await instructionEvidence(page,card.file.replace('.html','-desktop.png'));
    const ingredient=page.locator('main input[type="checkbox"]').first();
    const initial=await ingredient.isChecked();
    await ingredient.click();
    assert.equal(await ingredient.isChecked(),!initial,card.file);
    await ingredient.click();
    assert.equal(await ingredient.isChecked(),initial,card.file);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:join(sheet,String(index+1).padStart(2,'0')+'.png')});
    assert.ok(await page.locator('.essex-print-ingredients li').count(),card.file);
    assert.ok(await page.locator('.essex-print-page ol li').count(),card.file);
    assert.equal(await page.locator('.essex-footer').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(38, 61, 53)',card.file);
    assert.equal(await page.locator('.essex-tagline').evaluate(node=>getComputedStyle(node).color),'rgb(227, 207, 171)',card.file);
  }
  await writeFile(join(output,'component-audit.json'),JSON.stringify(componentAudit,null,2)+'\n');
  await writeFile(join(sheet,'recipes.json'),JSON.stringify(catalog.recipes.map(card=>card.name)));
  await page.goto(origin+'/legacy/Dirty_Tacos_Blackstone_Mobile.html');
  await page.screenshot({path:join(output,'after-dirty-tacos.png')});
  await page.goto(origin+'/legacy/'+cookies);
  await page.screenshot({path:join(output,'recipe-header-desktop.png')});
  await frameRecipe(page);
  await page.screenshot({path:join(output,'after-recipe-desktop.png')});
  await page.locator('.essex-footer').screenshot({path:join(output,'after-footer-desktop.png')});
  const sharedHeading = await page.locator('h1').first().evaluate(node=>getComputedStyle(node).fontFamily);
  assert.match(sharedHeading,/Georgia/);
  await frameRecipe(page);
  const share=page.getByRole('button',{name:'Share',exact:true});
  await share.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>calls[0][0]),'share');
  assert.equal(await page.evaluate(()=>calls[0][1].title),catalog.recipes.find(card=>card.file===cookies).name);
  assert.equal(await page.evaluate(()=>calls[0][1].url),legacy+cookies);
  await page.evaluate(()=>{window.shareCanceled=true});
  await share.click();
  assert.equal(await page.evaluate(()=>calls.length),1);
  await page.evaluate(()=>{navigator.share=undefined});
  await share.click();
  assert.equal(await page.evaluate(()=>calls.at(-1)[1]),legacy+cookies);
  await page.evaluate(()=>{window.copyDenied=true});
  await page.getByRole('button',{name:'Copy Link',exact:true}).click();
  assert.equal(await page.getByRole('textbox',{name:'Permanent recipe link'}).inputValue(),legacy+cookies);
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').count(),0);
  await page.goto(origin+'/custom/'+encodeURIComponent(fixtureFile));
  await page.screenshot({path:join(output,'family-story-desktop.png')});
  assert.equal(await page.locator('.essex-instruction-card').count(),1);
  assert.match(await page.locator('.essex-instruction-card').textContent(),/Synthetic layout fixture/);
  await page.getByRole('button',{name:'Copy Link',exact:true}).click();
  assert.equal(await page.evaluate(()=>calls.at(-1)[1]),custom+encodeURIComponent(fixtureFile));
  assert.equal(await page.evaluate(()=>window.unsafe),undefined);
  assert.equal(await page.locator('.essex-story img').count(),0);
  const print=page.getByRole('button',{name:'Print',exact:true});
  await print.click();
  const dialog=page.getByRole('dialog');
  for (const label of ['Include recipe photo','Include family story','Include recipe link'])
    assert.equal(await dialog.getByLabel(label).isChecked(),true);
  await page.screenshot({path:join(output,'print-options-desktop.png')});
  await dialog.getByRole('button',{name:'Cancel'}).click();
  assert.equal(await page.evaluate(()=>calls.some(([kind])=>kind==='print')),false);
  await print.click();
  await dialog.getByRole('button',{name:'Print',exact:true}).click();
  await page.waitForFunction(()=>window.calls.some(([kind])=>kind==='print'));
  await page.pdf({path:join(output,'print-defaults.pdf'),preferCSSPageSize:true});
  await print.click();
  await dialog.getByLabel('Include recipe photo').uncheck();
  await dialog.getByLabel('Include family story').uncheck();
  assert.equal(await dialog.getByLabel('Include recipe link').isChecked(),true);
  await dialog.getByRole('button',{name:'Print',exact:true}).click();
  assert.equal(await page.locator('.essex-print-page img').count(),0);
  assert.equal(await page.locator('.essex-print-page .essex-print-link').count(),1);
  await page.pdf({path:join(output,'print-without-photo-and-story.pdf'),preferCSSPageSize:true});
  await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('.essex-print-page img').count(),1);
  await print.click();
  await dialog.getByLabel('Include recipe link').uncheck();
  await dialog.getByRole('button',{name:'Print',exact:true}).click();
  assert.equal(await page.locator('.essex-print-page .essex-print-link').count(),0);
  assert.equal(await page.locator('.essex-print-page img').count(),1);
  assert.ok(await page.locator('.essex-print-page').textContent().then(text=>text.includes(presentation.storyHeading)));
  await page.goto(origin+'/custom/'+encodeURIComponent('Synthetic multipage recipe.html'));
  for (const label of ['Personal notes','Cooking tips','Recipe history']) await page.getByRole('heading',{name:label}).waitFor();
  assert.equal(await page.locator('.essex-print-page ol li').count(),65);
  await page.pdf({path:join(output,'print-multipage.pdf'),preferCSSPageSize:true});
  await page.goto(origin+'/preview/Texas_Sheet_Cake.html');
  assert.equal(await page.getByRole('button',{name:'Copy Link',exact:true}).count(),0);
  await page.getByRole('button',{name:'Print',exact:true}).click();
  assert.equal(await page.getByRole('checkbox',{name:'Include recipe photo'}).count(),0);
  assert.equal(await page.getByRole('checkbox',{name:'Include family story'}).count(),0);
  assert.equal(await page.getByRole('checkbox',{name:'Include recipe link'}).count(),0);
  const tablet=await browser.newPage({viewport:{width:768,height:1024}});
  await tablet.goto(origin+'/legacy/'+cookies);
  assert.equal(await tablet.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await tablet.goto(origin+'/legacy/style-guide.html');
  assert.equal(await tablet.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  if (baseline) {
    await mobile.goto(origin+'/before/'+cookies);
    await frameRecipe(mobile);
    await mobile.screenshot({path:join(output,'before-recipe-mobile.png')});
  }
  for (const card of catalog.recipes) {
    await mobile.goto(origin+'/legacy/'+encodeURIComponent(card.file));
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,card.file);
    await instructionEvidence(mobile,card.file.replace('.html','-mobile.png'));
  }
  await mobile.goto(origin+'/legacy/about.html');
  await mobile.screenshot({path:join(output,'about-mobile.png'),fullPage:true});
  await mobile.goto(origin+'/legacy/');
  await mobile.locator('#recipes .card').first().waitFor();
  await mobile.screenshot({path:join(output,'home-mobile.png')});
  await mobile.goto(origin+'/legacy/'+cookies);
  await mobile.screenshot({path:join(output,'recipe-header-mobile.png')});
  await frameRecipe(mobile);
  for (const control of await mobile.getByRole('group',{name:'Recipe actions'}).getByRole('button').all())
    assert.ok((await control.boundingBox()).height>=44);
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await mobile.screenshot({path:join(output,'after-recipe-mobile.png')});
  await mobile.locator('.essex-footer').screenshot({path:join(output,'footer-mobile.png')});
  await mobile.goto(origin+'/custom/'+encodeURIComponent(fixtureFile));
  await mobile.screenshot({path:join(output,'family-story-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('Phase 6 browser checks passed: catalog, all recipes, sharing, clipboard, print, family fixture, navigation and mobile layout.');
  console.log('Review artifacts in '+output);
} finally {
  await browser.close();
  await new Promise(resolveServer=>server.close(resolveServer));
  if (process.env.ESSEX_REVIEW_OUTPUT) await rm(temp,{recursive:true,force:true});
}
