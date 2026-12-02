// The wardrobe: what the character can wear, the defaults he picked, and a check that any saved look is valid (it
// comes back from the visitor's own storage, so it is never trusted as is).
export const HEADS = ['hood', 'tv', 'visor', 'emoji', 'mosaic'];
export const HEAD_NAMES = { hood: 'Hood', tv: 'TV', visor: 'Visor', emoji: 'Emoji', mosaic: 'Mosaic' };
// The hood head lives under its hood and the real you hides behind the mosaic; the screen heads go hood down.
export const DEFAULT_HOOD = { hood: true, tv: false, visor: false, emoji: false, mosaic: true };
export const ACCESSORIES = ['headphones', 'watch', 'backpack'];
export const PALETTE = ['#1f2a44', '#141518', '#eceae4', '#2b2f3a', '#7b2ff7', '#3ee6c4', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad',
  '#d35400', '#7f8c8d', '#bdc3c7', '#ffffff', '#5d4037', '#ff6b81', '#00b894', '#0a3d62'];
// Gold is a colour you earn at the range (three stars on any one stage); once it is yours, any part may be gold.
export const GOLD = 'gold';
// The plain colour that stands in for gold where its finish is not drawn.
export const GOLD_HEX = '#d4a640';
// The look you earn: the keeper kit's colours (its 22 is on the model).
export const OUTFITS = {
  kit: { label: 'BEHI 22 keeper kit', colours: { hoodie: '#111114', pants: '#111114', shoes: '#f2f2f2' }, rib: '#7b2ff7' },
};
// The accessories' colours are the ones they were made in.
export const DEFAULT_LOOK = { head: 'hood', hood: null, acc: [], colours: { hoodie: '#1f2a44', pants: '#141518', shoes: '#eceae4', headphones: '#4b4d55', watch: '#45454b', backpack: '#6f737c' }, outfit: null, visor: 'teal' };

const HEX = /^#[0-9a-f]{6}$/i;

export function sanitizeLook(raw, { unlocked = [], mosaic = false } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const look = structuredClone(DEFAULT_LOOK), gold = unlocked.includes(GOLD);
  if (HEADS.includes(r.head) && (r.head !== 'mosaic' || mosaic)) look.head = r.head;
  if (typeof r.hood === 'boolean') look.hood = r.hood;
  if (Array.isArray(r.acc)) look.acc = [...new Set(r.acc.filter(a => ACCESSORIES.includes(a)))];
  for (const part of Object.keys(look.colours)) {
    const v = r.colours?.[part];
    if (v === GOLD ? gold : HEX.test(v || '')) look.colours[part] = v.toLowerCase();
  }
  // Gold was once a whole look: a look saved in it comes back in a gold hoodie and shoes over dark cargos while gold is
  // yours, or else in the default colours.
  if (r.outfit === GOLD) {
    const d = DEFAULT_LOOK.colours;
    Object.assign(look.colours, gold ? { hoodie: GOLD, pants: '#2b2b2b', shoes: GOLD } : { hoodie: d.hoodie, pants: d.pants, shoes: d.shoes });
  }
  if (Object.hasOwn(OUTFITS, r.outfit) && unlocked.includes(r.outfit)) look.outfit = r.outfit;
  if (r.visor === 'red' && unlocked.includes('visor')) look.visor = 'red';
  return look;
}

export const hoodUp = look => (look.hood === null ? DEFAULT_HOOD[look.head] : look.hood);

// The mesh a worn accessory is: the headphones have a pair fitted to each hood up and to each head with the hood down.
export function accessoryPart(acc, look) {
  if (acc !== 'headphones') return 'V3_acc_' + acc;
  return 'V3_acc_headphones_' + (hoodUp(look) ? (look.head === 'tv' ? 'up_tv' : 'up') : 'down_' + look.head);
}

// The colours actually worn: the kit's own win over the chosen ones for the clothes; the accessories keep theirs.
export function wornColours(look) {
  const o = look.outfit && OUTFITS[look.outfit];
  return { ...look.colours, ...(o ? { ...o.colours, rib: o.rib } : { rib: look.colours.hoodie }) };
}

export const hexOf = colour => (colour === GOLD ? GOLD_HEX : colour);
