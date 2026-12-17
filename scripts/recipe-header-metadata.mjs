import { readRecipe } from '../photo-admin/recipe.mjs';

// Values already present in authored summaries or instructions but absent
// from standard Recipe fields. Keep ranges and qualifiers as written.
const supplements = {
  Blackstone_Breakfast_Crunchwraps: { Heat:'Medium, 325–375°F' },
  Blackstone_Cajun_Tortellini: { Heat:'Medium to medium-high, 350–400°F' },
  Blackstone_Garlic_Butter_Steak_Bites: { Heat:'Medium for potatoes; high for steak', Rest:'3 minutes for steak' },
  Blackstone_Grilled_Cheese_Sloppy_Joes: { Heat:'Medium-high for beef; medium-low for sandwiches' },
  Blackstone_Jalapeno_Popper_Smash_Tacos: { Heat:'Medium-high, 375–400°F' },
  Blackstone_Parmesan_Chicken: { Heat:'Medium-high, 375–400°F; low to melt cheese' },
  Blackstone_Supreme_Pizza: { Heat:'Medium-high, then low' },
  Chicken_Pot_Pie_Doyles_Recipe: { Heat:'425°F oven' },
  Dirty_Tacos_Blackstone_Mobile: { Heat:'425°F griddle' },
  Extra_Chewy_Chocolate_Chip_Cookies: { Heat:'375°F oven', Bake:'12–15 minutes', Chill:'At least 24 hours' },
  Old_Fashioned_Possum_Pie: { Yield:'One 9-inch pie', Heat:'350°F oven', Bake:'About 10 minutes for the crust' },
  Southern_Deluxe_Green_Beans: { Heat:'375°F oven', Bake:'40 minutes' },
  Spicy_Oklahoma_Onion_Smash_Burgers: { Heat:'About 450°F cooking surface' },
  Tater_Tot_Breakfast_Casserole: { Heat:'350°F oven', Chill:'Overnight' },
  Texas_Sheet_Cake: { Heat:'375°F oven' }
};
const labels = new Map(Object.entries({
  'servings':'Yield', 'yield':'Yield', 'prep time':'Prep', 'preparation time':'Prep',
  'active time':'Active', 'cook time':'Cook', 'cooking time':'Cook', 'baking time':'Bake',
  'total time':'Total', 'temperature':'Heat', 'cooking temperature':'Heat', 'heat':'Heat',
  'resting time':'Rest', 'chilling time':'Chill', 'freezing time':'Freeze'
}));
const paths = {
  Yield:'M4 3v7a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-3 1-5 5-5 9h5',
  Heat:'M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0ZM12 9v7',
  time:'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'
};
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const entities = {'amp':'&','lt':'<','gt':'>','quot':'"','apos':"'",'nbsp':' ','ndash':'–','mdash':'—','deg':'°'};
const text = value => value.replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(original,key)=>{
  if (key[0]!=='#') return entities[key]??original;
  const number=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return number<=0x10ffff ? String.fromCodePoint(number) : original;
}).trim();
const present = value => value !== '' && !/^(?:unknown|not specified|not provided|n\/a|unspecified|[-–—])\.?$/i.test(value);

function duration(value) {
  const parts = typeof value==='string' && /^P(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  if (!parts || !parts.slice(1).some(part=>part!==undefined)) return '';
  const terms=['day','hour','minute','second'];
  return parts.slice(1).flatMap((amount,i)=>Number(amount)>0
    ? [amount+' '+terms[i]+(Number(amount)===1?'':'s')] : []).join(' ') || '0 seconds';
}

export function recipeHeaderMetadata(html,file) {
  const recipe=readRecipe(html)?.recipe ?? {};
  const values=new Map();
  const set=(key,value)=>{
    if (typeof value==='string' && present(value.trim())) values.set(key,value.trim());
  };
  const yieldValues=[recipe.recipeYield].flat().filter(value=>typeof value==='string' ||
    (typeof value==='number' && Number.isFinite(value) && value>0)).map(String).filter(present);
  set('Yield',yieldValues.join(' / '));
  for (const [label,key] of [['Prep','prepTime'],['Cook','cookTime'],['Total','totalTime']]) set(label,duration(recipe[key]));
  // New importer output puts authored timing and yields in a definition list.
  // Prefer explicit display ranges over a single structured duration.
  for (const [,label,value] of html.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)) {
    const key=labels.get(text(label).toLowerCase());
    if (key) set(key,text(value));
  }
  for (const [label,value] of Object.entries(supplements[file.replace(/\.html$/i,'')] ?? {})) set(label,value);
  if (values.has('Bake') && (file==='Extra_Chewy_Chocolate_Chip_Cookies.html' || values.get('Bake')===values.get('Cook')))
    values.delete('Cook');
  const badges=['Yield','Prep','Active','Cook','Bake','Total','Heat','Rest','Chill','Freeze']
    .filter(key=>values.has(key)).map(key=>'<div class="essex-metadata-badge"><dt>'+
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="'+
      (paths[key]??paths.time)+'"/></svg>'+key+'</dt><dd>'+escape(values.get(key))+'</dd></div>');
  return badges.length ? '<dl class="essex-recipe-metadata" aria-label="Recipe details">'+badges.join('')+'</dl>' : '';
}
