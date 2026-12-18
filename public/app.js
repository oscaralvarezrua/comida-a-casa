import { enlaceMarcador } from './marcador.js';

const $ = (id) => document.getElementById(id);
const EURO = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const DECIMAL = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const RANGO = { abierto: 0, programable: 1, desconocido: 2, cerrado: 3 };
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Crea elementos sin pasar nunca texto ajeno por innerHTML.
function el(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((h) => h !== null && h !== undefined && h !== false && h !== ''));
  return e;
}

let datos = null;
let espera = null;
const params = new URLSearchParams(location.search);
const filtro = {
  texto: params.get('q') ?? '',
  orden: ['envio', 'tiempo', 'nombre'].includes(params.get('orden')) ? params.get('orden') : 'nota',
  abierto: params.has('abierto'),
  apps: new Set(params.getAll('app')),
  comidas: new Set(params.getAll('comida')),
};

function guardarEnUrl() {
  const p = new URLSearchParams();
  if (filtro.texto) p.set('q', filtro.texto);
  if (filtro.orden !== 'nota') p.set('orden', filtro.orden);
  if (filtro.abierto) p.set('abierto', '1');
  filtro.apps.forEach((a) => p.append('app', a));
  filtro.comidas.forEach((c) => p.append('comida', c));
  history.replaceState(null, '', p.size ? `?${p}` : location.pathname);
}

