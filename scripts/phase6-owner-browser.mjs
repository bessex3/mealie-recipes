import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {createRequire} from 'node:module';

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
      await activate(labels.first());
      assert.equal(await box.isChecked(),true,file);
      await activate(labels.first());
      assert.equal(await box.isChecked(),false,file);
      if (file===cookies) {
        await page.locator('.essex-recipe-header').screenshot({path:join(output,profile+'-header.png')});
        await activate(labels.first());
        await activate(labels.nth(1));
        await page.reload();
        assert.equal(await labels.locator('input:checked').count(),2);
        if (profile==='mobile') {
          await page.getByRole('button',{name:'Clear All',exact:true}).scrollIntoViewIfNeeded();
          await page.screenshot({path:join(output,'mobile-checklist-selected.png')});
        }
        await activate(page.getByRole('button',{name:'Clear All',exact:true}));
        assert.equal(await labels.locator('input:checked').count(),0);
        assert.equal(await page.evaluate(()=>localStorage.getItem('essex:ingredients:v1:Extra_Chewy_Chocolate_Chip_Cookies.html')),null);
        if (profile==='mobile') await page.screenshot({path:join(output,'mobile-checklist-cleared.png')});
        await page.reload();
        assert.equal(await labels.locator('input:checked').count(),0);
        assert.equal(await page.getByRole('button',{name:'Reset checklist'}).count(),0);
        await page.emulateMedia({media:'print'});
        assert.equal(await page.locator('.essex-ingredient-controls').isVisible(),false);
        assert.ok(await page.locator('.essex-print-page ol li').count());
        await page.emulateMedia({media:'screen'});
      }
      if (file==='Dirty_Tacos_Blackstone_Mobile.html') {
        const step=page.locator('.essex-instruction-card input[type=checkbox]').first();
        await step.check();
        await activate(labels.first());
        await activate(page.getByRole('button',{name:'Clear All',exact:true}));
        assert.equal(await box.isChecked(),false);
        assert.equal(await step.isChecked(),true);
        await activate(labels.first());
        await activate(page.getByRole('button',{name:'Reset checks',exact:true}));
        assert.equal(await step.isChecked(),false);
        await page.reload();
        assert.equal(await page.locator('.essex-ingredient-label input:checked').count(),0);
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Candidate passed all 17 recipes at desktop, tablet and mobile widths; touch toggles, reset, reload persistence, print and badge computed colors passed.');
  if (prior) console.log('Original touch emulation toggled ingredients on and off on '+legacyToggle+'/17 pages.');
} finally {
  await browser.close();
  await new Promise(done=>server.close(done));
  await rm(workspace,{recursive:true,force:true});
}
