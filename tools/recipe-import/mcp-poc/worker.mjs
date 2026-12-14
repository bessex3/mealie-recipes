import { renderDraft } from '../render-draft.mjs';
import { fixture, fixtureUrl } from './fixture.mjs';
import { authorizeRequest, boundedParams, challenge, digest, json, now, oauthRoute, oauthStage } from './oauth.mjs';

const draftTtl = 14 * 86400;
const approvalTtl = 86400;
const idField = { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,64}$' };
const versionField = { type: 'integer', minimum: 1, maximum: 1000 };
const fields = {
  read_test_draft: { id: idField },
  create_test_draft: { id: idField, sourceUrl: { const: fixtureUrl } },
  edit_test_draft: { id: idField, version: versionField, title: { type: 'string', minLength: 1, maxLength: 120 } },
  approve_test_draft: { id: idField, version: versionField, digest: { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' } },
  verify_test_approval: { id: idField, version: versionField }
};
const descriptions = {
  read_test_draft: 'Read a saved synthetic recipe and its current version and digest.',
  create_test_draft: 'Create one synthetic test draft. No external recipe is fetched.',
  edit_test_draft: 'Edit a fixture draft title using the exact current version. This invalidates earlier approval.',
  approve_test_draft: 'Approve the exact reviewed synthetic draft version and digest after explicit user approval.',
  verify_test_approval: 'Check whether approval is valid for a specific fixture version.'
};
const tools = Object.entries(fields).map(([name, properties]) => ({
  name, description: descriptions[name],
  inputSchema: { type:'object', properties, required:Object.keys(properties), additionalProperties:false },
  annotations: { readOnlyHint: ['read_test_draft', 'verify_test_approval'].includes(name),
    destructiveHint: false, idempotentHint: true, openWorldHint: false }
}));

function validate(name, args) {
  if (!Object.hasOwn(fields, name) || !args || typeof args !== 'object' || Array.isArray(args) ||
      Object.keys(args).length !== Object.keys(fields[name]).length) return false;
  return Object.entries(fields[name]).every(([key, rule]) => {
    const value = args[key];
    if (rule.const) return value === rule.const;
    if (rule.type === 'integer') return Number.isInteger(value) && value >= rule.minimum && value <= rule.maximum;
    return typeof value === 'string' && (rule.pattern ? new RegExp(rule.pattern).test(value) :
      value.trim().length > 0 && value.length <= rule.maxLength && !/[\x00-\x1f\x7f]/.test(value));
  });
}

const approved = (row, version, time) => row.version === version && row.approval_version === version &&
  row.digest === row.approval_digest && row.approval_expires > time;
const htmlFor = title => renderDraft({ ...fixture, title });

function view(row, time) {
  return { id: row.id, version: row.version, digest: row.digest, title: row.title,
    html: htmlFor(row.title), review: { ...fixture, title: row.title }, approved: approved(row, row.version, time) };
}

async function call(db, owner, name, args) {
  if (!validate(name, args)) throw new ToolError('Invalid fixture arguments.');
  const { id, version } = args;
  const time = now();
  const read = () => db.prepare('SELECT * FROM draft WHERE id=? AND owner=? AND expires>?').bind(id, owner, time).first();
  if (name === 'create_test_draft') {
    await db.prepare(`INSERT INTO draft (id,owner,title,version,digest,request_hash,expires)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`)
      .bind(id, owner, fixture.title, 1, await digest(htmlFor(fixture.title)), 'create', time + draftTtl).run();
  }
  let row = await read();
  if (!row) throw new ToolError('No active draft with that ID.');
  if (name === 'verify_test_approval') return { id, version, valid: approved(row, version, time), currentVersion: row.version };
  if (name === 'edit_test_draft') {
    const title = args.title.trim();
    const key = await digest(JSON.stringify([version,title]));
    if (row.version === version + 1 && row.request_hash === key) return view(row, time);
    if (row.version !== version || version >= 1000) throw new ToolError('Stale version. Read the current draft.');
    await db.prepare(`UPDATE draft SET title=?,digest=?,version=version+1,request_hash=?,
      approval_version=NULL,approval_digest=NULL,approval_expires=NULL WHERE id=? AND owner=? AND version=? AND expires>?`)
      .bind(title,await digest(htmlFor(title)),key,id,owner,version,time).run();
    row = await read();
    if (!row || row.version !== version + 1 || row.request_hash !== key) throw new ToolError('Draft changed. Read the current draft.');
  }
  if (name === 'approve_test_draft') {
    if (row.version !== version || row.digest !== args.digest) throw new ToolError('Approval requires the current exact version and digest.');
    if (row.approval_version === version && row.approval_digest === args.digest && row.approval_expires <= time)
      throw new ToolError('Approval expired. Edit and review a new version.');
    await db.prepare(`UPDATE draft SET approval_version=?,approval_digest=?,approval_expires=?
      WHERE id=? AND owner=? AND version=? AND digest=? AND expires>? AND approval_version IS NULL`)
      .bind(version,args.digest,Math.min(row.expires,time+approvalTtl),id,owner,version,args.digest,time).run();
    row = await read();
    if (!row || !approved(row,version,time)) throw new ToolError('Draft changed. Read the current draft.');
  }
  return view(row, time);
}

class ToolError extends Error {}

async function mcp(request, env, origin) {
  const owner = await authorizeRequest(request,env,origin);
  if (!owner) {
    oauthStage('mcp.unauthorized');
    return json({ error:'unauthorized' },401,{'WWW-Authenticate':challenge(origin)});
  }
  oauthStage('mcp.authenticated');
  if (request.method !== 'POST') return json({ error:'method_not_allowed' },405,{ Allow:'POST' });
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({error:'unsupported_media_type'},415);
  let message;
  try { message = await boundedParams(request,JSON.parse); }
  catch { return json({ jsonrpc:'2.0', id:null, error:{code:-32700,message:'Invalid request body'} },400); }
  if (!message || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return json({ jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'} },400);
  if (message.id === undefined) return new Response(null,{status:202});
  const reply = result => json({ jsonrpc:'2.0', id:message.id, result });
  switch (message.method) {
    case 'initialize':
      return reply({ protocolVersion: ['2025-03-26','2025-06-18','2025-11-25'].includes(message.params?.protocolVersion) ?
        message.params.protocolVersion : '2025-11-25', capabilities:{tools:{}},serverInfo:{name:'Essex Recipe Import Fixture',version:'0.1.0'} });
    case 'ping': return reply({});
    case 'tools/list': return reply({tools});
    case 'tools/call': {
      try {
        const result = await call(env.DB,owner,message.params?.name,message.params?.arguments);
        return reply({ content:[{type:'text',text:JSON.stringify(result)}], structuredContent:result });
      } catch (error) {
        return reply({ isError:true,content:[{type:'text',text:error instanceof ToolError ? error.message : 'Fixture operation failed.'}] });
      }
    }
    default: return json({jsonrpc:'2.0',id:message.id,error:{code:-32601,message:'Method not found'}});
  }
}

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (!env.PUBLIC_ORIGIN || url.origin !== env.PUBLIC_ORIGIN) return json({error:'unknown_origin'},404);
    const originHeader=request.headers.get('Origin');
    if (originHeader && originHeader !== url.origin && originHeader !== 'https://chatgpt.com') {
      oauthStage('request.origin_rejected');
      return json({error:'invalid_origin'},403);
    }
    try {
      if (url.pathname === '/mcp') return await mcp(request,env,url.origin);
      return await oauthRoute(request,env,url) ?? json({ error:'not_found' },404);
    } catch {
      const stages = { '/authorize': 'authorize.exception', '/github/callback': 'callback.exception',
        '/token': 'token.exception', '/mcp': 'mcp.exception' };
      if (Object.hasOwn(stages, url.pathname)) oauthStage(stages[url.pathname]);
      return json({ error:'request_failed' },400);
    }
  },
  async scheduled(_event,env) {
    const time=now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM oauth_state WHERE expires<=?').bind(time),
      env.DB.prepare('DELETE FROM oauth_grant WHERE expires<=?').bind(time),
      env.DB.prepare('DELETE FROM access_token WHERE expires<=?').bind(time),
      env.DB.prepare('DELETE FROM draft WHERE expires<=?').bind(time)
    ]);
  }
};
