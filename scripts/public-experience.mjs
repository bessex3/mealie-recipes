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

export function publicExperience(html, { file, recipe }) {
  const filename = encodeURIComponent(file);
  const type = recipe ? 'recipe' : file === 'index.html' ? 'home' : 'about';
  const assets = '<link rel="stylesheet" href="assets/public-design.css">' + '<link rel="stylesheet" href="assets/public-experience.css">' +
    '<script src="assets/public-recipe-config.js" defer></script>' +
    '<script src="assets/photo-admin-config.js" defer></script>' +
    '<script src="assets/public-experience.js" defer></script>';
  const page = file === 'index.html'
    ? html.replace(/<footer>.*?<\/footer>/s, '').replace('<h2>Recipe library</h2>', '<h2 id="recipe-library">Recipe library</h2>')
      .replace(/<script src="assets\/(?:photo-admin-config|public-recipe-config|recipe-catalog)\.js[^"]*" defer><\/script>/g, '')
    : html;
  return page.replace(/<html\b/i, '<html data-essex-page="' + type + '"').replace(/<\/head>/i, assets + '</head>').replace(/<\/body>/i,
    (recipe ? `<div data-essex-recipe-file="${filename}" hidden></div>` : '') + footer + (file === 'index.html' ? '<script src="assets/recipe-catalog.js" defer></script>' : '') + '</body>');
}
