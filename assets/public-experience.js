'use strict';

(() => {
  const allowedBases = new Set([
    'https://bessex3.github.io/mealie-recipes/',
    'https://recipes.essextech.dev/'
  ]);
  const create = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const publicUrl = filename => {
    const base = window.essexPublicRecipeBase;
    if (!allowedBases.has(base)) return null;
    let decoded;
    try { decoded = decodeURIComponent(filename); } catch { return null; }
    if (!/^[^/\\\x00-\x1f]+\.html$/i.test(decoded)) return null;
    return new URL(encodeURIComponent(decoded), base).href;
  };
  const status = create('p', '', 'essex-visually-hidden');
  status.setAttribute('role', 'status');
  document.body.append(status);
  const iconPaths = {
    share: 'M12 15V3m-4 4 4-4 4 4M7 10H5v11h14V10h-2',
    print: 'M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM17 11h1',
    copy: 'M9 8h11v13H9zM15 8V3H4v13h5'
  };
  function button(label, icon, action) {
    const control = create('button', '', 'essex-action');
    control.type = 'button';
    if (icon) {
      const namespace = 'http://www.w3.org/2000/svg';
      const glyph = document.createElementNS(namespace, 'svg');
      glyph.setAttribute('aria-hidden', 'true');
      glyph.setAttribute('viewBox', '0 0 24 24');
      const line = document.createElementNS(namespace, 'path');
      line.setAttribute('d', iconPaths[icon]);
      glyph.append(line);
      control.append(glyph);
    }
    control.append(document.createTextNode(label));
    control.addEventListener('click', action);
    return control;
  }
  function modal(title) {
    const dialog = create('dialog', '', 'essex-dialog');
    const heading = create('h2', title);
    heading.id = 'essex-dialog-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.append(heading);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once:true });
    return dialog;
  }
  async function copyLink(url, trigger) {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Recipe link copied.';
      const feedback = create('span', 'Copied', 'essex-copy-feedback');
      trigger.after(feedback);
      setTimeout(() => { feedback.remove(); status.textContent = ''; }, 1800);
    } catch {
      const dialog = modal('Copy recipe link');
      const input = create('input');
      input.readOnly = true;
      input.value = url;
      input.setAttribute('aria-label', 'Permanent recipe link');
      dialog.append(create('p', 'Select and copy this permanent recipe link.'), input,
        button('Done', '', () => dialog.close()));
      dialog.showModal();
      input.select();
    }
  }
  function copyButton(filename) {
    const url = publicUrl(filename);
    return url && button('Copy Link', '', event => copyLink(url, event.currentTarget));
  }
  window.essexPublicRecipe = { copyButton };

  document.querySelector('[data-essex-year]').textContent = String(new Date().getFullYear());
  const photoAdmin = document.querySelector('[data-essex-photo-admin]');
  if (window.essexPhotoAdmin && photoAdmin) {
    photoAdmin.href = window.essexPhotoAdmin;
    photoAdmin.hidden = false;
  }
  // Decorate the authored steps in place so checklist controls and legacy reset
  // handlers keep their original nodes. The separate print layout uses JSON-LD.
  function decorateInstructions() {
    const heading = [...document.querySelectorAll('main h2')]
      .find(node => /^(instructions|cooking steps)$/i.test(node.textContent.trim()));
    if (!heading) return;
    function decorateList(list) {
      list.classList.add('essex-instruction-list');
      list.setAttribute('role', 'list');
      for (const item of list.children) {
        if (!item.matches('li')) continue;
        const sublists = [...item.children].filter(node => node.matches('ol'));
        if (sublists.length) {
          item.classList.add('essex-instruction-group');
          sublists.forEach(decorateList);
        } else {
          decorateStep(item);
        }
      }
    }
    let number = 0;
    function decorateStep(step) {
      step.classList.add('essex-instruction-card');
      const oldNumber = step.querySelector(':scope > .number');
      if (oldNumber) oldNumber.hidden = true;
      step.prepend(create('span', 'Step ' + ++number, 'essex-instruction-number'));
    }
    for (let node = heading.nextElementSibling; node; node = node.nextElementSibling) {
      if (node.matches('h2, section:not(.step), aside, footer')) break;
      if (node.matches('ol')) decorateList(node);
      if (node.matches('.step')) decorateStep(node);
    }
  }

  function ingredientChecklist(heading, file) {
    if (!heading) return;
    const main=heading.closest('main');
    const instructions=[...main.querySelectorAll('h2')].find(node=>/^(instructions|cooking steps)$/i.test(node.textContent.trim()));
    if (!instructions) return;
    const follows=Node.DOCUMENT_POSITION_FOLLOWING;
    const checkboxes=[...main.querySelectorAll('input[type="checkbox"]')];
    const boxes=checkboxes.filter(box=>
      heading.compareDocumentPosition(box)&follows && box.compareDocumentPosition(instructions)&follows);
    if (!boxes.length) return;
    const key='essex:ingredients:v1:'+file;
    // Include each label so an updated ingredient list cannot inherit an old check by position.
    const entries=boxes.map((box,index)=>index+':'+(box.labels[0]?.textContent.trim()??''));
    for (const box of boxes) box.labels[0]?.classList.add('essex-ingredient-label');
    function restore() {
      try {
        const saved=JSON.parse(localStorage.getItem(key)??'[]');
        boxes.forEach((box,index)=>{box.checked=Array.isArray(saved) && saved.includes(entries[index]);});
      } catch { /* Native checkboxes work with storage disabled. */ }
    }
    function save() {
      try {
        const selected=entries.filter((_,index)=>boxes[index].checked);
        if (selected.length) localStorage.setItem(key,JSON.stringify(selected));
        else localStorage.removeItem(key);
      } catch { /* No persistence when storage is unavailable. */ }
    }
    boxes.forEach(box=>box.addEventListener('change',save));
    restore();
    window.addEventListener('pageshow',restore);
    window.addEventListener('storage',event=>{if (event.key===key || event.key===null) restore();});
    const controls=create('div','','essex-ingredient-controls');
    controls.append(button('Clear All','',()=>{
      boxes.forEach(box=>{box.checked=false;});
      save();
      status.textContent='Ingredient selections cleared.';
    }));
    heading.after(controls);
    // The legacy reset still clears instruction ticks where available.
    for (const reset of main.querySelectorAll('button[onclick*="checked=false"]')) {
      if (boxes.length===checkboxes.length) reset.hidden=true;
      else reset.addEventListener('click',save);
    }
  }

  const marker = document.querySelector('[data-essex-recipe-file]');
  if (!marker) return;
  decorateInstructions();
  let recipe;
  let presentation;
  try { recipe = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); }
  catch { return; }
  try { presentation = JSON.parse(document.querySelector('#essex-recipe-presentation')?.textContent ?? '{}'); }
  catch { presentation = {}; }

  const field = (value, limit = 200) => typeof value === 'string' && value.trim().length <= limit ? value.trim() : '';
  const title = field(recipe.name) || document.querySelector('h1').textContent.trim();
  const subtitle = field(presentation?.subtitle);
  const family = presentation?.kind === 'family';
  const storyText = family && field(presentation.story, 12000);
  const contributor = family && field(presentation.contributor);
  const storyHeading = field(presentation?.storyHeading) || 'Family story';
  const url = publicUrl(marker.dataset.essexRecipeFile);
  const heading = document.querySelector('h1');
  const ingredients = [...document.querySelectorAll('h2')].find(node => node.textContent.trim() === 'Ingredients');
  ingredientChecklist(ingredients,marker.dataset.essexRecipeFile);
  const section = ingredients?.parentElement;
  const anchor = section?.matches('section, .toolbar') ? section : ingredients;
  if (subtitle) heading.after(create('p', subtitle, 'essex-subtitle'));
  const bar = create('div', '', 'essex-recipe-actions');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Recipe actions');
  if (url) bar.append(button('Share', 'share', async event => {
    const trigger = event.currentTarget;
    const data = {title,url};
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        return;
      }
    } catch (error) { if (error.name === 'AbortError') return; }
    await copyLink(url,trigger);
  }));
  bar.append(button('Print', 'print', openPrint));
  if (url) bar.append(button('Copy Link', 'copy', event => copyLink(url,event.currentTarget)));
  if (anchor) anchor.before(bar);
  else heading.parentElement.append(bar);

  if (contributor) bar.after(create('p','Contributed by '+contributor,'essex-contributor'));
  if (storyText) {
    const story = create('section','','essex-story');
    story.append(create('h2',storyHeading),...storyText.split(/\n\s*\n/).map(text => create('p',text)));
    bar.after(story);
  }
  const notes = ['notes','tips','history'].flatMap(key => {
    const text = presentation?.kind === 'personal' && field(presentation[key], 4000);
    return text ? [[{notes:'Personal notes',tips:'Cooking tips',history:'Recipe history'}[key],text]] : [];
  });
  for (const [label, text] of notes) {
    const section = create('section','','essex-story');
    section.append(create('h2',label),create('p',text));
    bar.before(section);
  }

  const image = document.querySelector('main figure img, main img, header figure img');
  const plainText = value => {
    const template = document.createElement('template');
    template.innerHTML = String(value ?? '');
    return template.content.textContent.trim();
  };
  const authors = [recipe.author].flat().map(author => field(typeof author === 'string' ? author : author?.name)).filter(Boolean);
  function steps(items, list) {
    for (const item of [items].flat()) {
      if (item?.itemListElement) {
        if (item.name) list.append(create('li',plainText(item.name),'essex-print-step-heading'));
        steps(item.itemListElement,list);
      } else {
        const text = plainText(typeof item === 'string' ? item : item?.text || item?.name);
        if (text) list.append(create('li',text));
      }
    }
  }
  function printPage(options) {
    const page = create('article','','essex-print-page');
    page.append(create('p','Essex House Recipes','essex-print-brand'),create('h1',title));
    if (subtitle) page.append(create('p',subtitle,'essex-subtitle'));
    if (contributor) page.append(create('p','Contributed by '+contributor));
    if (authors.length) page.append(create('p','Recipe by '+authors.join(', ')));
    const times = ['recipeYield','prepTime','cookTime','totalTime'].flatMap(key => {
      const raw = [recipe[key]].flat().filter(value => typeof value === 'string' || typeof value === 'number');
      if (!raw.length) return [];
      const [label] = {recipeYield:['Yield'],prepTime:['Prep'],cookTime:['Cook'],totalTime:['Total']}[key];
      const formatted = raw.map(value => String(value).replace(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/, (_,h,m,s) =>
        [[h,'hr'],[m,'min'],[s,'sec']].filter(([n])=>n).map(([n,unit])=>n+' '+unit).join(' ')));
      return [label+' · '+formatted.join(', ')];
    });
    for (const term of document.querySelectorAll('dt')) {
      if (['Active time','Baking time'].includes(term.textContent.trim()) && term.nextElementSibling?.matches('dd')) {
        times.push(term.textContent.trim()+' · '+term.nextElementSibling.textContent.trim());
      }
    }
    for (const [key,label] of [['recipeCategory','Category'],['recipeCuisine','Cuisine']]) {
      const values = [recipe[key]].flat().map(value => field(value)).filter(Boolean);
      if (values.length) times.push(label+' · '+values.join(', '));
    }
    if (times.length) page.append(create('p',times.join('  |  '),'essex-print-meta'));
    if (options.photo && image) {
      const photo = create('img','','essex-print-photo');
      photo.alt = image.alt;
      photo.src = image.currentSrc || image.src;
      page.append(photo);
    }
    if (options.story && storyText) page.append(create('h2',storyHeading),
      ...storyText.split(/\n\s*\n/).map(text => create('p',text)));
    const list = create('ul','','essex-print-ingredients');
    for (const item of recipe.recipeIngredient ?? []) list.append(create('li',plainText(item)));
    page.append(create('h2','Ingredients'),list);
    const instructions = create('ol');
    steps(recipe.recipeInstructions,instructions);
    page.append(create('h2','Instructions'),instructions);
    const attribution = [...document.querySelectorAll('h2')].find(node => /^recipe notes$/i.test(node.textContent.trim()));
    const noteText = attribution?.parentElement.matches('section') && attribution.parentElement.textContent.replace(attribution.textContent,'').trim();
    if (noteText) page.append(create('h2','Recipe notes'),create('p',noteText,'essex-print-notes'));
    for (const [label,text] of notes) page.append(create('h2',label),create('p',text));
    const source = field(recipe.isBasedOn,2048);
    if (/^https:\/\//i.test(source)) page.append(create('p','Original source · '+source,'essex-print-link'));
    if (options.link && url) page.append(create('p',url,'essex-print-link'));
    return page;
  }
  let printLayout;
  function updatePrint(options) {
    printLayout?.remove();
    printLayout = printPage(options);
    document.body.append(printLayout);
    document.body.classList.add('essex-print-ready');
  }
  const defaults = {photo:true,story:true,link:true};
  updatePrint(defaults);
  window.addEventListener('afterprint', () => updatePrint(defaults));
  function openPrint() {
    const dialog = modal('Print recipe');
    const form = create('form');
    const selected = {};
    for (const [key,label,available] of [['photo','Include recipe photo',image],['story','Include family story',storyText],['link','Include recipe link',url]]) {
      if (!available) continue;
      const option = create('label');
      const box = create('input');
      box.type = 'checkbox';
      box.checked = true;
      selected[key] = box;
      option.append(box,document.createTextNode(label));
      form.append(option);
    }
    const actions = create('div','','essex-dialog-actions');
    actions.append(button('Cancel','',()=>dialog.close()),button('Print','',async () => {
      updatePrint(Object.fromEntries(Object.entries(selected).map(([key,input]) => [key,input.checked])));
      const photo = printLayout.querySelector('img');
      dialog.close();
      if (photo) await photo.decode().catch(() => {});
      window.print();
    }));
    dialog.append(form,actions);
    dialog.showModal();
  }
})();
