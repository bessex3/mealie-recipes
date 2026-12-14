import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fixtureUrl } from './fixture.mjs';
import { digest, now } from './oauth.mjs';

const [miniflarePath, bundle] = process.argv.slice(2);
if (!miniflarePath || !bundle) throw new Error('Pass a Miniflare entry file and the Wrangler dry-run bundle.');
const { Miniflare, convertV4MiniflareOptions } = await import(pathToFileURL(resolve(miniflarePath)));
const dir = await mkdtemp(join(tmpdir(), 'essex-fixture-d1-'));
const origin = 'https://fixture-mcp.example';
const ownerToken = 'a'.repeat(43);
const wrongToken = 'b'.repeat(43);
const legacyOptions = {
  modules:true, scriptPath:resolve(bundle), compatibilityDate:'2026-12-01',
  d1Databases:{DB:'essex-fixture-only'}, d1Persist:dir, resourcePersistencePath:dir, bindings:{PUBLIC_ORIGIN:origin}
};
const options = convertV4MiniflareOptions ? convertV4MiniflareOptions(legacyOptions) : legacyOptions;
let mf;
try {
  mf = new Miniflare(options);
  const db = await mf.getD1Database('DB');
  const sql = await readFile(new URL('./migrations/0001_fixture.sql',import.meta.url),'utf8');
  for (const statement of sql.split(';').map(part=>part.trim()).filter(Boolean)) await db.prepare(statement).run();
  for (const [token,owner] of [[ownerToken,'44123173'],[wrongToken,'123']]) {
    await db.prepare('INSERT INTO access_token VALUES (?,?,?,?)')
      .bind(await digest(token),owner,origin+'/mcp',now()+600).run();
  }
  const request = (name,args,token=ownerToken) => mf.dispatchFetch(origin+'/mcp',{
    method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})
  });
  const call = async (name,args) => {
    const response = await request(name,args);
    assert.equal(response.status,200,await response.clone().text());
    return (await response.json()).result;
  };
  const id='restart-fixture';
  const created=(await call('create_test_draft',{id,sourceUrl:fixtureUrl})).structuredContent;
  assert.equal((await request('read_test_draft',{id},wrongToken)).status,401);
  assert.equal((await call('approve_test_draft',{id,version:1,digest:created.digest})).structuredContent.approved,true);
  await mf.dispose();
  mf=new Miniflare(options);
  assert.deepEqual((await call('read_test_draft',{id})).structuredContent,{...created,approved:true});
  const edited=(await call('edit_test_draft',{id,version:1,title:'Updated fixture'})).structuredContent;
  assert.equal(edited.approved,false);
  assert.equal((await call('verify_test_approval',{id,version:1})).structuredContent.valid,false);
  assert.equal((await call('approve_test_draft',{id,version:1,digest:created.digest})).isError,true);
  assert.equal((await call('approve_test_draft',{id,version:2,digest:edited.digest})).structuredContent.approved,true);
  console.log('Local workerd + D1: create, owner rejection, approval, restart persistence, edit invalidation, and reapproval passed.');
} finally {
  await mf?.dispose();
  await rm(dir,{recursive:true,force:true});
}
