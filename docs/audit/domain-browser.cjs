const {chromium, devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const https=require('node:https');
const {createHash, X509Certificate}=require('node:crypto');
const path=require('node:path');
const build=path.resolve(process.argv[2]);
const publicBase=process.argv[6] || '';
const certificate=fs.readFileSync(process.argv[4]);
const key=fs.readFileSync(process.argv[5]);
const pin=createHash('sha256').update(new X509Certificate(certificate).publicKey.export({
  type:'spki',format:'der'
})).digest('base64');
const profiles=['desktop','Android','iOS viewport'];
const catalog=require(build+'/assets/recipe-catalog.json').recipes;
const live=JSON.parse(fs.readFileSync(process.argv[3],'utf8')).recipes;
assert.deepEqual(live,catalog);
assert.equal(new Set(live.map(r=>r.file)).size,live.length);
console.log('Live/build recipe count',live.length,'categories',Object.fromEntries([...new Set(live.flatMap(x=>x.categories))].sort().map(k=>[k,live.filter(x=>x.categories.includes(k)).length])),'card photos',live.filter(x=>x.photo).length);
let mount;
const server=https.createServer({cert:certificate,key},(req,res)=>{
  if (mount==='/' && req.url.startsWith('/mealie-recipes/')) {
    res.writeHead(301,{Location:req.url.slice('/mealie-recipes'.length)}).end();
    return;
  }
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
 const origin='https://'+(process.argv[7] || '127.0.0.1')+':'+server.address().port;
 const request=(url,options={})=>new Promise((resolve,reject)=>{
  https.get(url,{family:4,...options},res=>{res.resume();resolve(res);}).on('error',reject);
 });
 let browser;
 try {
 mount='/';
 await assert.rejects(request(origin),{code:'DEPTH_ZERO_SELF_SIGNED_CERT'});
 await assert.rejects(request(origin,{ca:certificate,servername:'wrong.invalid'}),{code:'ERR_TLS_CERT_ALTNAME_INVALID'});
 assert.equal((await request(origin,{ca:certificate})).statusCode,200);
 const legacyLink='/mealie-recipes/Tater_Tot_Breakfast_Casserole.html?review=1';
 const redirect=await request(origin+legacyLink,{ca:certificate});
 assert.equal(redirect.statusCode,301);
 assert.equal(redirect.headers.location,'/Tater_Tot_Breakfast_Casserole.html?review=1');
 assert.equal((await request(origin+redirect.headers.location,{ca:certificate})).statusCode,200);
 mount='/mealie-recipes/';
 assert.equal((await request(origin+legacyLink,{ca:certificate})).statusCode,200);
 console.log('Local TLS trust, wrong hostname and simulated deep-link redirect and rollback passed');
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',
  args:['--no-sandbox','--ignore-certificate-errors-spki-list='+pin]});
 for(const [prefix,profile] of ['/mealie-recipes/','/'].flatMap(p=>profiles.map(m=>[p,m]))) {
  mount=prefix;
  const options=profile==='Android'?devices['Pixel 7']:profile==='iOS viewport'?devices['iPhone 13']:{viewport:{width:1280,height:800}};
  const context=await browser.newContext(options);
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console', m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());});
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const base=origin+prefix;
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
  const copy=page.getByRole('button',{name:'Copy Mealie URL'});
  if (publicBase) {
   await copy.click();
   assert.equal(await page.evaluate(()=>window.auditCopy),publicBase+'Tater_Tot_Breakfast_Casserole.html');
   const filename='Crème & #50% + (family).html';
   await page.evaluate(file=>{
    document.getElementById('search').value='';
    setRecipes([{file,name:'Encoding fixture',description:'',categories:['Test']}]);
   },filename);
   await copy.click();
   assert.equal(await page.evaluate(()=>window.auditCopy),publicBase+'Cr%C3%A8me%20%26%20%2350%25%20%2B%20(family).html');
   await page.reload();
   await page.getByText('17 of 17 recipes').waitFor();
   await page.getByRole('searchbox').fill('tater tot');
  } else {
   assert.ok(await copy.isDisabled());
  }
  await page.getByRole('link',{name:'View recipe'}).click();
  assert.equal(page.url(),base+'Tater_Tot_Breakfast_Casserole.html');
  let images=0, structuredImages=0;
  for(const recipe of catalog) {
   await page.goto(base+encodeURIComponent(recipe.file));
   const json=await page.locator('script[type="application/ld+json"]').allTextContents();
   const flatten=x=>Array.isArray(x)?x.flatMap(flatten):x?.['@graph']?flatten(x['@graph']):[x];
   const schema=json.map(JSON.parse).flatMap(flatten).find(x=>[x?.['@type']].flat().includes('Recipe'));
   assert.equal(schema?.name,recipe.name);
   assert.ok(schema.recipeIngredient.length && schema.recipeInstructions.length);
   if (recipe.photo && recipe.photo.startsWith('assets/recipe-photos/')) {
    assert.equal(schema.image,publicBase+recipe.photo);
    structuredImages++;
   }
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
    assert.ok((await request(href,{ca:certificate})).statusCode===200,href);
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),recipe.file);
  }
  assert.deepEqual(errors,[]);
  console.log(prefix,profile,'passed;',images,'recipe images;',structuredImages,'structured images;',publicBase || 'copy disabled');
  await context.close();
 }
 } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
