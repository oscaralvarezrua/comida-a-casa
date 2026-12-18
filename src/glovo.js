// Lee el listado público de Glovo. La página trae los datos de cada local en
// los bloques self.__next_f.push(...) con los que Next.js hidrata la web.

const PAUSA_MS = 1200;

// Glovo solo da una categoría por local; estas páginas completan las demás.
const TIPOS_UTILES = ['hamburguesas', 'pizza', 'arabe', 'italiana', 'japonesa', 'asiatica', 'latina', 'venezolana', 'mexicana', 'pollo', 'bocadillos', 'espanola', 'india'];

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function descargar(url) {
  const r = await fetch(url, {
    headers: { 'accept-language': 'es-ES,es;q=0.9' },
    signal: AbortSignal.timeout(25_000),
  });
  if (!r.ok) throw new Error(`Glovo respondió ${r.status}`);
  return r.text();
}

// Devuelve el texto del objeto JSON que empieza en `inicio`.
function recortarObjeto(texto, inicio) {
  let nivel = 0;
  let enCadena = false;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    if (enCadena) {
      if (c === '\\') i++;
      else if (c === '"') enCadena = false;
    } else if (c === '"') enCadena = true;
    else if (c === '{') nivel++;
    else if (c === '}' && --nivel === 0) return texto.slice(inicio, i + 1);
  }
  return null;
}

export function extraerTiendas(html) {
  let datos = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) datos += JSON.parse(m[1]);
  const tiendas = new Map();
  for (const m of datos.matchAll(/\{"id":"\d+","image":/g)) {
    const trozo = recortarObjeto(datos, m.index);
    if (!trozo) continue;
    try {
      const t = JSON.parse(trozo);
      if (t.slug && t.title) tiendas.set(t.slug, t);
    } catch { /* un bloque a medias no debe tirar los demás */ }
  }
  return [...tiendas.values()];
}

export function extraerTipos(html) {
  const tipos = new Map();
  for (const m of html.matchAll(/categories\/comida_1\?type=(([a-z]+)_\d+)/g)) tipos.set(m[2], m[1]);
  return tipos;
}

const ESTADOS = { OPEN: 'abierto', SCHEDULEABLE: 'programable', CLOSED: 'cerrado' };
const imagen = (ref) => (ref?.startsWith('dh:') ? `https://glovo.dhmedia.io/image/${ref.slice(3)}` : null);
const euros = (t) => {
  const n = parseFloat(String(t ?? '').replace(/[^\d,.]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export function normalizarTienda(t, base) {
  const hora = t.availability?.description?.match(/\d{1,2}:\d{2}/)?.[0] ?? null;
  const valor = parseInt(t.ratings?.score, 10);
  const normal = t.metadata?.deliveryFee ?? euros(t.deliveryFee?.baseFee);
  return {
    nombre: t.title.replace(/[®™]/g, '').trim(),
    url: `${base}/stores/${t.slug}`,
    logo: imagen(t.logo?.lightImage),
    tipos: t.tag ? [t.tag] : [],
    nota: Number.isFinite(valor) ? { valor, sobre: 100, votos: parseInt(t.ratings?.votes?.replace(/\D/g, ''), 10) || 0, masDe: /\+/.test(t.ratings?.votes ?? '') } : null,
    envio: normal,
    envioRebajado: null,
    envioPromo: t.deliveryFee?.isFreeDeliveryFee && normal > 0 ? 0 : null,
    minimo: null,
    // Sin dirección, Glovo pone el mismo tiempo a todos los locales: no sirve.
    minutos: null,
    estado: ESTADOS[t.availability?.status] ?? null,
    abreA: hora,
    // Las ofertas "con Prime" exigen suscripción.
    oferta: t.promotions?.filter((p) => !p.isPrime && p.benefit).map((p) => `${p.benefit} ${p.description ?? ''}`.trim())[0] ?? null,
  };
}

export async function leerLista(url) {
  const base = url.replace(/\/categories\/.*$/, '');
  const html = await descargar(url);
  const tiendas = extraerTiendas(html);
  if (!tiendas.length) throw new Error('Glovo ha cambiado su página y no encuentro los locales');
  return { locales: tiendas.map((t) => normalizarTienda(t, base)), tiposDisponibles: Object.fromEntries(extraerTipos(html)) };
}

// Recorre despacio las páginas de categoría. Devuelve { urlDelLocal: [tipo] }.
export async function leerTipos(url, tiposDisponibles) {
  const base = url.replace(/\/categories\/.*$/, '');
  const porLocal = {};
  for (const nombre of TIPOS_UTILES) {
    if (!tiposDisponibles[nombre]) continue;
    await pausa(PAUSA_MS);
    const tiendas = extraerTiendas(await descargar(`${url}?type=${tiposDisponibles[nombre]}`));
    for (const t of tiendas) (porLocal[`${base}/stores/${t.slug}`] ??= []).push(nombre);
  }
  return porLocal;
}
