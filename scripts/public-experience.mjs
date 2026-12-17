import { recipeHeaderMetadata } from './recipe-header-metadata.mjs';

const footer = `<footer class="essex-footer">
  <p class="essex-footer-brand">Essex House Recipes</p>
  <p class="essex-tagline">Family favorites. Shared traditions. Lasting memories.</p>
  <nav aria-label="Footer navigation"><a href="./">Home</a><a href="index.html#recipe-library">Recipes</a><a href="about.html">About</a></nav>
  <div class="essex-footer-bottom">
    <span>© <span data-essex-year>2026</span> Essex House Recipes</span>
    <span>Powered by EssexTech.dev</span>
    <details><summary>Admin</summary><div class="essex-admin-links">
      <a href="https://github.com/bessex3/mealie-recipes">Manage recipes on GitHub</a>
      <a data-essex-photo-admin hidden>Manage photos</a>
      <a href="https://mealie.wells.gg/">Open Mealie</a>
    </div></details>
  </div>
</footer>`;

const navigation = '<nav class="essex-header-nav" aria-label="Primary navigation"><a href="index.html#recipe-library">Recipes</a><a href="about.html">About</a></nav>';

function withRecipeHeader(html, file) {
  let heading;
  const withoutStyles = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  let content = withoutStyles.replace(/<header\b[^>]*>([\s\S]*?)<\/header>/i, (_, body) => {
    heading = body.replace(/<a href="\.\/">← Essex House Recipes<\/a>/, '')
      .replace(/<div style="max-width:740px;margin:auto">/, '<div>')
      .replace(/(<small[^>]*>)Essex House Recipes · /, '$1');
    return '';
  });
  if (!heading) {
    content = content.replace(/(<div class="eyebrow">[^<]*<\/div>\s*)?(<h1\b[^>]*>[\s\S]*?<\/h1>)(\s*<div class="meta">[\s\S]*?<\/div>)?/i,
      (_, eyebrow = '', title, metadata = '') => {
        heading = eyebrow.replace('Essex House Recipes · ', '') + title + metadata;
        return '';
      });
  }
  if (!heading || !/<h1\b/i.test(heading) || /<h1\b/i.test(content)) {
    throw new Error('Expected exactly one recipe title for the shared header in ' + file);
  }
  // Standard badges replace the old colored pills. Retain the cookie scoop
  // size, which is a portioning note rather than a recipe yield.
  heading=heading.replace(/<div class="meta">[\s\S]*?<\/div>/gi, block =>
    block.includes('3 tbsp portions') ? '<p>Approx. 3 tbsp portions</p>' : '');
  heading=heading.replace(/<div class="stats">(?:\s*<div class="stat">[^<]*<\/div>)*\s*<\/div>/gi,'');
  const metadata=recipeHeaderMetadata(html,file);
  const header = `<header class="essex-site-header essex-recipe-header"><div class="essex-recipe-inner">
    <div class="essex-header-top"><a class="essex-header-brand" href="./">Essex House Recipes</a>${navigation}</div>
    ${heading}
    ${metadata}
  </div></header>`;
  return content.replace(/<body\b[^>]*>/i, body => body + header)
    .replace(/<(figure|img)\b([^>]*?) style="(?:margin:1rem 0|display:block;width:100%;max-height:32rem;object-fit:contain;border-radius:12px)"/gi, '<$1$2');
}

export function publicExperience(html, { file, recipe }) {
  const filename = encodeURIComponent(file);
  const type = recipe ? 'recipe' : file === 'index.html' ? 'home' : 'about';
  const assets = '<link rel="stylesheet" href="assets/public-design.css">' + '<link rel="stylesheet" href="assets/public-experience.css">' +
    '<script src="assets/public-recipe-config.js" defer></script>' +
    '<script src="assets/photo-admin-config.js" defer></script>' +
    '<script src="assets/public-experience.js" defer></script>';
  const page = recipe ? withRecipeHeader(html, file) : file === 'index.html'
    ? html.replace(/<footer>.*?<\/footer>/s, '').replace('<h2>Recipe library</h2>', '<h2 id="recipe-library">Recipe library</h2>')
      .replace(/<script src="assets\/(?:photo-admin-config|public-recipe-config|recipe-catalog)\.js[^"]*" defer><\/script>/g, '')
      .replace('<!-- essex:primary-navigation -->', navigation)
    : html.replace('<!-- essex:primary-navigation -->', navigation);
  return page.replace(/<html\b/i, '<html data-essex-page="' + type + '"').replace(/<\/head>/i, assets + '</head>').replace(/<\/body>/i,
    (recipe ? `<div data-essex-recipe-file="${filename}" hidden></div>` : '') + footer + (file === 'index.html' ? '<script src="assets/recipe-catalog.js" defer></script>' : '') + '</body>');
}
