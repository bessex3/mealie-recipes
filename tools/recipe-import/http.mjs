import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import ipaddr from 'ipaddr.js';

export function validateTarget(value, allowedHosts) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !allowedHosts.has(url.hostname) || ipaddr.isValid(url.hostname.replace(/^\[|\]$/g, ''))) {
    throw new Error('Only allowlisted HTTPS hostnames on the default port are accepted.');
  }
  url.hash = '';
  return url;
}

export function publicAddress(address) {
  return ipaddr.isValid(address) && ipaddr.process(address).range() === 'unicast';
}

function receive(url, address, signal, method, limit) {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      agent: false, signal, method, autoSelectFamily: false,
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
      headers: { 'User-Agent': 'EssexRecipeImportPOC/0.1', Accept: method === 'HEAD' ? 'image/*' : 'text/html' }
    }, response => {
      const { statusCode: status, headers } = response;
      if (method === 'HEAD' || status !== 200) {
        response.destroy();
        resolve({ status, headers });
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > limit) response.destroy(new Error('Response exceeds 4 MiB.'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => resolve({ status, headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

function bounded(promise, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/**
 * Retrieve HTML or probe an image. Supply an explicit host allowlist after reviewing
 * robots.txt and known applicable restrictions. The Allrecipes restriction is enforced
 * independently of the allowlist, including on redirects.
 */
export async function retrieve(input, { allowedHosts, method = 'GET' },
  { resolveHost = lookup, send = receive } = {}) {
  if (!['GET', 'HEAD'].includes(method)) throw new Error('Unsupported request method.');
  const signal = AbortSignal.timeout(12_000);
  let url = validateTarget(input, allowedHosts);
  const redirects = [];
  for (;;) {
    if (url.hostname === 'allrecipes.com' || url.hostname.endsWith('.allrecipes.com')) {
      return { outcome: 'policy-blocked', url: url.href, redirects,
        reason: 'Publisher requires prior written permission for automated extraction.',
        accessPolicy: 'https://www.allrecipes.com/robots.txt' };
    }
    const addresses = await bounded(resolveHost(url.hostname, { all: true }), signal);
    if (!addresses.length || addresses.some(({ address }) => !publicAddress(address))) {
      throw new Error('Hostname resolves to a nonpublic or invalid address.');
    }
    const result = await send(url, addresses[0], signal, method, 4 * 1024 * 1024);
    if ([301, 302, 303, 307, 308].includes(result.status) && result.headers.location) {
      if (redirects.length >= 3) throw new Error('Too many redirects.');
      const next = validateTarget(new URL(result.headers.location, url), allowedHosts);
      redirects.push({ status: result.status, from: url.href, to: next.href });
      url = next;
      continue;
    }
    const contentType = (result.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const outcome = result.status === 200
      ? (method === 'HEAD' ? /^image\//.test(contentType) : contentType === 'text/html') ? 'retrieved' : 'unexpected-content'
      : [401, 403, 429].includes(result.status) ? 'access-restricted' : 'http-error';
    const report = { outcome, url: url.href, redirects, status: result.status, contentType };
    if (outcome === 'retrieved' && method === 'GET') {
      const charset = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(result.headers['content-type'])?.[1] || 'utf-8';
      report.html = new TextDecoder(charset).decode(result.body);
    }
    return report;
  }
}
