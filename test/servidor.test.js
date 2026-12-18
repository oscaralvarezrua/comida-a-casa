import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import config from '../config.json' with { type: 'json' };
import { crearServidor } from '../server.js';
import { crearAlmacen } from '../src/almacen.js';

const url = 'https://glovoapp.com/es/es/z/stores/a';
let carpeta;
let servidor;
let base;
let almacen;
let fallo = null;
let lecturas = 0;
const lector = {
  async leerLista() {
    lecturas++;
    if (fallo) throw new Error(fallo);
    return { locales: [{ nombre: 'Ali Baba', url, logo: null, tipos: [], nota: null, envio: 1, estado: 'abierto', abreA: null }], tiposDisponibles: { pizza: 'pizza_1' } };
  },
  leerTipos: async () => ({ [url]: ['pizza'] }),
};

before(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'comida-'));
  almacen = crearAlmacen(carpeta);
  servidor = crearServidor({ config, almacen, lector, carpetaWeb: new URL('../public/', import.meta.url) });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(async () => {
  servidor.close();
  servidor.closeAllConnections();
  await rm(carpeta, { recursive: true });
});

const post = (ruta, cuerpo, cab = {}) => fetch(base + ruta, { method: 'POST', headers: { 'content-type': 'application/json', origin: base, ...cab }, body: JSON.stringify(cuerpo) });
const leer = async () => (await fetch(`${base}/api/locales`)).json();

test('lee Glovo al abrir y no repite antes de tiempo', async () => {
  assert.equal((await leer()).actualizando, true);
  await new Promise((r) => setTimeout(r, 150));
  await leer(); // aquí arranca la lectura de categorías
  await new Promise((r) => setTimeout(r, 50));
  const d = await leer();
  assert.deepEqual([d.locales[0].nombre, d.locales[0].categorias[0], d.actualizando], ['Ali Baba', 'Pizza', false]);
  await post('/api/actualizar', {});
  assert.equal(lecturas, 1);
});

test('importa Just Eat y lo une con Glovo', async () => {
  const r = await post('/api/importar', { app: 'justeat', locales: [{ nombre: 'Alibaba Kebab', url: 'https://www.just-eat.es/restaurants-a/menu' }] });
  assert.deepEqual(await r.json(), { app: 'Just Eat', total: 1 });
  const d = await leer();
  assert.equal(d.locales.length, 1);
  assert.equal(d.locales[0].ofertas.length, 2);
});

test('con datos viejos no afirma que está abierto, y conserva la lista', async () => {
  const g = await almacen.leer('glovo');
  await almacen.guardar('glovo', { ...g, actualizado: Date.now() - 3 * 3600_000 });
  const d = await leer();
  assert.equal(d.locales[0].ofertas.find((o) => o.app === 'glovo').estado, null);
  assert.equal(d.plataformas.glovo.total, 1);
});

test('si Glovo falla, lo dice y mantiene la última lista', async () => {
  fallo = 'Glovo respondió 500';
  const otro = crearServidor({ config, almacen, lector, carpetaWeb: new URL('../public/', import.meta.url) });
  await new Promise((r) => otro.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${otro.address().port}`;
  const d = await (await fetch(`${b}/api/actualizar`, { method: 'POST', headers: { 'content-type': 'application/json', origin: b }, body: '{}' })).json();
  otro.close();
  otro.closeAllConnections();
  assert.equal(d.plataformas.glovo.error, fallo);
  assert.equal(d.plataformas.glovo.total, 1);
});

test('rechaza peticiones de otras webs', async () => {
  assert.equal((await post('/api/importar', {}, { origin: 'https://malo.com' })).status, 403);
  assert.equal((await post('/api/importar', {}, { 'content-type': 'text/plain' })).status, 403);
  assert.equal((await post('/api/importar', { app: 'x' })).status, 400);
  assert.equal((await fetch(`${base}/config.json`)).status, 404);
  const codigo = await new Promise((r) => {
    request(`${base}/api/locales`, { headers: { host: 'malo.com' } }, (x) => { x.resume(); r(x.statusCode); }).end();
  });
  assert.equal(codigo, 403);
});
