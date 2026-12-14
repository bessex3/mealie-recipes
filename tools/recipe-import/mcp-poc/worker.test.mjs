import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { extractRecipe } from '../extract.mjs';
import { fixtureUrl } from './fixture.mjs';
import { digest, now, oauthRoute } from './oauth.mjs';
import worker from './worker.mjs';

const origin = 'https://fixture-mcp.example';
const endpoint = origin + '/mcp';
const owner = '44123173';
const token = 't'.repeat(43);
const migration = readFileSync(new URL('./migrations/0001_fixture.sql', import.meta.url), 'utf8');

async function setup(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(migration);
  const DB = {
    prepare(sql) {
      return { bind(...params) {
        return {
          first: async () => sqlite.prepare(sql).get(...params),
          run: async () => sqlite.prepare(sql).run(...params)
        };
      } };
    },
    async batch(commands) { for (const command of commands) await command.run(); }
  };
  const env = { DB, PUBLIC_ORIGIN: origin, MCP_CLIENT_ID: 'fixture-client', MCP_CLIENT_SECRET: 'local-only-secret',
    MCP_REDIRECT_URI: 'https://chatgpt.com/connector_platform_oauth_redirect',
    GITHUB_CLIENT_ID:'github-fixture-client', GITHUB_CLIENT_SECRET:'github-local-only-secret' };
  const addToken = async (value, id, expires=now()+600, resource=endpoint) => {
    await DB.prepare('INSERT INTO access_token VALUES (?,?,?,?)').bind(await digest(value),id,resource,expires).run();
  };
  await addToken(token,owner);
  const rpc = (method, params, auth=token, headers={}) => worker.fetch(new Request(endpoint, {
    method:'POST', headers:{ 'Content-Type':'application/json', ...(auth && {Authorization:'Bearer '+auth}), ...headers },
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
  }),env);
  const call = async (name,args,auth=token) => (await (await rpc('tools/call',{name,arguments:args},auth)).json()).result;
  return {sqlite,env,rpc,call,addToken};
}

test('rejects missing, invalid, expired, wrong-owner and wrong-resource credentials',async t=>{
  const {rpc,addToken}=await setup(t);
  for (const [char,id,expiry,resource] of [['n','555'],['x',owner,now()-1],['a',owner,now()+600,origin+'/other']])
    await addToken(char.repeat(43),id,expiry,resource);
  for(const auth of ['', 'bogus', 'n'.repeat(43),'x'.repeat(43),'a'.repeat(43)]) {
    const response=await rpc('tools/list',{},auth);
    assert.equal(response.status,401);
    assert.match(response.headers.get('WWW-Authenticate'),/oauth-protected-resource\/mcp/);
  }
  assert.equal((await rpc('tools/list',{},token,{Origin:'https://wrong.example'})).status,403);
});

test('discovers read and write tools over Streamable HTTP', async t=>{
  const { rpc }=await setup(t);
  const result=await (await rpc('initialize',{protocolVersion:'2025-06-18'})).json();
  assert.equal(result.result.protocolVersion,'2025-06-18');
  const list=await (await rpc('tools/list',{})).json();
  assert.equal(list.result.tools.length,5);
  assert.equal(list.result.tools.find(tool=>tool.name==='create_test_draft').annotations.readOnlyHint,false);
});

test('isolates synthetic intake and renders a valid recipe', async t=>{
  const {call}=await setup(t);
  assert.equal((await call('create_test_draft',{id:'fixture',sourceUrl:'https://wrong.example/'})).isError,true);
  const draft=(await call('create_test_draft',{id:'fixture',sourceUrl:fixtureUrl})).structuredContent;
  const recipe=extractRecipe(draft.html).recipe;
  assert.equal(recipe.name,'Fixture Lemon Rice');
  assert.equal(recipe.recipeIngredient.length,3);
  assert.equal(recipe.isBasedOn,fixtureUrl);
  assert.match(draft.html,/Missing:/);
  assert.match(draft.html,/type="checkbox"/);
});

