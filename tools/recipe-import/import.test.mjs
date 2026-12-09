import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractJsonLd, extractRecipe, normalizeRecipe, fieldNames } from './extract.mjs';
import { publicAddress, retrieve, validateTarget } from './http.mjs';

const pageUrl = 'https://publisher.example/recipe';
const script = value => '<SCRIPT TYPE="application/ld+json">' + JSON.stringify(value) + '</SCRIPT>';
const node = { '@type': 'Recipe', name: 'Fixture', recipeIngredient: ['1 ½ cups rice'] };

for (const [label, value] of Object.entries({
  object: node,
  array: [{ '@type': 'WebSite' }, node],
  nested: { itemListElement: [{ item: node }] },
  graph: { '@graph': [node] }
})) {
  test('parses a Recipe in a JSON-LD ' + label, () => {
    assert.deepEqual(extractRecipe(script(value), { pageUrl }).recipe, node);
  });
}

test('selects the main entity and preserves source, measurements, and sections', () => {
  const recipe = { ...node, '@type': ['Thing', 'https://schema.org/Recipe'], '@id': '#main',
    recipeCategory: ['Dinner', 'Soup'], author: { '@id': '#cook' }, image: { '@id': '#image' },
    recipeInstructions: [{ '@type': 'HowToSection', name: 'Prepare',
      itemListElement: [{ '@type': 'HowToStep', text: 'Rinse the rice.' }, 'Measure the water.'] }],
    nutrition: { calories: '200 kcal' } };
  const data = { '@graph': [{ '@type': 'WebPage', mainEntity: { '@id': '#main' } },
    { ...node, name: 'Related' }, recipe,
    { '@id': '#cook', '@type': 'Person', name: 'Publisher' },
    { '@id': '#image', '@type': 'ImageObject', contentUrl: '/a.jpg',
      creditText: 'Photo credit', license: 'https://example.org/license' }] };
  const exact = '\r\n' + JSON.stringify(data, null, 2).replaceAll('\n','\r\n') + '\r\n';
  const result = extractRecipe('<script type="application/ld+json">{oops</script>' +
    '<link rel="canonical" href="/recipe"><script type="application/ld+json">' + exact + '</script>', { pageUrl });
  assert.equal(result.scriptSource, exact);
  assert.equal(result.diagnostics.length, 1);
  assert.deepEqual(result.recipe, recipe);
  const { fields, normalized, references } = normalizeRecipe(result);
  assert.deepEqual(result.recipe, recipe);
  assert.deepEqual(Object.keys(fields).sort(), [...fieldNames].sort());
  assert.deepEqual(normalized.ingredients, ['1 ½ cups rice']);
  assert.deepEqual(normalized.categories, ['Dinner', 'Soup']);
  assert.deepEqual(normalized.author, ['Publisher']);
  assert.deepEqual(normalized.originalPhotoUrls, ['https://publisher.example/a.jpg']);
  assert.deepEqual(normalized.instructions, [{ name: 'Prepare',
    steps: [{ text: 'Rinse the rice.' }, { text: 'Measure the water.' }] }]);
  assert.equal(normalized.imageAttribution[0].creditText, 'Photo credit');
  assert.equal(normalized.imageLicensing[0].license, 'https://example.org/license');
  assert.equal(normalized.nutrition.calories, '200 kcal');
  assert.equal(references.length, 2);
  assert.equal(fields.originalSourceUrl.status, 'derived');
  assert.equal(fields.servings.status, 'missing');
});

test('does not guess between multiple recipes or conflicting references', () => {
  const tied = normalizeRecipe(extractRecipe(script([node, { ...node, name: 'Another' }]), { pageUrl }));
  assert.equal(tied.fields.title.status, 'ambiguous');
  const conflicted = normalizeRecipe(extractRecipe(script([
    { ...node, url: pageUrl, author: { '@id': '#person' } },
    { '@id': '#person', name: 'A' }, { '@id': '#person', name: 'B' }
  ]), { pageUrl }));
  assert.equal(conflicted.fields.originalSourceUrl.status, 'present');
  assert.equal(conflicted.fields.author.status, 'ambiguous');
  assert.equal(conflicted.normalized.author, undefined);
});

test('rejects unsafe URLs and private or reserved addresses', () => {
  const hosts = new Set(['publisher.example', '127.0.0.1']);
  for (const value of ['http://publisher.example', 'https://a@publisher.example', 'https://publisher.example:8080',
    'https://127.0.0.1', 'https://publisher.example.evil.test']) assert.throws(() => validateTarget(value, hosts));
  for (const value of ['::1', '::ffff:10.0.0.1', '127.0.0.1', '169.254.169.254', '192.0.2.1', '100.64.0.1', 'fc00::1']) {
    assert.equal(publicAddress(value), false);
  }
  assert.equal(publicAddress('8.8.8.8'), true);
});

test('checks redirects, pins the checked address and does not proceed after denial', async () => {
  const allowedHosts = new Set(['publisher.example', 'cdn.publisher.example', 'www.allrecipes.com']);
  const hits = [];
  let location = 'https://cdn.publisher.example/recipe';
  const secondStatus = 403;
  const resolveHost = async host => [{ address: host.startsWith('cdn.') ? '1.1.1.1' : '8.8.8.8', family: 4 }];
  const send = async (target, address) => {
    hits.push([target.hostname, address.address]);
    return target.hostname === 'publisher.example'
      ? { status: 302, headers: { location } }
      : { status: secondStatus, headers: {} };
  };
  const result = await retrieve(pageUrl, { allowedHosts }, { resolveHost, send });
  assert.equal(result.outcome, 'access-restricted');
  assert.deepEqual(hits, [['publisher.example', '8.8.8.8'], ['cdn.publisher.example', '1.1.1.1']]);
  location = 'https://www.allrecipes.com/recipe';
  assert.equal((await retrieve(pageUrl, { allowedHosts }, { resolveHost, send })).outcome, 'policy-blocked');
  assert.equal(hits.length, 3);
  location = 'https://unknown.test/recipe';
  await assert.rejects(retrieve(pageUrl, { allowedHosts }, { resolveHost, send }), /allowlisted/);
  await assert.rejects(retrieve(pageUrl, { allowedHosts }, { resolveHost: async () =>
    [{ address: '8.8.8.8' }, { address: '10.1.1.1' }], send }), /nonpublic/);
});

test('policy gate stops before contacting Allrecipes recipe endpoints', async () => {
  const stop = () => assert.fail('Unexpected network call');
  const value = await retrieve('https://www.allrecipes.com/a', { allowedHosts: new Set(['www.allrecipes.com']) },
    { resolveHost: stop, send: stop });
  assert.equal(value.outcome, 'policy-blocked');
});


test('accepts standalone structured JSON-LD and keeps exact text', () => {
  const source = '\r\n' + JSON.stringify({ '@graph': [node] }) + '\r\n';
  const extracted = extractJsonLd(source, { pageUrl });
  assert.deepEqual(extracted.recipe, node);
  assert.equal(extracted.scriptSource, source);
  assert.equal(normalizeRecipe(extracted).fields.originalSourceUrl.status, 'derived');
  assert.equal(extractJsonLd('{broken', { pageUrl }).status, 'missing');
});

test('standalone JSON-LD and HTML share candidate selection and normalization', () => {
  const data = { main: node, extra: { '@type': 'Recipe', name: 'Other' } };
  const options = { pageUrl };
  assert.deepEqual(normalizeRecipe(extractJsonLd(JSON.stringify(data), options)),
    normalizeRecipe(extractRecipe(script(data), options)));
});