function haceCuanto(fecha) {
  if (!fecha) return 'sin datos';
  const min = Math.round((Date.now() - fecha) / 60_000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return `hace ${Math.round(min / 1440)} días`;
}

// --- Filtrar y ordenar ---

// Con el filtro de app puesto, estado, precio y tiempo cuentan solo esas apps.
const ofertasVistas = (l) => (filtro.apps.size ? l.ofertas.filter((o) => filtro.apps.has(o.app)) : l.ofertas);
const estadoDe = (l) => ofertasVistas(l).map((o) => o.estado ?? 'desconocido').sort((a, b) => RANGO[a] - RANGO[b])[0] ?? 'desconocido';

function pasa(l, { salvo } = {}) {
  if (salvo !== 'apps' && filtro.apps.size && !l.ofertas.some((o) => filtro.apps.has(o.app))) return false;
  if (salvo !== 'comidas' && filtro.comidas.size && !l.categorias.some((c) => filtro.comidas.has(c))) return false;
  if (salvo !== 'abierto' && filtro.abierto && !(salvo === 'apps' ? l.ofertas : ofertasVistas(l)).some((o) => o.estado === 'abierto')) return false;
  const busca = sinTildes(filtro.texto).split(/\s+/).filter(Boolean);
  const donde = sinTildes([l.nombre, ...l.categorias, ...l.ofertas.map((o) => o.nombre)].join(' '));
  return busca.every((p) => donde.includes(p));
}

const minimoDe = (valores) => Math.min(...valores.filter((v) => v !== null && v !== undefined), Infinity);
const CLAVES = {
  nota: (l) => -(l.puntos ?? 0),
  envio: (l) => minimoDe(ofertasVistas(l).map((o) => o.envio)),
  tiempo: (l) => minimoDe(ofertasVistas(l).map((o) => o.minutos?.[0])),
  nombre: () => 0,
};

function ordenar(lista) {
  const clave = CLAVES[filtro.orden];
  return lista
    .map((l) => ({ l, e: RANGO[estadoDe(l)], k: clave(l) }))
    .sort((a, b) => a.e - b.e || (a.k === b.k ? 0 : a.k - b.k) || a.l.nombre.localeCompare(b.l.nombre, 'es'))
    .map(({ l }) => l);
}

// --- Pintar ---

const punto = (app) => el('i', { class: `punto ${app}` });

function textoNota(n) {
  if (!n) return null;
  const votos = n.votos ? ` (${n.votos}${n.masDe ? '+' : ''})` : '';
  return n.sobre === 100 ? `${n.valor} %${votos}` : `${DECIMAL.format(n.valor)} de 5${votos}`;
}

function textoEstado(o) {
  if (o.estado === 'cerrado') return o.abreA ? `Cerrado, abre a las ${o.abreA}` : 'Cerrado';
  if (o.estado === 'programable') return o.abreA ? `Encargo para las ${o.abreA}` : 'Solo por encargo';
  return null;
}

// Más barata solo si hay con qué comparar entre apps donde se puede pedir.
function masBarata(ofertas) {
  const con = ofertas.filter((o) => o.envio !== null && o.estado !== 'cerrado');
  const menor = minimoDe(con.map((o) => o.envio));
  const ganan = con.filter((o) => o.envio === menor);
  return con.length > 1 && ganan.length === 1 ? ganan[0] : null;
}

function pintarOferta(o, mejor) {
  const app = datos.plataformas[o.app].nombre;
  const precio = o.envio === null ? 'Envío sin datos' : o.envio === 0 ? 'Envío gratis' : `${EURO.format(o.envio)} envío`;
  const detalle = [textoNota(o.nota), o.minutos && `${o.minutos[0]}-${o.minutos[1]} min`, o.minimo > 0 && `mínimo ${EURO.format(o.minimo)}`].filter(Boolean).join(' · ');
  const rebaja = o.envioRebajado && `${EURO.format(o.envioRebajado.envio)} de envío desde ${EURO.format(o.envioRebajado.desde)}`;
  return el('a', { class: `oferta${mejor ? ' mejor' : ''}`, href: o.url, target: '_blank', rel: 'noopener noreferrer', 'data-app': app },
    el('b', {}, el('span', {}, precio), el('span', { class: 'pedir' }, 'Pedir')),
    mejor && el('span', {}, 'El envío más barato'),
    o.envioPromo === 0 && el('span', {}, 'Ahora gratis en promoción'),
    textoEstado(o) && el('span', {}, textoEstado(o)),
    detalle && el('span', {}, detalle),
    rebaja && el('span', {}, rebaja),
    o.oferta && el('span', { class: 'promo' }, o.oferta));
}

function pintarLogo(l) {
  const inicial = () => el('span', { class: 'logo', 'aria-hidden': 'true' }, l.nombre[0]);
  if (!l.logo) return inicial();
  const img = el('img', { class: 'logo', src: l.logo, alt: '', width: 48, height: 48, loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => img.replaceWith(inicial()));
  return img;
}

function pintarFila(l) {
  const mejor = masBarata(l.ofertas);
  return el('tr', { class: estadoDe(l) === 'cerrado' ? 'cerrado' : null },
    el('td', {}, el('div', { class: 'local' }, pintarLogo(l), el('div', {}, el('h2', {}, l.nombre), el('p', {}, l.categorias.join(', '))))),
    Object.keys(datos.plataformas).map((app) => {
      const suyas = l.ofertas.filter((o) => o.app === app);
      return suyas.length
        ? el('td', {}, suyas.map((o) => pintarOferta(o, o === mejor)))
        : el('td', { class: 'sin' }, el('span', { class: 'nada' }, datos.plataformas[app].actualizado ? 'No está' : 'Sin lista'));
    }));
}

function ficha(grupo, valor, contenido, cuenta) {
  const input = el('input', { type: 'checkbox', 'data-valor': valor });
  input.checked = filtro[grupo].has(valor);
  input.addEventListener('change', () => {
    filtro[grupo][input.checked ? 'add' : 'delete'](valor);
    pintar();
    // Las fichas se repintan: devuelve el foco a la misma.
    $(grupo).querySelector(`[data-valor="${CSS.escape(valor)}"]`)?.focus({ preventScroll: true });
  });
  return el('label', { class: 'ficha' }, input, el('span', {}, contenido, el('small', {}, String(cuenta))));
}

function pintarFichas() {
  const enfocada = document.activeElement?.dataset?.valor;
  const paraApps = datos.locales.filter((l) => pasa(l, { salvo: 'apps' }));
  const estaEn = (l, app) => l.ofertas.some((o) => o.app === app && (!filtro.abierto || o.estado === 'abierto'));
  $('apps').replaceChildren(...Object.entries(datos.plataformas).map(([id, p]) => ficha('apps', id, [punto(id), p.nombre], paraApps.filter((l) => estaEn(l, id)).length)));
  const paraComidas = datos.locales.filter((l) => pasa(l, { salvo: 'comidas' }));
  const desplazado = $('comidas').scrollLeft;
  const existentes = [...datos.categorias, 'Otros'].filter((c) => datos.locales.some((l) => l.categorias.includes(c)));
  $('comidas').replaceChildren(...existentes.map((c) => ficha('comidas', c, c, paraComidas.filter((l) => l.categorias.includes(c)).length)));
  $('comidas').scrollLeft = desplazado;
  if (enfocada) document.querySelector(`[data-valor="${CSS.escape(enfocada)}"]`)?.focus({ preventScroll: true });
}

function pintarResumen(lista) {
  let t;
  if (filtro.abierto) {
    const sinHorario = datos.locales.filter((l) => pasa(l, { salvo: 'abierto' }) && estadoDe(l) === 'desconocido').length;
    t = plural(lista.length, 'sitio abierto ahora', 'sitios abiertos ahora');
    if (sinHorario) t += `. De ${plural(sinHorario, 'sitio más', 'sitios más')} no hay horario reciente`;
  } else {
    const abiertos = lista.filter((l) => estadoDe(l) === 'abierto').length;
    t = `${plural(lista.length, 'sitio', 'sitios')}, ${plural(abiertos, 'abierto', 'abiertos')} ahora`;
  }
  if (!datos.locales.length) t = datos.actualizando ? 'Leyendo los sitios de tu zona' : '';
  if ($('resumen').textContent !== t) $('resumen').textContent = t;
}

function pintarFuentes() {
  $('columnas').replaceChildren(el('th', { scope: 'col' }, 'Sitio'), ...Object.entries(datos.plataformas).map(([id, p]) =>
    el('th', { scope: 'col' }, el('span', { class: 'app' }, punto(id), p.nombre), el('small', {}, p.error ? `no responde, ${haceCuanto(p.actualizado)}` : haceCuanto(p.actualizado)))));
  $('fuentes').replaceChildren(...Object.entries(datos.plataformas).map(([id, p]) => {
    const leyendo = p.automatica && datos.actualizando;
    return el('div', { class: 'fuente' },
      el('div', {}, el('p', { class: 'app' }, punto(id), p.nombre),
        el('p', {}, p.actualizado ? `${plural(p.total, 'sitio', 'sitios')}, ${haceCuanto(p.actualizado)}` : 'Sin datos todavía'),
        p.error && el('p', {}, `${p.error}. Se mantiene la última lista.`)),
      p.automatica
        ? el('button', { type: 'button', class: 'boton', disabled: leyendo, onclick: actualizar }, leyendo ? 'Leyendo' : 'Actualizar')
        : el('a', { class: 'boton', href: p.url, target: '_blank', rel: 'noopener' }, `Abrir ${p.nombre}`));
  }));
  const faltan = Object.values(datos.plataformas).filter((p) => !p.automatica && !p.actualizado).map((p) => p.nombre);
  $('aviso').hidden = !faltan.length;
  $('aviso').querySelector('p').textContent = `Aún no tienes la lista de ${faltan.join(' ni la de ')}.`;
}

function quitarFiltros() {
  Object.assign(filtro, { texto: '', abierto: false, apps: new Set(), comidas: new Set() });
  $('buscar').value = '';
  $('abierto').checked = false;
  pintar();
}

function pintar() {
  guardarEnUrl();
  const lista = ordenar(datos.locales.filter((l) => pasa(l)));
  $('titulo').textContent = `Comida a domicilio en ${datos.zona}`;
  pintarFuentes();
  pintarFichas();
  pintarResumen(lista);
  const columnas = Object.keys(datos.plataformas).length + 1;
  let filas;
  if (lista.length) filas = lista.map(pintarFila);
  else if (datos.locales.length) filas = [el('tr', { class: 'vacio' }, el('td', { colspan: columnas }, 'Ningún sitio cumple todos los filtros. ', el('button', { type: 'button', class: 'enlace', onclick: quitarFiltros }, 'Quitar filtros')))];
  else if (datos.actualizando) filas = Array.from({ length: 6 }, () => el('tr', {}, Array.from({ length: columnas }, () => el('td', {}, el('span', { class: 'hueso' })))));
  else filas = [el('tr', { class: 'vacio' }, el('td', { colspan: columnas }, 'No hay ninguna lista guardada. ', el('button', { type: 'button', class: 'enlace', onclick: actualizar }, 'Volver a intentarlo')))];
  $('filas').replaceChildren(...filas);
}

// --- Datos ---

function avisar(texto) {
  $('mensaje').textContent = texto;
  $('mensaje').hidden = false;
  setTimeout(() => { $('mensaje').hidden = true; }, 5000);
}

async function pedir(ruta, opciones) {
  const r = await fetch(ruta, opciones);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Error ${r.status}`);
  return r.json();
}

let ultimo = '';
async function cargar() {
  clearTimeout(espera);
  try {
    datos = await pedir('/api/locales');
    // Repintar solo si algo cambia evita perder el foco mientras se usa.
    const ahora = JSON.stringify(datos);
    if (ahora !== ultimo) pintar();
    else pintarFuentes();
    ultimo = ahora;
  } catch {
    if (!datos) $('resumen').textContent = 'La app no responde. Comprueba que la ventana de Comida a casa sigue abierta en el ordenador.';
  }
  // Mientras lee Glovo se pregunta a menudo; luego basta con mantener la hora al día.
  espera = setTimeout(cargar, datos?.actualizando ? 1500 : datos?.completando ? 5000 : 60_000);
}

async function actualizar() {
  datos.actualizando = true;
  pintar();
  try {
    datos = await pedir('/api/actualizar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    avisar(datos.plataformas.glovo.error ?? `Glovo: lista de ${haceCuanto(datos.plataformas.glovo.actualizado)}`);
  } catch (e) {
    datos.actualizando = false;
    avisar(`No se ha podido actualizar: ${e.message}`);
  }
  pintar();
}

// --- Arranque ---

$('buscar').value = filtro.texto;
$('orden').value = filtro.orden;
$('abierto').checked = filtro.abierto;
$('filtros').addEventListener('submit', (e) => e.preventDefault());
$('buscar').addEventListener('input', (e) => { filtro.texto = e.target.value; if (datos) pintar(); });
$('orden').addEventListener('change', (e) => { filtro.orden = e.target.value; if (datos) pintar(); });
$('abierto').addEventListener('change', (e) => { filtro.abierto = e.target.checked; if (datos) pintar(); });
for (const abre of [$('abrir-listas'), $('aviso').querySelector('button')]) abre.addEventListener('click', () => $('listas').showModal());
$('cerrar-listas').addEventListener('click', () => $('listas').close());

const enEstePc = ['localhost', '127.0.0.1'].includes(location.hostname);
$('ayuda-pc').hidden = !enEstePc;
$('ayuda-movil').hidden = enEstePc;
$('marcador').href = enlaceMarcador(`${location.origin}/recibir.html`);
$('marcador').addEventListener('click', (e) => {
  e.preventDefault();
  $('marcador-pista').textContent = 'Aquí no hace nada: arrástralo hasta la barra de marcadores y púlsalo estando en Just Eat o Uber Eats.';
});

const guardado = params.get('guardado');
await cargar();
if (guardado) avisar(guardado);
