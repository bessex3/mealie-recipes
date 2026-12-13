import { legacyRecipeBase, publicRecipeBase } from './public-recipe-base.mjs';
export const photoIndex = 'assets/recipe-photos/index.json';
export const photoPath = /^assets\/recipe-photos\/[0-9a-f]{32}\.(?:jpg|webp)$/;
export const recipeFile = /^(?!index\.html$)[^/\\\x00-\x1f]+\.html$/i;

const jsonLd = /(<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script\s*>)/gi;
const photoSlot = /<!-- recipe-photo:start -->[\s\S]*?<!-- recipe-photo:end -->/;

export function findRecipe(value) {
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const recipe = findRecipe(item);
      if (recipe) return recipe;
    }
    return null;
  }
  if ([value['@type']].flat().includes('Recipe')) return value;
  return findRecipe(value['@graph']);
}

export function readRecipe(html) {
  for (const match of html.matchAll(jsonLd)) {
    try {
      const document = JSON.parse(match[2]);
      const recipe = findRecipe(document);
      if (recipe) return { match, document, recipe };
    } catch {
      // Other JSON-LD blocks may still contain a valid Recipe.
    }
  }
  return null;
}

export function setRecipeImage(html, path, base) {
  const data = readRecipe(html);
  if (!data || (path && !photoPath.test(path))) throw new Error('Invalid recipe or photo path');
  const trustedBase = publicRecipeBase(base);
  const { match, document, recipe } = data;
  if (path) recipe.image = trustedBase ? new URL(path, trustedBase).href : path;
  else delete recipe.image;
  const json = JSON.stringify(document).replaceAll('<', '\\u003c');
  return html.slice(0, match.index) + match[1] + json + match[3] +
    html.slice(match.index + match[0].length);
}

export function editRecipe(html, path, base = legacyRecipeBase) {
  html = setRecipeImage(html, path, base);
  const figure = path
    ? '<figure style="margin:1rem 0"><img src="' + path +
      '" alt="Recipe photograph" decoding="async" style="display:block;width:100%;max-height:32rem;object-fit:contain;border-radius:12px"></figure>'
    : '';
  const slot = '<!-- recipe-photo:start -->' + figure + '<!-- recipe-photo:end -->';
  if (photoSlot.test(html)) return html.replace(photoSlot, () => slot);
  if (!/<main\b[^>]*>/i.test(html)) throw new Error('Recipe is missing a main element');
  return html.replace(/<main\b[^>]*>/i, tag => tag + slot);
}

export function embeddedPhoto(html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1] || '';
  return main.match(/<img\b[^>]*?\bsrc\s*=\s*["'](data:image\/(?:webp|jpeg|png);base64,[a-z0-9+/=]+)["'][^>]*>/i);
}
