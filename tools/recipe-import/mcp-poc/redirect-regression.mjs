import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [miniflarePath] = process.argv.slice(2);
if (!miniflarePath) throw new Error('Pass the Miniflare entry file.');
const { Miniflare, convertV4MiniflareOptions } = await import(pathToFileURL(resolve(miniflarePath)));
const config = await readFile(new URL('./wrangler.toml', import.meta.url), 'utf8');
const [, compatibilityDate] = config.match(/^compatibility_date = "([^"]+)"/m);
const compatibilityFlags = JSON.parse(config.match(/^compatibility_flags = (\[[^\n]+\])/m)[1]);
assert.equal(compatibilityDate, '2026-12-01');
assert.ok(compatibilityFlags.includes('fetch_redirect_error'));

const hits = [];
const upstream = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  hits.push({ path: req.url, method: req.method, body: Buffer.concat(chunks).toString() });
  if (req.url === '/redirect') res.writeHead(307, { Location: '/never' }).end();
  else res.writeHead(200).end('fixture');
});
upstream.listen(0, '127.0.0.1');
await once(upstream, 'listening');
const target = 'http://127.0.0.1:' + upstream.address().port;
const script = `export default { async fetch(request) {
  try {
    const path = new URL(request.url).pathname;
    const response = await fetch(${JSON.stringify(target)} + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ code: 'synthetic', client_secret: 'synthetic' })
    });
    return Response.json({ upstream: response.status });
  } catch (error) {
    return Response.json({ rejected: error instanceof TypeError }, { status: 502 });
  }
}};`;

try {
  for (const flags of [[], compatibilityFlags]) {
    const legacy = { modules: true, script, compatibilityDate, compatibilityFlags: flags };
    const service = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(legacy) : legacy);
    try {
      const direct = await service.dispatchFetch('https://fixture.example/direct');
      if (!flags.length) {
        assert.equal(direct.status, 502);
        assert.deepEqual(await direct.json(), { rejected: true });
        assert.deepEqual(hits, []);
      } else {
        assert.deepEqual(await direct.json(), { upstream: 200 });
        const redirected = await service.dispatchFetch('https://fixture.example/redirect');
        assert.equal(redirected.status, 502);
        assert.deepEqual(await redirected.json(), { rejected: true });
        assert.deepEqual(hits, ['/direct', '/redirect'].map(path => ({
          path, method: 'POST', body: 'code=synthetic&client_secret=synthetic'
        })));
      }
    } finally {
      await service.dispose();
    }
  }
  console.log('workerd redirect regression passed: legacy mode rejects before sending; opt-in sends the POST and never follows a 307.');
} finally {
  await new Promise(resolveClose => upstream.close(resolveClose));
}
