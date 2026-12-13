import { editRecipe, embeddedPhoto, photoIndex, photoPath, readRecipe, recipeFile } from './recipe.mjs';
import { legacyRecipeBase, publicRecipeBase } from './public-recipe-base.mjs';
import { readUpload } from './jpeg.mjs';

const repo = 'bessex3/mealie-recipes';
const owner = 44123173;
const api = 'https://api.github.com';
const auth = 'https://github.com/login/oauth';
const sessionName = '__Host-essex_session';
const oauthName = '__Host-essex_oauth';
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff'
};
const utf8 = new TextEncoder();
const decoder = new TextDecoder();
const now = () => Math.floor(Date.now() / 1000);
const base64 = bytes => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
};
const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const url64 = bytes => base64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const random = () => url64(crypto.getRandomValues(new Uint8Array(32)));
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', value));
const hash = async value => url64(await digest(utf8.encode(value)));
const cookie = (name, value, age) => name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age;
const getCookie = (request, name) => (request.headers.get('Cookie') || '').split(';').map(part => part.trim())
  .find(part => part.startsWith(name + '='))?.slice(name.length + 1) || '';
const json = (body, status = 200) => Response.json(body, { status, headers });
const redirect = (location, setCookie) => new Response(null, { status: 303, headers: { ...headers, Location: location, 'Set-Cookie': setCookie } });

async function github(path, token, body) {
  const response = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Essex-House-Recipes',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body && { 'Content-Type': 'application/json' })
    },
    body: body && JSON.stringify(body)
  });
  if (response.status === 401) throw new HttpError(401, 'Your GitHub session expired. Sign in again.');
  if (!response.ok) throw new HttpError(502, 'GitHub could not complete the request.');
  return response.json();
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function startLogin(env, url) {
  const state = random();
  const verifier = random();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth WHERE expires <= ?').bind(now()),
    env.DB.prepare('DELETE FROM session WHERE expires <= ?').bind(now()),
    env.DB.prepare('INSERT INTO oauth VALUES (?, ?, ?)').bind(await hash(state), verifier, now() + 600)
  ]);
  const query = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: url.origin + '/oauth/callback',
    state,
    scope: 'offline_access',
    code_challenge: await hash(verifier),
    code_challenge_method: 'S256'
  });
  return redirect(auth + '/authorize?' + query, cookie(oauthName, state, 600));
}

async function finishLogin(request, env, url) {
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  if (!state || state !== getCookie(request, oauthName) || !code) throw new HttpError(403, 'GitHub sign-in was cancelled or expired.');
  const grant = await env.DB.prepare('DELETE FROM oauth WHERE id = ? AND expires > ? RETURNING verifier').bind(await hash(state), now()).first();
  if (!grant) throw new HttpError(403, 'GitHub sign-in expired. Start again.');
  const response = await fetch(auth + '/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET,
      code, code_verifier: grant.verifier, redirect_uri: url.origin + '/oauth/callback'
    })
  });
  const { access_token: token, expires_in: expires, error } = await response.json();
  if (error === 'incorrect_client_credentials') {
    throw new HttpError(503, 'GitHub rejected the editor’s client credentials.');
  }
  if (!response.ok || error || typeof token !== 'string' || !token.startsWith('ghu_')) {
    throw new HttpError(403, 'GitHub could not complete sign-in. Open the editor and try again.');
  }
  if (!(expires > 0 && expires <= 28800)) {
    throw new HttpError(403, 'GitHub did not issue an expiring token for this sign-in.');
  }
  if ((await github('/user', token)).id !== owner) throw new HttpError(403, 'Only the repository owner can manage photos.');
  const previous = getCookie(request, sessionName);
  const session = random();
  const age = Math.min(1800, expires);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM session WHERE id = ?').bind(await hash(previous)),
    env.DB.prepare('INSERT INTO session VALUES (?, ?, ?)').bind(await hash(session), token, now() + age)
  ]);
  const result = redirect('/', cookie(sessionName, session, age));
  result.headers.append('Set-Cookie', cookie(oauthName, '', 0));
  return result;
}

