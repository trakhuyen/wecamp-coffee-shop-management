// #48 Static ingredient photos, matched by SKU. Files live in client/public/images/ingredients/.
// Several SKUs can share one photo (e.g. mock and seed data use different SKUs for the same ingredient).
const IMAGE_BY_SKU = {
  'CF-ARA': 'arabica-beans.jpg',
  'CF-HSB': 'arabica-beans.jpg',
  'CF-ROB': 'robusta-beans.jpg',
  'DA-MLK': 'fresh-milk.jpg',
  'DA-OAT': 'oat-milk.jpg',
  'DA-CDM': 'condensed-milk.jpg',
  'DA-WHP': 'whipping-cream.jpg',
  'SY-CAR': 'caramel-syrup.jpg',
  'SY-CHO': 'chocolate-sauce.jpg',
  'SY-VAN': 'vanilla-syrup.jpg',
  'PW-MAT': 'matcha-powder.jpg',
  'TE-MAT': 'matcha-powder.jpg',
  'PW-COC': 'cocoa-powder.jpg',
  'SW-SUG': 'white-sugar.jpg',
  'TE-EGR': 'black-tea.jpg',
  'TE-PEA': 'black-tea.jpg',
  'PK-C12': 'paper-cup.jpg',
  'PK-C16': 'paper-cup.jpg',
  'PK-CUP': 'plastic-cup.jpg',
  'PK-STR': 'paper-straws.jpg',
};

export function ingredientImageUrl(sku) {
  const file = sku ? IMAGE_BY_SKU[String(sku).toUpperCase()] : null;
  return file ? `/images/ingredients/${file}` : null;
}
