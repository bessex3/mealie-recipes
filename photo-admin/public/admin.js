'use strict';

const $ = id => document.getElementById(id);
const maxSourceBytes = 30_000_000;
const maxSourcePixels = 55_000_000;
let head;
let recipes;
let currentBlob;
let currentUrl;
let source;
let busy = false;
let selection = 0;

function status(text) {
  $('status').textContent = text;
}

async function request(path, options) {
  const response = await fetch(path, options);
  if (response.ok) return response;
  const failure = await response.json().catch(() => ({}));
  if (response.status === 401) {
    $('editor').hidden = true;
    $('login').hidden = false;
  }
  throw new Error(failure.error || 'The request could not be completed.');
}

function photoEndpoint() {
  return '/api/photo?' + new URLSearchParams({ file: $('recipe').value, head });
}

function editing(active) {
  for (const name of ['cropper', 'save', 'cancel']) $(name).hidden = !active;
  for (const name of ['current', 'crop', 'remove']) $(name).hidden = active || !currentBlob;
}

function clearSource() {
  source?.close?.();
  source = undefined;
  $('preview').width = 1;
  $('preview').height = 1;
  editing(false);
}

async function selectRecipe() {
  const revision = ++selection;
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = undefined;
  currentBlob = undefined;
  $('current').removeAttribute('src');
  clearSource();
  status('');
  const recipe = recipes.find(item => item.file === $('recipe').value);
  $('controls').disabled = true;
  try {
    if (recipe?.photo) {
      const image = await (await request(photoEndpoint())).blob();
      if (revision !== selection) return;
      currentBlob = image;
      currentUrl = URL.createObjectURL(image);
      $('current').src = currentUrl;
      editing(false);
    }
  } catch (error) {
    if (revision === selection) status(error.message);
  } finally {
    if (revision === selection) $('controls').disabled = !recipe;
  }
}

async function loadRecipes() {
  const selected = $('recipe').value;
  const data = await (await request('/api/recipes')).json();
  head = data.head;
  recipes = data.files;
  $('recipe').replaceChildren(...recipes.map(recipe => new Option(recipe.name, recipe.file)));
  if (recipes.some(recipe => recipe.file === selected)) $('recipe').value = selected;
  $('development').hidden = data.branch === 'main';
  $('login').hidden = true;
  $('editor').hidden = false;
  await selectRecipe();
  if (!recipes.length) status('No recipe pages were found on this branch.');
}

async function decodePhoto(blob) {
  try {
    return await createImageBitmap(blob);
  } catch {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function beginCrop(blob) {
  if (!blob || busy) return;
  const revision = ++selection;
  try {
    if (blob.size > maxSourceBytes) throw new Error('Choose a photo under 30 MB.');
    if (blob.type && !/^image\/(?:jpe?g|png|webp|heic|heif|avif)$/i.test(blob.type)) {
      throw new Error('Choose a JPEG, PNG, WebP, AVIF, or supported iPhone photo.');
    }
    const image = await decodePhoto(blob).catch(() => {
      throw new Error('This photo could not be opened. Try a JPEG or an exported copy of the photo.');
    });
    if (revision !== selection) {
      image.close?.();
      return;
    }
    if (!image.width || !image.height || image.width * image.height > maxSourcePixels) {
      image.close?.();
      throw new Error('Choose a photo below 55 megapixels.');
    }
    clearSource();
    source = image;
    $('shape').value = 'original';
    $('zoom').value = '1';
    $('horizontal').value = $('vertical').value = '50';
    editing(true);
    draw($('preview'), 640);
    status('Adjust the crop, then save the photo.');
  } catch (error) {
    if (revision === selection) status(error.message);
  }
}

function draw(canvas, maxEdge) {
  const ratio = Number($('shape').value) || source.width / source.height;
  const zoom = Number($('zoom').value);
  const width = Math.min(source.width, source.height * ratio) / zoom;
  const height = width / ratio;
  const x = (source.width - width) * $('horizontal').value / 100;
  const y = (source.height - height) * $('vertical').value / 100;
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { alpha: false });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
}

async function stripJpegMetadata(jpeg) {
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const pieces = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 < bytes.length && bytes[offset] === 255) {
    const marker = bytes[offset + 1];
    if (marker === 0xda) {
      pieces.push(bytes.subarray(offset));
      return new Blob(pieces, { type: 'image/jpeg' });
    }
    const length = view.getUint16(offset + 2);
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) break;
    if ((marker < 0xe0 || marker > 0xef) && marker !== 0xfe) pieces.push(bytes.subarray(offset, end));
    offset = end;
  }
  throw new Error('The browser could not produce a compatible JPEG.');
}

async function compress() {
  const canvas = document.createElement('canvas');
  for (const edge of [1600, 1280, 960]) {
    draw(canvas, edge);
    for (const quality of [.86, .72, .58]) {
      const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (jpeg?.type !== 'image/jpeg') continue;
      const clean = await stripJpegMetadata(jpeg);
      if (clean.size <= 500000) return clean;
    }
  }
  throw new Error('This crop could not be compressed under 500 KB.');
}

async function save(remove) {
  if (busy || (!remove && !source)) return;
  if (remove && !window.confirm('Remove this photograph from the recipe?')) return;
  ++selection;
  busy = true;
  $('controls').disabled = true;
  $('recipe').disabled = true;
  status(remove ? 'Removing photo…' : 'Saving photo…');
  let committed = false;
  try {
    const options = remove ? { method: 'DELETE' } : {
      method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: await compress()
    };
    await request(photoEndpoint(), options);
    committed = true;
    await loadRecipes();
    status(remove ? 'Photo removed.' : 'Photo saved.');
  } catch (error) {
    status(committed ? 'The change was saved. Reload this page to see it.' : error.message);
  } finally {
    busy = false;
    $('controls').disabled = committed && !recipes.length;
    $('recipe').disabled = false;
  }
}

$('logout').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  try {
    await request('/logout', { method: 'POST' });
    window.location.reload();
  } catch (error) {
    status(error.message);
    busy = false;
  }
});
$('recipe').addEventListener('change', selectRecipe);
for (const name of ['camera', 'gallery']) {
  $(name).addEventListener('change', event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) beginCrop(file);
  });
}
for (const name of ['shape', 'zoom', 'horizontal', 'vertical']) {
  $(name).addEventListener('input', () => { if (source) draw($('preview'), 640); });
}
$('crop').addEventListener('click', () => beginCrop(currentBlob));
$('cancel').addEventListener('click', () => { ++selection; clearSource(); status('Edit cancelled.'); });
$('save').addEventListener('click', () => save(false));
$('remove').addEventListener('click', () => save(true));
loadRecipes().catch(error => status(error.message));
