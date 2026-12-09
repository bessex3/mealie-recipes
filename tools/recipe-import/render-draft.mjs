import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { extractRecipe } from './extract.mjs';

const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const text = value => typeof value === 'string' && value.trim() ? value : undefined;
const strings = value => (Array.isArray(value) ? value : [value]).map(text).filter(Boolean);
const durationPattern = /^P(?=\d|T\d)(?:(\d+(?:[.,]\d+)?)W|(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?=\d)(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?))$/;
const durationUnits = ['week', 'year', 'month', 'day', 'hour', 'minute', 'second'];

function durationParts(value) {
  if (typeof value !== 'string') return undefined;
  const match = durationPattern.exec(value);
  if (!match) return undefined;
  const parts = durationUnits.flatMap((unit, index) => {
    const part = match[index + 1];
    return part === undefined ? [] : [{ unit, number: Number(part.replace(',', '.')) }];
  });
  if (parts.some(({ number }, index) => !Number.isFinite(number) ||
      (!Number.isInteger(number) && index < parts.length - 1))) return undefined;
  const nonzero = parts.filter(({ number }) => number !== 0);
  return nonzero.length ? nonzero : parts.slice(-1);
}

const unitLabel = (unit, number) => number === 1 ? unit : unit + 's';

export function formatDuration(value) {
  if (value == null) return undefined;
  const parts = durationParts(value);
  if (!parts) throw new Error('A visible time must be an ISO 8601 duration.');
  return parts.map(({ unit, number }) => number + ' ' + unitLabel(unit, number)).join(' ');
}

function formatBakingTime(value) {
  if (!Array.isArray(value)) return formatDuration(value);
  if (value.length !== 2 || value.some(item => !durationParts(item))) {
    throw new Error('A baking time range requires two ISO 8601 durations.');
  }
  const [start, end] = value.map(durationParts);
  if (start.length === 1 && end.length === 1 && start[0].unit === end[0].unit) {
    return start[0].number + '–' + end[0].number + ' ' + unitLabel(end[0].unit, end[0].number);
  }
  return value.map(formatDuration).join(' to ');
}

function httpsUrl(value) {
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return parsed.href;
  } catch {}
}

function steps(value, depth = 0) {
  if (!Array.isArray(value) || depth > 12) throw new Error('Invalid or excessively nested recipe instructions.');
  return value.map(item => {
    if (item?.steps?.length) return { '@type': 'HowToSection',
      ...(text(item.name) && { name: item.name }), itemListElement: steps(item.steps, depth + 1) };
    if (!text(item?.text)) throw new Error('A recipe instruction is missing text.');
    return { '@type': 'HowToStep', ...(text(item.name) && { name: item.name }), text: item.text };
  });
}

export function recipeSchema(draft) {
  if (!text(draft.title) || !Array.isArray(draft.ingredients) ||
      !draft.ingredients.length || draft.ingredients.some(item => !text(item)) || !draft.instructions?.length) {
    throw new Error('Draft requires a title, ingredients, and complete instruction text.');
  }
  const recipe = { '@context': 'https://schema.org', '@type': 'Recipe', name: draft.title,
    recipeIngredient: draft.ingredients, recipeInstructions: steps(draft.instructions) };
  if (text(draft.description)) recipe.description = draft.description;
  const authors = strings(draft.author).map(name => ({ '@type': 'Person', name }));
  if (authors.length) recipe.author = authors.length === 1 ? authors[0] : authors;
  const source = httpsUrl(draft.originalSourceUrl);
  if (source) recipe.isBasedOn = source;
  if (/^\d{4}-\d{2}-\d{2}(?:T[^\s]+)?$/.test(draft.publicationDate || '') &&
      Number.isFinite(Date.parse(draft.publicationDate))) recipe.datePublished = draft.publicationDate;
  for (const [key, value] of Object.entries({
    prepTime: draft.preparationTime, cookTime: draft.cookingTime, totalTime: draft.totalTime
  })) {
    if (value != null && !durationParts(value)) throw new Error(key + ' must be an ISO 8601 duration.');
    if (value != null) recipe[key] = value;
  }
  for (const [key, value] of Object.entries({
    recipeCategory: draft.categories, recipeCuisine: draft.cuisine, keywords: draft.keywords
  })) {
    const items = strings(value);
    if (items.length) recipe[key] = key === 'keywords' ? items.join(', ') : items.length === 1 ? items[0] : items;
  }
  const servings = (Array.isArray(draft.servings) ? draft.servings : [draft.servings])
    .filter(item => text(item) || (Number.isFinite(item) && item > 0)).map(String);
  if (servings.length) recipe.recipeYield = servings.length === 1 ? servings[0] : servings;
  if (draft.nutrition && !Array.isArray(draft.nutrition) && typeof draft.nutrition === 'object') {
    const nutrients = Object.fromEntries(Object.entries(draft.nutrition)
      .filter(([key, value]) => /^[a-zA-Z]+$/.test(key) && key !== 'constructor' &&
        (text(value) || Number.isFinite(value))));
    if (Object.keys(nutrients).length) recipe.nutrition = { '@type': 'NutritionInformation', ...nutrients };
  }
  return recipe;
}

function checklist(values) {
  return '<ul>' + values.map(value => '<li><label><input type="checkbox"> <span>' +
    escape(value) + '</span></label></li>').join('') + '</ul>';
}

