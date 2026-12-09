import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { extractJsonLd, extractRecipe, fieldNames, normalizeRecipe } from './extract.mjs';
import { retrieve } from './http.mjs';

async function run() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    out: { type: 'string' },
    host: { type: 'string', multiple: true },
    'image-host': { type: 'string', multiple: true },
    html: { type: 'string' },
    jsonld: { type: 'string' },
    video: { type: 'string' }
  } });
  if (positionals.length !== 1 || !values.out) {
    throw new Error('Usage: node cli.mjs <page-url> --out <new-directory> [--host <approved-host>] [--html <authorized-file> | --jsonld <authorized-file>] [--image-host <approved-host>] [--video <reference-url>]');
  }
  if (values.html && values.jsonld) throw new Error('Choose either --html or --jsonld.');
  const [requestedUrl] = positionals;
  const page = new URL(requestedUrl);
  if (page.protocol !== 'https:' || page.username || page.password) throw new Error('Provide a credential-free HTTPS source URL.');
  const allowedHosts = new Set(['www.allrecipes.com', 'allrecipes.com', ...(values.host || [])]);
  let retrieval;
  try {
    const sourceFile = values.html || values.jsonld;
    if (sourceFile) {
      retrieval = {
        outcome: values.jsonld ? 'supplied-jsonld' : 'supplied-html',
        url: page.href,
        document: await readFile(sourceFile, 'utf8')
      };
    } else {
      retrieval = await retrieve(page, { allowedHosts });
    }
  } catch (error) {
    retrieval = { outcome: 'retrieval-error', url: page.href, reason: error.message };
  }

  const { html, document, ...retrievalReport } = retrieval;
  const input = document ?? html;
  const report = { requestedUrl, retrieval: retrievalReport, fields: {}, images: [] };
  let original;
  let normalized;
  if (input !== undefined) {
    const extract = values.jsonld ? extractJsonLd : extractRecipe;
    const extraction = extract(input, { pageUrl: retrieval.url });
    const result = normalizeRecipe(extraction);
    report.extraction = { status: extraction.status, candidateCount: extraction.candidates.length,
      diagnostics: extraction.diagnostics };
    report.fields = result.fields;
    if (extraction.recipe) {
      original = { publisherRecipe: extraction.recipe, referencedNodes: result.references,
        exactJsonLdScript: extraction.scriptSource };
      normalized = result.normalized;
      const imageHosts = new Set(values['image-host'] || []);
      const photos = normalized.originalPhotoUrls || [];
      for (const image of photos.slice(0, 10)) {
        if (!imageHosts.has(new URL(image).hostname)) {
          report.images.push({ url: image, outcome: 'not-probed', reason: 'Image host not approved for probing.' });
          continue;
        }
        try {
          report.images.push(await retrieve(image, { allowedHosts: imageHosts, method: 'HEAD' }));
        } catch (error) {
          report.images.push({ url: image, outcome: 'probe-error', reason: error.message });
        }
      }
      if (photos.length > 10) report.imageProbeLimit = 10;
    }
  } else {
    report.extraction = { status: 'not-evaluated' };
    report.fields = Object.fromEntries(fieldNames.map(name => [name, {
      status: 'not-evaluated', notes: ['No publisher HTML was retrieved.']
    }]));
  }
  report.completeness = Object.values(report.fields).reduce((counts, field) => {
    counts[field.status] = (counts[field.status] || 0) + 1;
    return counts;
  }, {});
  await mkdir(values.out);
  const save = (file, value) => writeFile(join(values.out, file), JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  await save('report.json', report);
  if (original) await save('original.json', original);
  if (normalized) await save('normalized.json', normalized);
  if (values.video) await save('adaptation-reference.json', { videoUrl: values.video, status: 'reference-only' });
  console.log(JSON.stringify({ url: requestedUrl, retrieval: retrieval.outcome, extraction: report.extraction,
    completeness: report.completeness, output: values.out }));
  if (!original) process.exitCode = 2;
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
