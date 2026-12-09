import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { extractRecipe } from './extract.mjs';

const origin = 'https://mealie.wells.gg';
const recipeBase = 'https://bessex3.github.io/mealie-recipes/';
const clean = value => typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
const titleKey = value => clean(value).toLowerCase();
const slugKey = value => titleKey(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function canonical(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    url.hash = '';
    url.search = '';
    return url.href;
  } catch {
    return undefined;
  }
}

export function publishedRecipeUrl(value) {
  const url = canonical(value);
  if (!url || !url.startsWith(recipeBase) || !/^[\w-]+\.html$/.test(url.slice(recipeBase.length)) ||
      url.endsWith('/index.html')) throw new Error('Supply a published Essex House recipe HTML URL.');
  return url;
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function readJson(response, context) {
  try { return await response.json(); } catch { throw new ApiError(context + ' returned invalid JSON.', response.status); }
}

export function mealieClient({ token = process.env.MEALIE_API_TOKEN, fetcher = fetch } = {}) {
  if (!token?.trim()) throw new Error('MEALIE_API_TOKEN is not bound.');
  return async function request(path, body) {
    const url = new URL(path, origin);
    if (url.origin !== origin || url.username || url.password) throw new Error('Invalid Mealie destination.');
    let response;
    try {
      response = await fetcher(url, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error', signal: AbortSignal.timeout(30_000)
      });
    } catch {
      throw new ApiError('Mealie connection failed or timed out.');
    }
    if (!response.ok) {
      const html = response.headers.get('content-type')?.includes('text/html');
      if (response.status === 403 && html) {
        throw new ApiError('HTTP 403 HTML response before Mealie returned API data.', 403);
      }
      throw new ApiError('Mealie returned HTTP ' + response.status + '.', response.status);
    }
    if (body !== undefined && path === '/api/recipes/create/url' && response.status !== 201) {
      throw new ApiError('Mealie creation returned an unexpected status.', response.status);
    }
    return readJson(response, 'Mealie');
  };
}

function scope(user) {
  const result = {
    username: user?.username, group: user?.group, groupId: user?.groupId, groupSlug: user?.groupSlug,
    household: user?.household, householdId: user?.householdId, householdSlug: user?.householdSlug,
    admin: user?.admin
  };
  if (!result.username || !result.groupId || !result.householdId || !result.groupSlug) {
    throw new Error('Mealie did not identify the account, group and household.');
  }
  return result;
}

export async function findDuplicate(request, url, recipe) {
  const matches = [];
  const seen = new Set();
  for (let page = 1; page <= 500; page++) {
    const result = await request('/api/recipes?' + new URLSearchParams({ page, perPage: 100 }));
    if (!Array.isArray(result?.items) || typeof result.total_pages !== 'number' ||
        (result.page !== page && !(page === 1 && result.total_pages === 0))) throw new Error('Unexpected Mealie pagination; duplicate status unknown.');
    for (const item of result.items) {
      if (!item?.id || seen.has(item.id)) throw new Error('Mealie listing changed during duplicate check.');
      seen.add(item.id);
      const exact = canonical(item.orgURL) === url;
      if (exact || titleKey(item.name) === titleKey(recipe.name) || slugKey(item.slug) === slugKey(recipe.name)) {
        matches.push({ kind: exact ? 'source-url' : 'title-or-slug', id: item.id, slug: item.slug });
      }
    }
    if (page >= result.total_pages) return { scanned: seen.size, matches };
  }
  throw new Error('Mealie listing exceeds the duplicate check limit.');
}

function instructionTexts(items) {
  return (Array.isArray(items) ? items : [items]).flatMap(item =>
    item?.itemListElement ? instructionTexts(item.itemListElement) : clean(typeof item === 'string' ? item : item?.text) || []);
}

function verifyFields(expected, actual, stored) {
  const ingredients = stored
    ? (actual.recipeIngredient || []).map(item => clean(item.originalText || item.note || item.display))
    : (actual.recipeIngredient || []).map(clean);
  const steps = instructionTexts(actual.recipeInstructions);
  const yields = value => (Array.isArray(value) ? value : [value]).map(clean).filter(Boolean);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return {
    title: titleKey(actual.name) === titleKey(expected.name),
    ingredients: { match: same(expected.recipeIngredient.map(clean), ingredients), count: ingredients.length },
    instructions: { match: same(instructionTexts(expected.recipeInstructions), steps), count: steps.length },
    yield: yields(expected.recipeYield).length ? same(yields(expected.recipeYield), yields(actual.recipeYield)) : null,
    ...(stored && { ingredientsUnparsed: (actual.recipeIngredient || []).every(item => !item.food && !item.unit) })
  };
}