test('writes, retries, restores another session, and invalidates old approvals',async t=>{
  const {call,addToken}=await setup(t);
  const id='draft';
  const created=(await call('create_test_draft',{id,sourceUrl:fixtureUrl})).structuredContent;
  assert.deepEqual((await call('create_test_draft',{id,sourceUrl:fixtureUrl})).structuredContent,created);
  const approve=args=>call('approve_test_draft',{id,...args});
  assert.equal((await approve({version:1,digest:'x'.repeat(43)})).isError,true);
  const original={version:1,digest:created.digest};
  assert.equal((await approve(original)).structuredContent.approved,true);
  assert.equal((await approve(original)).structuredContent.approved,true);
  const edit={id,version:1,title:'Revised Test Rice'};
  const edited=(await call('edit_test_draft',edit)).structuredContent;
  assert.equal(edited.version,2);
  assert.equal(edited.approved,false);
  assert.deepEqual((await call('edit_test_draft',edit)).structuredContent,edited);
  assert.equal((await call('edit_test_draft',{...edit,title:'Other edit'})).isError,true);
  assert.equal((await approve(original)).isError,true);
  assert.equal((await call('verify_test_approval',{id,version:1})).structuredContent.valid,false);
  await addToken('b'.repeat(43),owner);
  assert.deepEqual((await call('read_test_draft',{id},'b'.repeat(43))).structuredContent,edited);
  assert.equal((await approve({version:2,digest:edited.digest})).structuredContent.approved,true);
  assert.equal((await call('verify_test_approval',{id,version:2})).structuredContent.valid,true);
});

test('concurrent different edits cannot both win',async t=>{
  const {call}=await setup(t);
  const id='concurrent';
  await call('create_test_draft',{id,sourceUrl:fixtureUrl});
  const outcomes=await Promise.all(['Edit one','Edit two'].map(title=>call('edit_test_draft',{id,version:1,title})));
  assert.equal(outcomes.filter(result=>result.structuredContent?.version===2).length,1);
  assert.equal(outcomes.filter(result=>result.isError===true).length,1);
});

test('expiration rejects stale approvals and scheduled cleanup deletes expired records',async t=>{
  const {call,env,sqlite}=await setup(t);
  const id='expired';
  const draft=(await call('create_test_draft',{id,sourceUrl:fixtureUrl})).structuredContent;
  const approval={id,version:1,digest:draft.digest};
  await call('approve_test_draft',approval);
  sqlite.prepare('UPDATE draft SET approval_expires=? WHERE id=?').run(now()-1,id);
  assert.equal((await call('verify_test_approval',{id,version:1})).structuredContent.valid,false);
  assert.equal((await call('approve_test_draft',approval)).isError,true);
  sqlite.prepare('UPDATE draft SET expires=? WHERE id=?').run(now()-1,id);
  await worker.scheduled({},env);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM draft').get().n,0);
});

test('authorization code is owner-bound, PKCE-bound, audience-bound and single-use',async t=>{
  const {env,rpc}=await setup(t);
  const route=(path,options={},fetcher)=>oauthRoute(new Request(origin+path,options),env,new URL(origin+path),fetcher);
  const verifier='v'.repeat(43);
  const query=new URLSearchParams({client_id:env.MCP_CLIENT_ID,redirect_uri:env.MCP_REDIRECT_URI,response_type:'code',
    code_challenge_method:'S256',code_challenge:await digest(verifier),state:'client-state',resource:endpoint});
  const start=()=>route('/authorize?'+query);
  const signIn=async (begin,id,withCookie=true)=>{
    const location=new URL(begin.headers.get('Location'));
    const state=location.searchParams.get('state');
    assert.equal(location.searchParams.get('code_challenge_method'),'S256');
    const fetcher=async (url,options)=>{
      assert.equal(options.redirect,'error');
      if(url==='https://github.com/login/oauth/access_token'){
        assert.equal(await digest(options.body.get('code_verifier')),location.searchParams.get('code_challenge'));
        return Response.json({access_token:'synthetic-github-token'});
      }
      assert.equal(url,'https://api.github.com/user');
      return Response.json({id:Number(id)});
    };
    return route('/github/callback?code=synthetic&state='+state,{headers:
      withCookie?{Cookie:begin.headers.get('Set-Cookie').split(';')[0]}:{}},fetcher);
  };
  assert.equal((await signIn(await start(),owner,false)).status,400);
  assert.equal((await signIn(await start(),'555')).status,403);
  const signed=await signIn(await start(),owner);
  assert.equal(signed.status,303);
  const location=new URL(signed.headers.get('Location'));
  assert.equal(location.searchParams.get('state'),'client-state');
  assert.equal(location.searchParams.get('iss'),origin);
  const request={client_id:env.MCP_CLIENT_ID,client_secret:env.MCP_CLIENT_SECRET,
    grant_type:'authorization_code',code:location.searchParams.get('code'),
    code_verifier:verifier,redirect_uri:env.MCP_REDIRECT_URI,resource:endpoint};
  const exchange=overrides=>route('/token',{method:'POST',body:new URLSearchParams({...request,...overrides})});
  assert.equal((await exchange({resource:origin+'/other'})).status,400);
  assert.equal((await exchange({code_verifier:'w'.repeat(43)})).status,400);
  const grant=await exchange({});
  assert.equal(grant.status,200);
  const {access_token}=await grant.json();
  assert.equal((await rpc('tools/list',{},access_token)).status,200);
  assert.equal((await exchange({})).status,400);
});