function instructionList(items) {
  return '<ol>' + items.map(step => step['@type'] === 'HowToSection'
    ? '<li>' + (step.name ? '<h3>' + escape(step.name) + '</h3>' : '') + instructionList(step.itemListElement) + '</li>'
    : '<li><label><input type="checkbox"> <span>' +
      (step.name ? '<strong>' + escape(step.name) + '</strong> ' : '') + escape(step.text) + '</span></label></li>').join('') + '</ol>';
}

export function renderDraft(draft) {
  const recipe = recipeSchema(draft);
  const evidence = (Array.isArray(draft.sources) ? draft.sources : [])
    .filter(item => item && httpsUrl(item.url)).map(item =>
      '<li><a href="' + escape(httpsUrl(item.url)) + '">' + escape(item.label || item.url) + '</a></li>');
  const checks = [...strings(draft.missing).map(line => 'Missing: ' + line),
    ...strings(draft.estimates).map(line => 'Estimated or approximate: ' + line),
    ...strings(draft.differences).map(line => 'Video and written source differ: ' + line)];
  for (const [name, value] of Object.entries({
    'Preparation time': recipe.prepTime, 'Cooking time': recipe.cookTime, 'Total time': recipe.totalTime,
    Servings: recipe.recipeYield
  })) { if (!value && !strings(draft.missing).includes(name)) checks.push('Missing: ' + name); }
  const meta = Object.entries({ Author: strings(draft.author).join(', '),
    'Prep time': formatDuration(recipe.prepTime), 'Active time': formatDuration(draft.activeTime),
    'Cook time': formatDuration(recipe.cookTime), 'Baking time': formatBakingTime(draft.bakingTime),
    'Total time': formatDuration(recipe.totalTime), Servings: recipe.recipeYield,
    Category: recipe.recipeCategory, Cuisine: recipe.recipeCuisine })
    .filter(([, value]) => value).map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + escape(value) + '</dd></div>').join('');
  const nutrition = Object.entries(recipe.nutrition || {}).filter(([key]) => !key.startsWith('@'))
    .map(([key, value]) => '<div><dt>' + escape(key.replace(/[A-Z]/g, ch => ' ' + ch.toLowerCase())) + '</dt><dd>' + escape(value) + '</dd></div>').join('');
  const json = JSON.stringify(recipe).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(recipe.name)} | Essex House Recipes</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f5ef;color:#292e29;font:1rem/1.55 system-ui,sans-serif}
header{background:#263d35;color:white;padding:2rem 1rem}header div,main{max-width:45rem;margin:auto}
h1,h2,h3{font-family:Georgia,serif}h1{font-size:clamp(2rem,7vw,3rem);line-height:1.15}
main{padding:1rem}section{margin:1rem 0;background:white;padding:1rem;border-radius:.75rem;border:1px solid #dfddcf}
ul,ol{padding-left:1.5rem}li{margin:.3rem 0}label{display:flex;align-items:baseline;gap:.65rem;min-height:2.75rem}
input{accent-color:#263d35;flex:none}dd{margin:0}dt{font-weight:650}dl{display:flex;gap:1rem;flex-wrap:wrap}
a{color:#263d35;overflow-wrap:anywhere}small{display:block;color:#e3cfab}ul.checklist{list-style:none}
li:has(> label > input:checked) span{text-decoration:line-through}
</style><script type="application/ld+json">${json}</script></head>
<body><header><div><small>Essex House Recipes · Review draft</small><h1>${escape(recipe.name)}</h1>
${recipe.description ? '<p>' + escape(recipe.description) + '</p>' : ''}</div></header>
<main>${meta ? '<dl>' + meta + '</dl>' : ''}
<section><h2>Ingredients</h2>${checklist(recipe.recipeIngredient)}</section>
<section><h2>Instructions</h2>${instructionList(recipe.recipeInstructions)}</section>
${nutrition ? '<section><h2>Nutrition</h2><dl>' + nutrition + '</dl></section>' : ''}
<section><h2>Recipe Notes</h2>${strings(draft.notes).map(note => '<p>' + escape(note) + '</p>').join('')}
${evidence.length ? '<ul>' + evidence.join('') + '</ul>' : ''}
${checks.length ? '<ul>' + checks.map(check => '<li>' + escape(check) + '</li>').join('') + '</ul>' : ''}</section>
</main></body></html>\n`;
}

export function validateDraftHtml(html, draft) {
  const extraction = extractRecipe(html);
  const expected = recipeSchema(draft);
  if (extraction.status !== 'present' || extraction.candidates.length !== 1 ||
      JSON.stringify(extraction.recipe) !== JSON.stringify(expected)) throw new Error('Generated Recipe JSON-LD failed round-trip validation.');
  return { status: 'valid', ingredients: expected.recipeIngredient.length, author: Boolean(expected.author),
    nutrition: Boolean(expected.nutrition), mealieImport: 'not-run' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , input, output] = process.argv;
    if (!input || !output) throw new Error('Usage: node render-draft.mjs <draft.json> <new-output.html>');
    const draft = JSON.parse(await readFile(input, 'utf8'));
    const html = renderDraft(draft);
    const result = validateDraftHtml(html, draft);
    await writeFile(output, html, { mode: 0o600, flag: 'wx' });
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
