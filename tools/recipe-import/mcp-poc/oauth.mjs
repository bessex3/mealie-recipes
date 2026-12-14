const owner = '44123173';
const scope = 'fixture:drafts';
const github = 'https://github.com/login/oauth';
// Temporary Phase 5.2A markers. Emit only fixed labels and numeric HTTP status.
export function oauthStage(stage, status) {
  console.log('essex-oauth ' + stage + (Number.isInteger(status) ? ' ' + status : ''));
}
const githubErrors = new Set(['incorrect_client_credentials', 'bad_verification_code',
  'redirect_uri_mismatch', 'unverified_user_email', 'unsupported_grant_type', 'incorrect_code_verifier']);
const pattern = /^[A-Za-z0-9_-]{43}$/;
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const digest = async value => encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
export const now = () => Math.floor(Date.now() / 1000);
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
const cookie = value => '__Host-essex_mcp=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600';

export const json = (data, status = 200, headers = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', ...headers }
});

const fail = (code, status = 400) => json({ error: code }, status);
const redirect = (url, stateCookie) => new Response(null, { status: 303, headers: {
  Location: url.toString(), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
  ...(stateCookie ? { 'Set-Cookie': stateCookie } : {})
} });

export async function boundedParams(request, decode) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) {
      await reader.cancel();
      throw new Error('Request too large');
    }
    chunks.push(value);
  }
  return decode(await new Blob(chunks).text());
}

export async function authorizeRequest(request, env, origin) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  if (!token) return null;
  const row = await env.DB.prepare('SELECT owner FROM access_token WHERE id=? AND owner=? AND resource=? AND expires>?')
    .bind(await digest(token), owner, origin + '/mcp', now()).first();
  return row?.owner ?? null;
}

export const challenge = origin => 'Bearer resource_metadata="' + origin + '/.well-known/oauth-protected-resource/mcp"';

