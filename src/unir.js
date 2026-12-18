import { categorizar, sinTildes } from './categorias.js';

// Palabras que unas apps ponen en el nombre y otras no.
// Sin "burger": "Burger King" quedaría igual que "King Kebab".
const GENERICAS = new Set(['restaurante', 'pizzeria', 'pizza', 'kebab', 'doner', 'cafeteria', 'bar', 'cafe', 'vda']);

export function claveLocal(nombre, palabrasDeZona = []) {
  let t = ` ${sinTildes(nombre).replace(/['’´`®™]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
  for (const z of [...palabrasDeZona].sort((a, b) => b.length - a.length)) t = t.replaceAll(` ${sinTildes(z)} `, ' ');
  const palabras = t.trim().split(/\s+/).filter(Boolean);
  const propias = palabras.filter((p) => !GENERICAS.has(p));
  // "Poke Bowl" o "Burger King" no deben quedarse en nada ni en una palabra muy corta.
  const elegidas = propias.join('').length >= 4 ? propias : palabras;
  return elegidas.join('');
}

// Media ajustada: un 5,0 con un solo voto no debe ganar a un 4,8 con 600.
const MEDIA = 88;
const PESO = 15;
export function puntuacion(ofertas) {
  let suma = MEDIA * PESO;
  let votos = PESO;
  for (const { nota } of ofertas) {
    if (!nota?.votos) continue;
    suma += (nota.valor / nota.sobre) * 100 * nota.votos;
    votos += nota.votos;
  }
  return votos === PESO ? null : Math.round((suma / votos) * 10) / 10;
}

export function unir(fuentes, { palabrasDeZona = [], mismoLocal = [] } = {}) {
  const alias = new Map();
  for (const [principal, ...otros] of mismoLocal) {
    for (const o of otros) alias.set(claveLocal(o, palabrasDeZona), claveLocal(principal, palabrasDeZona));
  }
  const locales = new Map();
  for (const [app, lista] of Object.entries(fuentes)) {
    for (const l of lista) {
      const propia = claveLocal(l.nombre, palabrasDeZona);
      const id = alias.get(propia) ?? propia;
      if (!locales.has(id)) locales.set(id, { id, nombre: l.nombre, logo: null, tipos: new Set(), ofertas: [] });
      const r = locales.get(id);
      const { nombre, logo, tipos, ...oferta } = l;
      r.logo ??= logo;
      tipos.forEach((t) => r.tipos.add(t));
      r.ofertas.push({ app, nombre, ...oferta });
    }
  }
  return [...locales.values()].map((r) => {
    const nombre = nombreLimpio(r.ofertas.map((o) => o.nombre), palabrasDeZona);
    return {
      id: r.id,
      nombre,
      logo: r.logo,
      categorias: categorizar([...r.tipos], r.ofertas.map((o) => o.nombre).join(' ')),
      puntos: puntuacion(r.ofertas),
      ofertas: r.ofertas,
    };
  });
}

// Quita la coletilla del pueblo ("Burger King - Vilanova de Arousa") y los nombres EN MAYÚSCULAS.
function nombreLimpio(nombres, palabrasDeZona) {
  const limpios = nombres.map((n) => {
    let t = n;
    for (const z of [...palabrasDeZona].sort((a, b) => b.length - a.length)) {
      const i = sinTildes(t).lastIndexOf(sinTildes(z));
      if (i > 0 && t.normalize('NFC').length === sinTildes(t).length) t = t.slice(0, i) + t.slice(i + z.length);
    }
    t = t.replace(/\(\s*\)/g, '').replace(/[\s\-–(]+$/, '').replace(/´/g, "'").replace(/\s+/g, ' ').trim() || n;
    return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : t;
  });
  return limpios.sort((a, b) => a.length - b.length)[0];
}