async function repository(token, branch, head) {
  const current = head || (await github('/repos/' + repo + '/git/ref/heads/' + branch, token)).object.sha;
  const commit = await github('/repos/' + repo + '/git/commits/' + current, token);
  const result = await github('/repos/' + repo + '/git/trees/' + commit.tree.sha + '?recursive=1', token);
  if (result.truncated) throw new HttpError(502, 'The repository listing is incomplete.');
  return { head: current, tree: new Map(result.tree.filter(item => item.type === 'blob').map(item => [item.path, item])) };
}

async function blob(tree, path, token) {
  const entry = tree.get(path);
  if (!entry || entry.mode !== '100644' || entry.size > 2_000_000) throw new HttpError(404, 'Recipe or photo unavailable.');
  const data = await github('/repos/' + repo + '/git/blobs/' + entry.sha, token);
  return decode(data.content);
}

async function photoMap(tree, token) {
  const entries = JSON.parse(decoder.decode(await blob(tree, photoIndex, token)));
  return new Map(Object.entries(entries).filter(([name, path]) =>
    recipeFile.test(name) && typeof path === 'string' && photoPath.test(path)));
}

async function readPage(tree, file, token) {
  const html = decoder.decode(await blob(tree, file, token));
  const data = readRecipe(html);
  if (!data) throw new HttpError(404, 'The file does not contain a Recipe.');
  return { html, recipe: data.recipe, embedded: embeddedPhoto(html) };
}

