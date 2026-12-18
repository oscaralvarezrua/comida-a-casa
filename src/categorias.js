// Cada app llama a las cosas a su manera; aquí se reducen a una sola lista.
export const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const REGLAS = [
  ['Hamburguesas', /hamburgues|burger/],
  ['Pizza', /pizz/],
  ['Kebab', /kebab|doner|arabe|turc|oriente medio|halal|libanes|marroqu/],
  ['Asiática', /asiatic|china|japones|sushi|poke|tailand|corean|vietnam|taiwan|wok|ramen/],
  ['Italiana', /italian|pasta/],
  ['Latina', /latin|venezol|colombian|mexican|arepa|peruan|argentin|brasil|tacos/],
  ['Pollo', /pollo|alitas/],
  ['Bocadillos', /bocadill|sandwich|wrap/],
  ['Española y tapas', /espanol|tapas|gallega|marisc|grill/],
  ['India', /\bindia\b|curry/],
  ['Americana', /american/],
  ['Saludable', /saludable|\bsana\b|ensalada|vegan|vegetarian/],
  ['Desayuno y dulces', /desayun|dulce|panader|pasteler|postre|helad|snack|golosin|cafe\b/],
  ['Bebidas', /alcohol|bebida|copas/],
];

export const ORDEN_CATEGORIAS = REGLAS.map(([n]) => n);

// El nombre del local también cuenta: "Sultan Turkish Kebab" figura como India en Glovo.
const REGLAS_NOMBRE = [
  ['Kebab', /kebab|doner/],
  ['Pizza', /pizz/],
  ['Asiática', /sushi|poke|asiatic|wok/],
  ['Hamburguesas', /burger|hamburgues/],
];

export function categorizar(tipos, nombre = '') {
  const salida = new Set();
  for (const tipo of tipos) {
    const t = sinTildes(tipo);
    for (const [categoria, regla] of REGLAS) if (regla.test(t)) salida.add(categoria);
  }
  const n = sinTildes(nombre);
  for (const [categoria, regla] of REGLAS_NOMBRE) if (regla.test(n)) salida.add(categoria);
  // Un kebab no es cocina india aunque Glovo lo archive ahí.
  if (salida.has('Kebab')) salida.delete('India');
  if (!salida.size) salida.add('Otros');
  return [...salida].sort((a, b) => indice(a) - indice(b));
}

const indice = (c) => (ORDEN_CATEGORIAS.indexOf(c) + 1 || 99);
