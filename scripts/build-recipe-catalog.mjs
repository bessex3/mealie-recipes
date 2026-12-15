import { publicExperience } from './public-experience.mjs';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { embeddedPhoto, photoIndex, photoPath, readRecipe, recipeFile, setRecipeImage } from '../photo-admin/recipe.mjs';
import { publicRecipeBase } from '../photo-admin/public-recipe-base.mjs';

const collections = new Map([
  ['blackstone', 'Blackstone'],
  ['cookies', 'Cookies']
]);
const icons = new Map([
  ['Dirty_Tacos_Blackstone_Mobile.html', '🌮'],
  ['Extra_Chewy_Chocolate_Chip_Cookies.html', '🍪'],
  ['Old_Fashioned_Possum_Pie.html', '🥧']
]);
const label = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
const key = value => label(value).toLowerCase();

function categories(recipe) {
  const primary = [recipe.recipeCategory].flat().map(label).filter(Boolean);
  const secondary = [recipe.keywords].flat().filter(value => typeof value === 'string')
    .flatMap(value => value.split(',')).map(value => collections.get(key(value))).filter(Boolean);
  const unique = new Map();
  for (const category of [...(primary.length ? primary : ['Other']), ...secondary]) {
    if (!unique.has(key(category))) unique.set(key(category), category);
  }
  return [...unique.values()];
}

function isDuplicate(left, right) {
  if ([left['@id'], left.url].some(value => value && [right['@id'], right.url].includes(value))) return true;
  const instructions = JSON.stringify(left.recipeInstructions);
  const ingredients = JSON.stringify(left.recipeIngredient);
  return Boolean(key(left.name) && key(left.name) === key(right.name) &&
    ((instructions && instructions !== '[]' && instructions === JSON.stringify(right.recipeInstructions)) ||
      (ingredients && ingredients !== '[]' && ingredients === JSON.stringify(right.recipeIngredient))));
}

export async function buildCatalog(root) {
  const files = (await readdir(root, { withFileTypes: true }))
    .filter(entry => entry.isFile() && /\.html$/i.test(entry.name)).map(entry => entry.name).sort();
  const photos = JSON.parse(await readFile(join(root, photoIndex), 'utf8'));
  const recipes = new Map();
  for (const file of files.filter(file => recipeFile.test(file))) {
    const html = await readFile(join(root, file), 'utf8');
    const data = readRecipe(html);
    if (!data) continue;
    recipes.set(file, { html, recipe: data.recipe });
  }
  const cards = [];
  for (const [file, { html, recipe }] of recipes) {
    const canonical = file.replace(/\s*\(\d+\)(?=\.html$)/i, '');
    if (canonical !== file && recipes.has(canonical) && isDuplicate(recipe, recipes.get(canonical).recipe)) {
      throw new Error(`Possible duplicate recipe: "${file}" and "${canonical}". Review both files before publishing.`);
    }
    const path = photos[file];
    const photo = typeof path === 'string' && photoPath.test(path) ? path : embeddedPhoto(html)?.[1];
    cards.push({
      file,
      name: label(recipe.name) || file.replace(/\.html$/i, '').replaceAll('_', ' '),
      description: label(recipe.description),
      categories: categories(recipe),
      ...(icons.has(file) && { icon: icons.get(file) }),
      ...(photo && { photo })
    });
  }
  cards.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.file.localeCompare(b.file, 'en'));
  return { files, catalog: { version: 1, recipes: cards } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const destination = process.argv[2] && resolve(process.argv[2]);
  if (!destination || destination === resolve(root)) throw new Error('Provide a separate, unused build output directory.');
  const base = publicRecipeBase(process.env.PUBLIC_RECIPE_BASE);
  const { files, catalog } = await buildCatalog(root);
  const managed = new Map(catalog.recipes.filter(card => photoPath.test(card.photo)).map(card => [card.file, card.photo]));
  await mkdir(destination);
  const recipeFiles = new Set(catalog.recipes.map(card => card.file));
  for (const file of files) {
    const html = await readFile(join(root, file), 'utf8');
    const photo = managed.get(file);
    const page = photo ? setRecipeImage(html, photo, base) : html;
    const recipe = recipeFiles.has(file);
    await writeFile(join(destination, file),
      recipe || ['index.html','about.html'].includes(file) ? publicExperience(page, { file, recipe }) : page);
  }
  await cp(join(root, 'assets'), join(destination, 'assets'), { recursive: true });
  await writeFile(join(destination, 'assets/public-recipe-config.js'),
    'window.essexPublicRecipeBase = ' + JSON.stringify(base) + ';\n');
  await writeFile(join(destination, 'assets/recipe-catalog.json'), JSON.stringify(catalog) + '\n');
  console.log(`Built catalog with ${catalog.recipes.length} recipes.`);
}
