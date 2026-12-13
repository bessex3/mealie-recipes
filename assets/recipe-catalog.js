'use strict';

const publicBase = window.essexPublicRecipeBase;
const cacheKey = 'essex-house-recipe-catalog-v1';
const photoPath = /^assets\/recipe-photos\/[0-9a-f]{32}\.(?:jpg|webp)$/;
const embeddedPhoto = /^data:image\/(?:webp|jpeg|png);base64,[a-z0-9+/=]+$/i;
const $ = id => document.getElementById(id);
const categoryKey = category => category.trim().replace(/\s+/g, ' ').toLowerCase();
let recipes = [];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function validateCatalog(catalog) {
  if (catalog?.version !== 1 || !Array.isArray(catalog.recipes)) throw new Error('Invalid recipe catalog');
  const files = new Set();
  for (const recipe of catalog.recipes) {
    if (!recipe || typeof recipe.file !== 'string' ||
        !/^(?!index\.html$)[^/\\\x00-\x1f]+\.html$/i.test(recipe.file) || files.has(recipe.file) ||
        typeof recipe.name !== 'string' || typeof recipe.description !== 'string' ||
        !Array.isArray(recipe.categories) || !recipe.categories.length ||
        !recipe.categories.every(category => typeof category === 'string' && categoryKey(category))) {
      throw new Error('Invalid recipe entry');
    }
    files.add(recipe.file);
  }
  return catalog.recipes;
}

function setRecipes(entries) {
  recipes = entries;
  const selector = $('category');
  const selected = selector.value;
  const labels = new Map();
  for (const recipe of recipes) {
    for (const category of recipe.categories) {
      const key = categoryKey(category);
      if (!labels.has(key)) labels.set(key, category);
    }
  }
  const options = [...labels].sort((a, b) => a[1].localeCompare(b[1]));
  selector.replaceChildren(new Option('All categories', ''), ...options.map(([key, label]) => new Option(label, key)));
  selector.value = labels.has(selected) ? selected : '';
  render();
}

function cardFor(recipe) {
  const card = element('article', 'card');
  const icon = typeof recipe.icon === 'string' ? recipe.icon : '🍽️';
  const art = element('div', 'art', icon);
  art.setAttribute('aria-hidden', 'true');
  if (typeof recipe.photo === 'string' && (photoPath.test(recipe.photo) || embeddedPhoto.test(recipe.photo))) {
    const img = element('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.onerror = () => art.replaceChildren(icon);
    img.src = recipe.photo;
    art.replaceChildren(img);
  }

  const filename = encodeURIComponent(recipe.file);
  const url = publicBase ? new URL(filename, publicBase).href : null;
  const view = element('a', 'action primary', 'View recipe');
  view.href = filename;
  const copy = element('button', '', 'Copy Mealie URL');
  copy.type = 'button';
  copy.disabled = !url;
  if (!url) copy.title = 'Public recipe links are unavailable in this build.';
  copy.onclick = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = 'Copied!';
      setTimeout(() => { copy.textContent = 'Copy Mealie URL'; }, 1800);
    } catch {
      window.prompt('Copy this recipe URL:', url);
    }
  };

  const actions = element('div', 'actions');
  actions.append(view, copy);
  const content = element('div', 'content');
  content.append(
    element('div', 'tag', recipe.categories[0]),
    element('h3', '', recipe.name),
    element('p', 'desc', recipe.description || 'Open the recipe for ingredients and instructions.'),
    actions
  );
  card.append(art, content);
  return card;
}

function render() {
  const query = $('search').value.trim().toLowerCase();
  const category = $('category').value;
  const filtered = recipes.filter(recipe =>
    (!category || recipe.categories.some(label => categoryKey(label) === category)) &&
    [recipe.name, recipe.description, ...recipe.categories].join(' ').toLowerCase().includes(query));
  $('count').textContent = `${filtered.length} of ${recipes.length} recipes`;
  $('recipes').replaceChildren(...filtered.map(cardFor));
  if (!filtered.length) $('recipes').append(element('p', '', recipes.length
    ? 'No matching recipes. Try another search.'
    : 'The recipe catalog is empty.'));
}

async function loadCatalog() {
  let cached = false;
  try {
    const value = localStorage.getItem(cacheKey);
    if (value) {
      setRecipes(validateCatalog(JSON.parse(value)));
      cached = true;
    }
  } catch {
    // Storage may be unavailable. A fresh fetch still works.
  }
  $('status').textContent = cached ? 'Checking for recipe updates…' : 'Loading recipes…';
  try {
    const response = await fetch('assets/recipe-catalog.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Recipe catalog unavailable');
    const catalog = await response.json();
    setRecipes(validateCatalog(catalog));
    $('status').textContent = '';
    try {
      localStorage.setItem(cacheKey, JSON.stringify(catalog));
    } catch {
      // The current catalog is already rendered.
    }
  } catch {
    $('status').textContent = cached ? 'Showing the last saved catalog. Refresh to try again.' : 'Could not load recipes.';
    const retry = element('button', '', 'Retry');
    retry.type = 'button';
    retry.onclick = loadCatalog;
    $('status').append(' ', retry);
  }
}

$('search').oninput = render;
$('category').onchange = render;
if (window.essexPhotoAdmin) {
  const link = element('a', '', 'Manage photos');
  link.href = window.essexPhotoAdmin;
  document.querySelector('footer').append(' · ', link);
}
loadCatalog();