export async function oauthRoute(request, env, url, fetcher = fetch) {
  const { origin, pathname, searchParams: query } = url;
  const resource = origin + '/mcp';
  const callback = origin + '/github/callback';
  if (request.method === 'GET' && ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'].includes(pathname)) {
    return json({ resource, authorization_servers: [origin], scopes_supported: [scope], bearer_methods_supported: ['header'] });
  }
  if (request.method === 'GET' && pathname === '/.well-known/oauth-authorization-server') {
    return json({ issuer: origin, authorization_endpoint: origin + '/authorize', token_endpoint: origin + '/token',
      authorization_response_iss_parameter_supported: true, response_types_supported: ['code'], grant_types_supported: ['authorization_code'], code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'], scopes_supported: [scope] });
  }
  if (request.method === 'GET' && pathname === '/authorize') {
    oauthStage('authorize.enter');
    const clientRedirect = query.get('redirect_uri');
    if (!env.MCP_CLIENT_ID || !env.MCP_CLIENT_SECRET || !env.MCP_REDIRECT_URI || !env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET ||
        query.get('client_id') !== env.MCP_CLIENT_ID || clientRedirect !== env.MCP_REDIRECT_URI ||
        query.get('response_type') !== 'code' || query.get('code_challenge_method') !== 'S256' ||
        !pattern.test(query.get('code_challenge') ?? '') || !query.get('state') || query.get('state').length > 512 ||
        (query.has('resource') && query.get('resource') !== resource) ||
        (query.has('scope') && !['', scope].includes(query.get('scope')))) {
      oauthStage('authorize.rejected');
      return fail('invalid_request');
    }

    const state = random();
    const verifier = random();
    const payload = { clientRedirect, clientState: query.get('state'), challenge: query.get('code_challenge'), resource, verifier };
    await env.DB.prepare('INSERT INTO oauth_state VALUES (?,?,?)').bind(await digest(state), JSON.stringify(payload), now()+600).run();
    const login = new URL(github + '/authorize');
    login.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: callback, state,
      code_challenge: await digest(verifier), code_challenge_method: 'S256' });
    oauthStage('authorize.github_redirect');
    return redirect(login, cookie(state));
  }
  if (request.method === 'GET' && pathname === '/github/callback') {
    oauthStage('callback.enter');
    const state = query.get('state');
    const code = query.get('code');
    if (!pattern.test(state ?? '') || !code) {
      oauthStage('callback.missing_or_invalid_parameters');
      return fail('invalid_request');
    }
    if (!request.headers.get('Cookie')?.split(/;\s*/).includes('__Host-essex_mcp='+state)) {
      oauthStage('callback.cookie_mismatch');
      return fail('invalid_request');
    }
    const row = await env.DB.prepare('DELETE FROM oauth_state WHERE id=? AND expires>? RETURNING payload')
      .bind(await digest(state), now()).first();
    if (!row) {
      oauthStage('callback.state_missing_or_expired');
      return fail('invalid_request');
    }
    oauthStage('callback.state_consumed');
    const { verifier, ...grant } = JSON.parse(row.payload);
    const options = { redirect: 'error', signal: AbortSignal.timeout(8000) };
    oauthStage('github.exchange_start');
    const tokenResponse = await fetcher(github + '/access_token', { ...options, method: 'POST',
      headers: { Accept:'application/json' }, body: new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET, code, code_verifier: verifier, redirect_uri: callback }) });
    oauthStage('github.exchange_http', tokenResponse.status);
    const result = await tokenResponse.json().catch(() => null);
    const token = tokenResponse.ok ? result?.access_token : null;
    if (typeof token !== 'string') {
      oauthStage(githubErrors.has(result?.error) ? 'github.exchange_' + result.error : 'github.exchange_rejected');
      return fail('access_denied', 403);
    }
    oauthStage('github.owner_start');
    const profile = await fetcher('https://api.github.com/user', { ...options,
      headers: { 'User-Agent': 'Essex-Fixture-MCP', Authorization: 'Bearer '+token } });
    oauthStage('github.owner_http', profile.status);
    if (!profile.ok || String((await profile.json()).id) !== owner) {
      oauthStage('github.owner_rejected');
      return fail('access_denied', 403);
    }
    oauthStage('github.owner_verified');
    const authorizationCode = random();
    await env.DB.prepare('INSERT INTO oauth_grant VALUES (?,?,?)')
      .bind(await digest(authorizationCode), JSON.stringify(grant), now()+120).run();
    const destination = new URL(grant.clientRedirect);
    destination.searchParams.set('code', authorizationCode);
    destination.searchParams.set('state', grant.clientState);
    destination.searchParams.set('iss', origin);
    oauthStage('callback.chatgpt_redirect');
    return redirect(destination, cookie(''));
  }
  if (request.method === 'POST' && pathname === '/token') {
    oauthStage('token.enter');
    if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) {
      oauthStage('token.content_type_rejected');
      return fail('invalid_request');
    }
    const input = await boundedParams(request, body => new URLSearchParams(body));
    let clientId = input.get('client_id');
    let clientSecret = input.get('client_secret');
    const basic = request.headers.get('Authorization')?.match(/^Basic ([A-Za-z0-9+/=]+)$/i)?.[1];
    if (basic) {
      const parts = atob(basic).split(':');
      if (parts.length !== 2 || clientSecret || clientId) {
        oauthStage('token.client_fields_rejected');
        return fail('invalid_client', 401);
      }
      [clientId, clientSecret] = parts.map(part => decodeURIComponent(part.replaceAll('+', ' ')));
    }
    if (!env.MCP_CLIENT_SECRET || clientId !== env.MCP_CLIENT_ID || !clientSecret ||
        !(await sameSecret(clientSecret, env.MCP_CLIENT_SECRET))) {
      oauthStage('token.client_rejected');
      return fail('invalid_client', 401);
    }
    oauthStage('token.client_verified');
    const code = input.get('code');
    const verifier = input.get('code_verifier') ?? '';
    if (input.get('grant_type') !== 'authorization_code' || !pattern.test(code ?? '') ||
        !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || input.get('redirect_uri') !== env.MCP_REDIRECT_URI ||
        (input.has('resource') && input.get('resource') !== resource)) {
      oauthStage('token.parameters_rejected');
      return fail('invalid_grant');
    }
    const key = await digest(code);
    const row = await env.DB.prepare('SELECT payload FROM oauth_grant WHERE id=? AND expires>?').bind(key, now()).first();
    if (!row) {
      oauthStage('token.grant_missing_or_expired');
      return fail('invalid_grant');
    }
    const grant = JSON.parse(row.payload);
    if (grant.resource !== resource || grant.clientRedirect !== input.get('redirect_uri') ||
        grant.challenge !== await digest(verifier)) {
      oauthStage('token.binding_or_pkce_rejected');
      return fail('invalid_grant');
    }
    const used = await env.DB.prepare('DELETE FROM oauth_grant WHERE id=? AND expires>? RETURNING id').bind(key, now()).first();
    if (!used) {
      oauthStage('token.grant_already_used');
      return fail('invalid_grant');
    }
    const token = random();
    const ttl = 3600;
    await env.DB.prepare('INSERT INTO access_token VALUES (?,?,?,?)')
      .bind(await digest(token), owner, resource, now()+ttl).run();
    oauthStage('token.issued');
    return json({ access_token: token, token_type: 'Bearer', expires_in: ttl, scope });
  }
}

async function sameSecret(left, right) {
  const [a, b] = await Promise.all([digest(left), digest(right)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
