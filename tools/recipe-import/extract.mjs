import { parse } from 'parse5';

const schemaType = (node, name) => [node?.['@type']].flat().some(type =>
  type === name || type === 'https://schema.org/' + name || type === 'http://schema.org/' + name);
const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;
const list = value => value == null ? [] : Array.isArray(value) ? value : [value];
const text = value => typeof value === 'string' && value.trim() ? value : undefined;

function url(value, base) {
  if (!text(value)) return undefined;
  try {
    const parsed = new URL(value, base);
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password
      ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function pageKey(value, base) {
  return url(value, base)?.split('#')[0].replace(/\/$/, '');
}

function* walk(roots, children) {
  const stack = [...roots].reverse();
  let count = 0;
  while (stack.length) {
    if (++count > 300_000) throw new Error('Document contains too many nodes');
    const value = stack.pop();
    if (!value || typeof value !== 'object') continue;
    yield value;
    const descendants = children(value);
    for (let i = descendants.length - 1; i >= 0; i--) stack.push(descendants[i]);
  }
}

/**
 * Read external HTML as data. The return value includes exact source script text,
 * the selected original Recipe object, candidate diagnostics and local ID references.
 */
export function extractRecipe(html, { pageUrl } = {}) {
  const scripts = [];
  const diagnostics = [];
  let canonicalUrl;
  for (const node of walk([parse(html, { sourceCodeLocationInfo: true })], node => node.childNodes || [])) {
    const attrs = Object.fromEntries((node.attrs || []).map(({ name, value }) => [name, value]));
    if (node.tagName === 'link' && attrs.rel?.toLowerCase().split(/\s+/).includes('canonical')) {
      canonicalUrl ??= url(attrs.href, pageUrl);
    }
    if (node.tagName !== 'script' || attrs.type?.trim().toLowerCase() !== 'application/ld+json') continue;
    // parse5 normalizes CRLF in text nodes. Slice original input to preserve it.
    const source = node.sourceCodeLocation;
    const script = source?.startTag && source?.endTag
      ? html.slice(source.startTag.endOffset, source.endTag.startOffset)
      : node.childNodes.map(child => child.value || '').join('');
    try {
      scripts.push({ source: script, document: JSON.parse(script) });
    } catch {
      diagnostics.push('Skipped an invalid JSON-LD script.');
    }
  }
  return selectRecipe(scripts, diagnostics, pageUrl, canonicalUrl);
}

/** Extract from an authorized standalone JSON-LD document without HTML wrapping. */
export function extractJsonLd(source, { pageUrl } = {}) {
  try {
    const document = JSON.parse(source);
    return selectRecipe([{ source, document }], [], pageUrl);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return selectRecipe([], ['Invalid standalone JSON-LD document.'], pageUrl);
  }
}

function selectRecipe(scripts, diagnostics, pageUrl, canonicalUrl) {
  const base = canonicalUrl || pageUrl;
  const identify = id => url(id, base) || text(id);
  const ids = new Map();
  const candidates = [];
  const mainEntities = new Set();
  for (const { document, source } of scripts) {
    for (const node of walk([document], Object.values)) {
      const id = identify(own(node, '@id'));
      if (id && Object.keys(node).some(key => key !== '@id' && key !== '@context')) {
        const sameId = ids.get(id) || [];
        if (!sameId.some(other => JSON.stringify(other) === JSON.stringify(node))) sameId.push(node);
        ids.set(id, sameId);
      }
      if (schemaType(node, 'Recipe') && !candidates.some(candidate => JSON.stringify(candidate.recipe) === JSON.stringify(node))) {
        candidates.push({ recipe: node, scriptSource: source });
      }
      if (schemaType(node, 'WebPage') || schemaType(node, 'ItemPage') || schemaType(node, 'Article')) {
        const entity = own(node, 'mainEntity');
        for (const item of list(entity)) {
          if (item && typeof item === 'object') mainEntities.add(item);
          const reference = identify(typeof item === 'string' ? item : item?.['@id']);
          if (reference) mainEntities.add(reference);
        }
      }
    }
  }
  const pageKeys = new Set([canonicalUrl, pageUrl].map(value => pageKey(value, base)).filter(Boolean));
  const scored = candidates.map(candidate => {
    const recipe = candidate.recipe;
    const parent = recipe.mainEntityOfPage;
    const linked = mainEntities.has(recipe) || mainEntities.has(identify(recipe['@id']));
    const matching = [recipe.url, typeof parent === 'string' ? parent : parent?.['@id']]
      .some(value => pageKeys.has(pageKey(value, base)));
    return { candidate, score: linked ? 2 : matching ? 1 : 0 };
  }).sort((a, b) => b.score - a.score);
  const selected = scored.length && (scored.length === 1 || scored[0].score > scored[1].score)
    ? scored[0].candidate : undefined;
  const status = selected ? 'present' : candidates.length ? 'ambiguous' : 'missing';
  return { status, recipe: selected?.recipe, scriptSource: selected?.scriptSource, candidates,
    scripts, diagnostics, canonicalUrl, pageUrl, ids, identify };
}

export const fieldNames = [
  'title', 'description', 'author', 'originalSourceUrl', 'publicationDate', 'preparationTime',
  'cookingTime', 'totalTime', 'servings', 'ingredients', 'instructions', 'categories', 'cuisine',
  'keywords', 'nutrition', 'originalPhotoUrls', 'imageAttribution', 'imageLicensing'
];

/**
 * Map publisher fields without modifying the extracted object. Reports each field as
 * present, missing, derived or ambiguous. No network or filesystem access.
 */
export function normalizeRecipe(extraction) {
  const { recipe, pageUrl, canonicalUrl, ids, identify } = extraction;
  const normalized = {};
  const fields = {};
  const references = new Set();
  const notes = new Set();
  let uncertain = false;
  const base = canonicalUrl || pageUrl;
  function resolve(value) {
    if (!value || typeof value !== 'object' || !value['@id']) return value;
    const matches = ids.get(identify(value['@id'])) || [];
    const partial = Object.keys(value).every(key => key === '@id' || key === '@type');
    const other = matches.filter(node => node !== value);
    if (partial && other.length === 1) {
      references.add(other[0]);
      return other[0];
    }
    if (partial && other.length > 1) {
      uncertain = true;
      notes.add('Conflicting JSON-LD nodes for a local reference.');
    } else if (partial && !other.length) {
      uncertain = true;
      notes.add('Unresolved JSON-LD reference.');
    }
    return value;
  }
  function field(name, source, read, derived = false) {
    uncertain = false;
    notes.clear();
    const value = read();
    const hasValue = value !== undefined && (!Array.isArray(value) || value.length > 0);
    fields[name] = { status: uncertain ? 'ambiguous' : hasValue ? (derived ? 'derived' : 'present') : 'missing',
      ...(source && { source }), ...(notes.size && { notes: [...notes] }) };
    if (hasValue) normalized[name] = value;
  }
  function stringList(value) {
    return list(value).map(text).filter(Boolean);
  }
  function instruction(value, depth = 0) {
    if (depth > 40) {
      uncertain = true;
      notes.add('Instruction nesting exceeds the normalization limit.');
      return undefined;
    }
    const node = resolve(value);
    if (text(node)) return { text: node };
    if (!node || typeof node !== 'object') return undefined;
    const name = text(node.name);
    const body = text(node.text);
    const steps = list(node.itemListElement ?? node.steps ?? node.item).map(item => instruction(item, depth + 1)).filter(Boolean);
    if (!name && !body && !steps.length) return undefined;
    return { ...(name && { name }), ...(body && { text: body }), ...(steps.length && { steps }) };
  }
  if (!recipe) {
    return { normalized, references: [], fields: Object.fromEntries(fieldNames.map(name =>
      [name, { status: extraction.status, notes: ['No unique Recipe node was selected.'] }])) };
  }

  for (const [name, key] of Object.entries({ title: 'name', description: 'description', publicationDate: 'datePublished',
    preparationTime: 'prepTime', cookingTime: 'cookTime', totalTime: 'totalTime' })) {
    field(name, key, () => text(own(recipe, key)));
  }
  field('author', 'author', () => list(recipe.author).map(resolve).map(value => text(value) || text(value?.name)).filter(Boolean));
  const source = url(recipe.url, base);
  field('originalSourceUrl', source ? 'url' : canonicalUrl ? 'HTML canonical link' : 'final response URL',
    () => source || canonicalUrl || url(pageUrl, base), !source);
  field('servings', 'recipeYield', () => list(recipe.recipeYield).filter(value => text(value) || typeof value === 'number'));
  field('ingredients', 'recipeIngredient', () => stringList(recipe.recipeIngredient));
  field('instructions', 'recipeInstructions', () => list(recipe.recipeInstructions).map(item => instruction(item)).filter(Boolean));
  field('categories', 'recipeCategory', () => stringList(recipe.recipeCategory));
  field('cuisine', 'recipeCuisine', () => stringList(recipe.recipeCuisine));
  field('keywords', 'keywords', () => stringList(recipe.keywords).flatMap(value => value.split(',').map(part => part.trim()).filter(Boolean)));
  field('nutrition', 'nutrition', () => {
    const values = list(recipe.nutrition).map(resolve).filter(value =>
      value && typeof value === 'object' && Object.keys(value).some(key => !key.startsWith('@')));
    return values.length === 1 ? values[0] : values.length ? values : undefined;
  });
  function images() { return list(recipe.image).map(resolve); }
  field('originalPhotoUrls', 'image', () => [...new Set(images().flatMap(image =>
    typeof image === 'string' ? [image] : [...list(image?.contentUrl), ...list(image?.url), ...list(image?.thumbnailUrl)])
    .map(value => url(value, base)).filter(Boolean))]);
  field('imageAttribution', 'image creditText, creator, copyrightNotice, copyrightHolder', () =>
    images().flatMap((image, imageIndex) => {
      const metadata = {};
      for (const key of ['creditText', 'creator', 'copyrightNotice', 'copyrightHolder']) {
        if (image?.[key] != null) {
          metadata[key] = Array.isArray(image[key]) ? image[key].map(resolve) : resolve(image[key]);
        }
      }
      return Object.keys(metadata).length ? [{ imageIndex, ...metadata }] : [];
    }));
  field('imageLicensing', 'image license, acquireLicensePage', () => images().flatMap((image, imageIndex) => {
    const { license, acquireLicensePage } = image || {};
    return license != null || acquireLicensePage != null ? [{ imageIndex,
      ...(license != null && { license }), ...(acquireLicensePage != null && { acquireLicensePage }) }] : [];
  }));
  return { normalized, fields, references: [...references] };
}
