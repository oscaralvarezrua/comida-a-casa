// Revisa lo que llega del botón de marcadores: solo pasan campos conocidos y
// enlaces de la propia plataforma.
const ORIGENES = {
  justeat: { web: 'https://www.just-eat.es', imagenes: /^https:\/\/([a-z0-9]+\.cloudfront\.net|res\.cloudinary\.com)\// },
  ubereats: { web: 'https://www.ubereats.com', imagenes: /^https:\/\/tb-static\.uber\.com\// },
};

const texto = (v, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const numero = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);

export function validarImportacion(cuerpo) {
  const app = cuerpo?.app;
  if (!Object.hasOwn(ORIGENES, app ?? '')) throw new Error('Plataforma desconocida');
  if (!Array.isArray(cuerpo.locales) || cuerpo.locales.length > 500) throw new Error('Lista de locales no válida');
  const origen = ORIGENES[app];
  const locales = [];
  for (const l of cuerpo.locales) {
    const nombre = texto(l?.nombre);
    let url;
    try { url = new URL(l.url); } catch { continue; }
    if (!nombre || url.origin !== origen.web) continue;
    const minutos = Array.isArray(l.minutos) ? l.minutos.slice(0, 2).map((m) => numero(m, 600)) : [];
    const valor = numero(l.nota?.valor, 5);
    const rebaja = l.envioRebajado ? { envio: numero(l.envioRebajado.envio, 100), desde: numero(l.envioRebajado.desde, 500) } : null;
    locales.push({
      nombre,
      url: url.href,
      logo: origen.imagenes.test(l.logo ?? '') ? l.logo.slice(0, 400) : null,
      tipos: (Array.isArray(l.tipos) ? l.tipos : []).map((t) => texto(t, 40)).filter(Boolean).slice(0, 15),
      nota: valor ? { valor, sobre: 5, votos: numero(l.nota.votos, 1e6) ?? 0, masDe: false } : null,
      envio: numero(l.envio, 100),
      envioRebajado: rebaja && rebaja.envio !== null && rebaja.desde !== null ? rebaja : null,
      envioPromo: null,
      minimo: numero(l.minimo, 500),
      minutos: minutos.length === 2 && !minutos.includes(null) ? minutos : null,
      estado: ['abierto', 'programable', 'cerrado'].includes(l.estado) ? l.estado : null,
      abreA: /^\d{2}:\d{2}$/.test(l.abreA ?? '') ? l.abreA : null,
      oferta: texto(l.oferta, 80),
    });
  }
  if (!locales.length) throw new Error('No he encontrado ningún local en esa página');
  // Hora en que se cargó la página, no en que se pulsó el botón.
  const leido = numero(cuerpo.leido, Date.now()) ?? Date.now();
  return { app, leido, locales };
}