async function save(request, token, branch, file, expected, snapshot, photos, base) {
  if (expected !== snapshot.head) throw new HttpError(409, 'The repository changed. Reload the recipe before saving.');
  const { tree } = snapshot;
  const { html, embedded } = await readPage(tree, file, token);
  const previous = photos.get(file);
  let path;
  let image;
  if (request.method === 'PUT') {
    image = await readUpload(request);
    if (!image) throw new HttpError(415, 'Upload a normalized JPEG under 500 KB.');
    const name = new Uint8Array(utf8.encode(file).length + image.byteLength);
    name.set(utf8.encode(file));
    name.set(new Uint8Array(image), name.length - image.byteLength);
    const key = Array.from(await digest(name), b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    path = 'assets/recipe-photos/' + key + '.jpg';
    photos.set(file, path);
  } else {
    if (!previous && !embedded) throw new HttpError(404, 'This recipe has no photo to remove.');
    photos.delete(file);
  }
  const additions = [
    { path: file, contents: base64(utf8.encode(editRecipe(embedded ? html.replace(embedded[0], '') : html, path, base))) },
    { path: photoIndex, contents: base64(utf8.encode(JSON.stringify(Object.fromEntries(photos), null, 2) + '\n')) }
  ];
  if (path && !tree.has(path)) additions.push({ path, contents: base64(new Uint8Array(image)) });
  const deletions = previous && previous !== path && tree.has(previous) && !Array.from(photos.values()).includes(previous)
    ? [{ path: previous }] : [];
  const result = await github('/graphql', token, {
    query: 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
    variables: { input: {
      branch: { repositoryNameWithOwner: repo, branchName: branch },
      expectedHeadOid: expected,
      message: { headline: (path ? 'Update' : 'Remove') + ' recipe photo for ' + file },
      fileChanges: { additions, deletions }
    } }
  });
  const commit = result.data?.createCommitOnBranch?.commit?.oid;
  if (!commit) {
    if (result.errors?.some(error => error.type === 'STALE_DATA' || /expected branch|head oid/i.test(error.message))) {
      throw new HttpError(409, 'The repository changed. Reload the recipe before saving.');
    }
    throw new HttpError(502, 'GitHub rejected the photo commit. Check the app permissions and branch rules.');
  }
  return json({ commit });
}

async function route(request, env) {
  const url = new URL(request.url);
  if (url.origin !== env.ADMIN_ORIGIN) throw new HttpError(403, 'Invalid administration origin.');
  const branch = env.RECIPE_BRANCH;
  if (branch !== 'dev/v1.2-photo-management' && branch !== 'main') throw new HttpError(503, 'Set an approved recipe branch.');
  const base = publicRecipeBase(env.PUBLIC_RECIPE_BASE ?? (branch === 'main' ? legacyRecipeBase : ''));
  const { pathname } = url;
  if (request.method === 'GET' && pathname === '/oauth/start') return startLogin(env, url);
  if (request.method === 'GET' && pathname === '/oauth/callback') return finishLogin(request, env, url);
  if (request.method === 'GET' && ['/', '/admin.js', '/admin.css'].includes(pathname)) {
    const asset = await env.ASSETS.fetch(new URL(pathname, url));
    const assetHeaders = new Headers(asset.headers);
    let body = asset.body;
    if (pathname === '/' && asset.ok) {
      body = (await asset.text()).replace('href="__PUBLIC_RECIPE_BASE__"', () =>
        'href="' + (base || legacyRecipeBase) + '"');
      for (const name of ['content-length', 'content-encoding', 'etag']) assetHeaders.delete(name);
    }
    for (const [name, value] of Object.entries(headers)) assetHeaders.set(name, value);
    return new Response(body, { status: asset.status, headers: assetHeaders });
  }
  if (!['GET', 'PUT', 'DELETE', 'POST'].includes(request.method)) throw new HttpError(405, 'Method unavailable.');
  if (request.method !== 'GET' && request.headers.get('Origin') !== env.ADMIN_ORIGIN) {
    throw new HttpError(403, 'Requests must come from the photo editor.');
  }
  const id = getCookie(request, sessionName);
  if (!id) throw new HttpError(401, 'Sign in with GitHub to manage photos.');
  const session = await env.DB.prepare('SELECT token FROM session WHERE id = ? AND expires > ?').bind(await hash(id), now()).first();
  if (!session) throw new HttpError(401, 'Your session expired. Sign in again.');
  if (request.method === 'POST' && pathname === '/logout') {
    await env.DB.prepare('DELETE FROM session WHERE id = ?').bind(await hash(id)).run();
    return new Response(null, { status: 204, headers: { ...headers, 'Set-Cookie': cookie(sessionName, '', 0) } });
  }
  const token = session.token;
  const snapshot = await repository(token, branch);
  const { tree, head } = snapshot;
  const photos = await photoMap(tree, token);
  if (request.method === 'GET' && pathname === '/api/recipes') {
    const files = await Promise.all(Array.from(tree.keys()).filter(file => recipeFile.test(file)).map(async file => {
      const html = decoder.decode(await blob(tree, file, token));
      const data = readRecipe(html);
      return data && { file, name: String(data.recipe.name || file), photo: photos.has(file) || Boolean(embeddedPhoto(html)) };
    }));
    return json({ branch, head, files: files.filter(Boolean) });
  }
  const file = url.searchParams.get('file') || '';
  if (pathname !== '/api/photo' || !recipeFile.test(file)) throw new HttpError(404, 'Unknown recipe or route.');
  if (request.method === 'GET') {
    if (url.searchParams.get('head') !== head) throw new HttpError(409, 'The repository changed. Reload the recipe list.');
    const path = photos.get(file);
    if (path) return new Response(await blob(tree, path, token), { headers: { ...headers, 'Content-Type': path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp' } });
    const { embedded } = await readPage(tree, file, token);
    if (embedded) {
      const [type, data] = embedded[1].slice(5).split(';base64,');
      return new Response(decode(data), { headers: { ...headers, 'Content-Type': type } });
    }
    throw new HttpError(404, 'This recipe has no photo.');
  }
  if (request.method === 'PUT' || request.method === 'DELETE') {
    return save(request, token, branch, file, url.searchParams.get('head'), snapshot, photos, base);
  }
  throw new HttpError(405, 'Method unavailable.');
}

export default {
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM oauth WHERE expires <= ?').bind(now()),
      env.DB.prepare('DELETE FROM session WHERE expires <= ?').bind(now())
    ]);
  },

  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      return json({ error: 'Photo administration is temporarily unavailable.' }, 500);
    }
  }
};
