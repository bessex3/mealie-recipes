import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {publicExperience} from './public-experience.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.ESSEX_PLAYWRIGHT??'playwright');
const workspace=await mkdtemp(join(tmpdir(),'essex-owner-'));
const output=resolve(process.env.ESSEX_REVIEW_OUTPUT??'review');
const prior=process.env.ESSEX_BEFORE;
const build=join(workspace,'candidate');
const mounts={candidate:build,...(prior?{before:resolve(prior)}:{})};
const call=(command,args,options={})=>execFileSync(command,args,{stdio:'pipe',...options});
call(process.execPath,['scripts/build-recipe-catalog.mjs',build],{
  env:{...process.env,PUBLIC_RECIPE_BASE:'https://bessex3.github.io/mealie-recipes/'}
});
await mkdir(output,{recursive:true});
const future='Future_import_fixture.html';
if (process.env.ESSEX_IMPORTER_RENDERER) {
  const {renderDraft}=await import(pathToFileURL(resolve(process.env.ESSEX_IMPORTER_RENDERER)));
  const imported=renderDraft({title:'Synthetic imported recipe',author:'Fixture author',ingredients:['1 cup test rice'],
    instructions:[{name:'Cook',steps:[{name:'Stir',text:'Stir gently.'},{text:'Serve warm.'}]}],
    servings:'4 portions',bakingTime:['PT20M','PT23M'],freezingTime:'PT1H'});
  await writeFile(join(build,future),publicExperience(imported,{file:future,recipe:true}));
}

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.json':'application/json','.jpg':'image/jpeg','.webp':'image/webp'};
const server=createServer(async (req,res)=>{
  try {
    const [,mount,...parts]=new URL(req.url,'http://localhost').pathname.split('/');
    const root=mounts[mount];
    const file=resolve(root,decodeURIComponent(parts.join('/'))||'index.html');
    if (!file.startsWith(root+sep)) throw new Error();
    res.setHeader('Content-Type',mime[extname(file)]??'application/octet-stream');
    res.end(await readFile(file));
  } catch {res.statusCode=404;res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.ESSEX_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
const {recipes}=JSON.parse(await readFile(join(build,'assets/recipe-catalog.json')));
const cookies='Extra_Chewy_Chocolate_Chip_Cookies.html';
const tabs=[['desktop',1280,900,false],['tablet',768,1024,true],['mobile',390,844,true]];
let legacyToggle=0;
try {
  assert.equal(recipes.length,17);
  assert.equal(recipes.filter(card=>card.photo).length,8);
  if (prior) assert.deepEqual(JSON.parse(await readFile(join(prior,'assets/recipe-catalog.json'))).recipes,recipes);
  for (const [profile,width,height,touch] of tabs) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:profile==='mobile'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const activate=target=>touch?target.tap():target.click();
    const recipePage=(file,mount='candidate')=>page.goto(base+'/'+mount+'/'+encodeURIComponent(file));
    if (prior && profile==='mobile') for (const {file} of recipes) {
      await recipePage(file,'before');
      if (file===cookies) await page.locator('.essex-recipe-header').screenshot({path:join(output,'before-mobile-header.png')});
      const box=page.locator('main input[type=checkbox]').first();
      const label=box.locator('xpath=ancestor::label');
      await activate(label);
      assert.equal(await box.isChecked(),true,file);
      await activate(label);
      assert.equal(await box.isChecked(),false,file);
      legacyToggle++;
    }
    for (const {file} of recipes) {
      await recipePage(file);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,file);
      const badges=page.locator('.essex-recipe-header .essex-metadata-badge');
      const metadata=await badges.evaluateAll(nodes=>nodes.map(badge=>({
        label:badge.querySelector('dt').textContent.trim(),value:badge.querySelector('dd').textContent.trim(),
        bg:getComputedStyle(badge).backgroundColor,
        text:getComputedStyle(badge.querySelector('dd')).color,
        labelColor:getComputedStyle(badge.querySelector('dt')).color,
        icon:getComputedStyle(badge.querySelector('svg path')).stroke
      })));
      for (const entry of metadata) {
        assert.ok(entry.value,file);
        assert.equal(entry.bg,'rgb(245, 242, 233)',file);
        assert.equal(entry.text,'rgb(38, 61, 53)',file);
        assert.equal(entry.labelColor,'rgb(38, 61, 53)',file);
        assert.equal(entry.icon,'rgb(38, 61, 53)',file);
      }
      assert.equal(await page.locator('.essex-recipe-header :is(.meta,.stats)').count(),0,file);
      if (file==='Spaghetti_with_Meat_Sauce.html') assert.equal(metadata.length,0);
      if (file==='Tater_Tot_Breakfast_Casserole.html') {
        assert.ok(metadata.some(x=>x.label==='Bake' && /45–60 minutes/.test(x.value)));
        assert.ok(metadata.some(x=>x.label==='Active' && x.value==='25 minutes'));
        assert.ok(metadata.some(x=>x.label==='Total' && x.value==='9 hours 25 minutes'));
        assert.ok(!metadata.some(x=>x.label==='Prep' || x.label==='Cook'));
      }
      const labels=page.locator('.essex-ingredient-label');
      const box=labels.first().locator('input');
      const cards=page.locator('.essex-instruction-card');
      const toggles=cards.locator('.essex-instruction-toggle');
      const step=toggles.first().locator('input');
      const clearIngredients=page.getByRole('button',{name:'Clear all ingredients',exact:true});
      const clearInstructions=page.getByRole('button',{name:'Clear all instructions',exact:true});
      assert.equal(await toggles.count(),await cards.count(),file);
      assert.ok(await cards.count(),file);
      assert.equal(await step.getAttribute('aria-label'),'Complete step 1',file);
      assert.ok((await box.evaluate(node=>node.labels[0].textContent.trim())).length,file);
      for (const control of [labels.first(),toggles.first(),clearIngredients,clearInstructions]) {
        const bounds=await control.boundingBox();
        assert.ok(bounds.width>=44 && bounds.height>=44,file);
      }
      for (const clear of [clearIngredients,clearInstructions]) {
        const heading=clear.locator('xpath=preceding-sibling::h2');
        assert.ok((await clear.boundingBox()).x>(await heading.boundingBox()).x,file);
      }
      const number=cards.first().locator('.essex-instruction-number');
      assert.ok((await toggles.first().boundingBox()).x>(await number.boundingBox()).x,file);

      await activate(labels.first());
      assert.equal(await box.isChecked(),true,file);
      assert.match(await labels.first().locator('span').first().evaluate(n=>getComputedStyle(n).textDecorationLine),/line-through/,file);
      await activate(toggles.first());
      assert.equal(await step.isChecked(),true,file);
      assert.equal(await cards.first().locator('.essex-instruction-copy').evaluate(node=>
        [node,...node.querySelectorAll('*')].every(el=>!getComputedStyle(el).textDecorationLine.includes('line-through'))),true,file);
      await page.reload();
      assert.equal(await box.isChecked(),true,file);
      assert.equal(await step.isChecked(),true,file);
      if (file===cookies) {
        await page.locator('.essex-recipe-header').screenshot({path:join(output,profile+'-header.png')});
        await cards.first().screenshot({path:join(output,profile+'-step-checked.png')});
        if (profile==='mobile') {
          await clearIngredients.scrollIntoViewIfNeeded();
          await page.screenshot({path:join(output,'mobile-ingredients-checked.png')});
          await clearInstructions.scrollIntoViewIfNeeded();
          await page.screenshot({path:join(output,'mobile-instructions-checked.png')});
        }
      }
      await activate(clearIngredients);
      assert.equal(await box.isChecked(),false,file);
      assert.equal(await step.isChecked(),true,file);
      await page.reload();
      assert.equal(await box.isChecked(),false,file);
      assert.equal(await step.isChecked(),true,file);
      await activate(labels.first());
      await activate(clearInstructions);
      assert.equal(await box.isChecked(),true,file);
      assert.equal(await step.isChecked(),false,file);
      await page.reload();
      assert.equal(await box.isChecked(),true,file);
      assert.equal(await step.isChecked(),false,file);
      await activate(labels.first());
      await activate(toggles.first());
      await activate(toggles.first());
      assert.equal(await step.isChecked(),false,file);
      assert.equal(await box.isChecked(),false,file);
      assert.equal(await page.evaluate(file=>
        ['ingredients','instructions'].every(section=>localStorage.getItem('essex:'+section+':v1:'+file)===null),file),true,file);
      if (file===cookies) {
        await page.emulateMedia({media:'print'});
        for (const control of [clearIngredients,clearInstructions,toggles.first()]) assert.equal(await control.isVisible(),false);
        assert.ok(await page.locator('.essex-print-page ol li').count());
        await page.emulateMedia({media:'screen'});
      }
    }
    if (process.env.ESSEX_IMPORTER_RENDERER) {
      await recipePage(future);
      assert.equal(await page.locator('.essex-ingredient-label input').count(),1);
      assert.equal(await page.locator('.essex-instruction-toggle input').count(),2);
      assert.match(await page.locator('.essex-recipe-metadata').textContent(),/20–23 minutes/);
      await activate(page.locator('.essex-instruction-toggle').last());
      assert.equal(await page.getByRole('checkbox',{name:'Complete step 2'}).isChecked(),true);
      await activate(page.getByRole('button',{name:'Clear all instructions'}));
      assert.equal(await page.getByRole('checkbox',{name:'Complete step 2'}).isChecked(),false);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('All 17 recipes passed desktop, tablet and mobile checks for positions, labels, 44 px targets, independent reset/persistence, readable steps, print, and badge contrast.');
  if (prior) console.log('Original touch emulation toggled ingredients on and off on '+legacyToggle+'/17 pages.');
} finally {
  await browser.close();
  await new Promise(done=>server.close(done));
  await rm(workspace,{recursive:true,force:true});
}
