const {chromium, devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const build=path.resolve(process.argv[2]);
const old='https://bessex3.github.io/mealie-recipes/';
const catalog=require(build+'/assets/recipe-catalog.json').recipes;
const live=JSON.parse(fs.readFileSync(process.argv[3],'utf8')).recipes;
assert.deepEqual(live,catalog);
assert.equal(new Set(live.map(r=>r.file)).size,live.length);
console.log('Live/build recipe count',live.length,'categories',Object.fromEntries([...new Set(live.flatMap(x=>x.categories))].sort().map(k=>[k,live.filter(x=>x.categories.includes(k)).length])),'card photos',live.filter(x=>x.photo).length);
let mount;
const server=http.createServer((req,res)=>{
  const incoming=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (!incoming.startsWith(mount)) {res.writeHead(404);return res.end();}
  const name=incoming.slice(mount.length)||'index.html';
  const file=path.resolve(build,name);
  if (!file.startsWith(build+'/') || !fs.existsSync(file)) {res.writeHead(404);return res.end();}
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.webp':'image/webp'};
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 try {
 for(const [prefix,profile] of ['/mealie-recipes/','/'].flatMap(p=>['desktop','Android','iOS viewport'].map(m=>[p,m]))) {
  mount=prefix;
  const options=profile==='Android'?devices['Pixel 7']:profile==='iOS viewport'?devices['iPhone 13']:{viewport:{width:1280,height:800}};
  const context=await browser.newContext(options);
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console', m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());});
  await context.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
  const base='http://127.0.0.1:'+server.address().port+prefix;
  await page.goto(base);
  await page.getByText('17 of 17 recipes').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await page.locator('article').count(),17);
  assert.equal(await page.getByRole('link',{name:'Manage photos'}).getAttribute('href'),'https://essex-house-photo-admin.essex-house-recipes.workers.dev/');
  assert.ok(await page.evaluate(()=>localStorage.getItem('essex-house-recipe-catalog-v1')));
  for(const image of await page.locator('article img').all()) {
   await image.scrollIntoViewIfNeeded();
   await image.evaluate(i=>i.decode());
  }
  for(const label of await page.getByRole('combobox').locator('option').allTextContents()){
   const n=catalog.filter(r=>r.categories.some(c=>c.toLowerCase()===label.toLowerCase())).length;
   if (!n) continue;
   await page.getByRole('combobox').selectOption({label});
   assert.equal(await page.locator('article').count(),n);
  }
  await page.getByRole('combobox').selectOption({label:'All categories'});
  await page.getByRole('searchbox').fill('tater tot');
  assert.equal(await page.locator('article').count(),1);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.auditCopy=value}}));
  await page.getByRole('button',{name:'Copy Mealie URL'}).click();
  assert.equal(await page.evaluate(()=>window.auditCopy),old+'Tater_Tot_Breakfast_Casserole.html');
  await page.getByRole('link',{name:'View recipe'}).click();
  assert.equal(page.url(),base+'Tater_Tot_Breakfast_Casserole.html');
  let images=0, oldImages=0, canonical=0;
  for(const recipe of catalog) {
   await page.goto(base+encodeURIComponent(recipe.file));
   const json=await page.locator('script[type="application/ld+json"]').allTextContents();
   const flatten=x=>Array.isArray(x)?x.flatMap(flatten):x?.['@graph']?flatten(x['@graph']):[x];
   const schema=json.map(JSON.parse).flatMap(flatten).find(x=>[x?.['@type']].flat().includes('Recipe'));
   assert.equal(schema?.name,recipe.name);
   assert.ok(schema.recipeIngredient.length && schema.recipeInstructions.length);
   if(JSON.stringify(schema.image||'').includes(old)) oldImages++;
   canonical+=await page.locator('link[rel=canonical]').count();
   const boxes=page.getByRole('checkbox');
   assert.ok(await boxes.count(),recipe.file);
   await boxes.first().check();
   assert.ok(await boxes.first().isChecked());
   for(const img of await page.locator('main img').all()){
    await img.evaluate(i=>i.decode());
    images++;
   }
   const hrefs=await page.locator('a[href]').evaluateAll(links=>links.map(a=>a.href));
   for(const href of hrefs.filter(h=>h.startsWith(new URL(base).origin+'/'))) {
    assert.ok((await context.request.get(href)).ok(),href);
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),recipe.file);
  }
  assert.deepEqual(errors,[]);
  console.log(prefix,profile,'passed; 17 recipes,',images,'recipe images;',oldImages,'legacy schema images;',canonical,'canonical tags; clipboard still legacy');
  await context.close();
 }
 } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