function checksPass(checks) {
  return Object.values(checks).every(check => check === null || (typeof check === 'object' ? check.match : check));
}

export async function preflight(input, { request = mealieClient(), fetcher = fetch } = {}) {
  const url = publishedRecipeUrl(input);
  const account = scope(await request('/api/users/self'));
  const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error('Published recipe returned HTTP ' + response.status + '.');
  const extracted = extractRecipe(await response.text(), { pageUrl: url });
  const recipe = extracted.recipe;
  if (extracted.status !== 'present' || !clean(recipe?.name) || !Array.isArray(recipe.recipeIngredient) ||
      !recipe.recipeIngredient.length || !instructionTexts(recipe.recipeInstructions).length) {
    throw new Error('Published recipe lacks a unique, complete Recipe record.');
  }
  const duplicates = await findDuplicate(request, url, recipe);
  const preview = await request('/api/recipes/test-scrape-url', { url, useOpenAI: false });
  if (!preview || typeof preview !== 'object' || !Array.isArray(preview.recipeIngredient)) {
    throw new Error('Mealie scrape preview did not return a recipe.');
  }
  const checks = verifyFields(recipe, preview, false);
  const approvalId = createHash('sha256').update(JSON.stringify({ url, account, recipe })).digest('hex');
  return { url, account, recipe, duplicates, checks, approvalId,
    ready: !duplicates.matches.length && checksPass(checks),
    preferences: { parseIngredients: false, includeTags: false, includeCategories: false } };
}

async function verifyStored(request, plan, slug) {
  if (typeof slug !== 'string' || !slug || /[/\\]/.test(slug)) throw new Error('Mealie did not return a valid recipe slug.');
  const record = await request('/api/recipes/' + encodeURIComponent(slug));
  const checks = { ...verifyFields(plan.recipe, record, true),
    sourceUrl: canonical(record.orgURL) === plan.url,
    group: record.groupId === plan.account.groupId, household: record.householdId === plan.account.householdId };
  return { slug, checks, verified: checksPass(checks),
    url: origin + '/g/' + encodeURIComponent(plan.account.groupSlug) + '/r/' + encodeURIComponent(slug) };
}

/** Future approval-gated entry point. Preflight CLI never calls this function. */
export async function createApprovedRecipe(input, approvalId, { request = mealieClient(), fetcher = fetch } = {}) {
  if (typeof approvalId !== 'string' || !/^[a-f0-9]{64}$/.test(approvalId)) throw new Error('A confirmed preflight approval ID is required.');
  const plan = await preflight(input, { request, fetcher });
  if (plan.approvalId !== approvalId) throw new Error('Source recipe or account changed since approval.');
  if (plan.duplicates.matches.length) return { outcome: 'duplicate', matches: plan.duplicates.matches };
  if (!plan.ready) throw new Error('Mealie preflight checks failed.');
  let slug;
  try {
    slug = await request('/api/recipes/create/url', {
      url: plan.url, includeTags: false, includeCategories: false
    });
  } catch (error) {
    if (error.status && error.status < 500 && ![408, 409, 429].includes(error.status)) throw error;
    const duplicates = await findDuplicate(request, plan.url, plan.recipe);
    const exact = duplicates.matches.filter(item => item.kind === 'source-url');
    if (exact.length === 1) return { outcome: 'reconciled', ...await verifyStored(request, plan, exact[0].slug) };
    return { outcome: 'creation-unconfirmed', matches: duplicates.matches };
  }
  return { outcome: 'created', ...await verifyStored(request, plan, slug) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , url] = process.argv;
    if (!url) throw new Error('Usage: node mealie.mjs <published-recipe-url>');
    const { recipe, ...report } = await preflight(url);
    console.log(JSON.stringify({ title: recipe.name, ...report }, null, 2));
    if (!report.ready) process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
