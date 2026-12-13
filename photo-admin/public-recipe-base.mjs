export const legacyRecipeBase = 'https://bessex3.github.io/mealie-recipes/';
export const essexTechRecipeBase = 'https://recipes.essextech.dev/';

export function publicRecipeBase(value = '') {
  if (value === '' || value === legacyRecipeBase || value === essexTechRecipeBase) return value;
  throw new Error('PUBLIC_RECIPE_BASE must be empty or an approved Essex recipe website base.');
}
