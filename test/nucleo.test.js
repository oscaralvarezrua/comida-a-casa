import assert from 'node:assert/strict';
import { test } from 'node:test';
import config from '../config.json' with { type: 'json' };
import { categorizar } from '../src/categorias.js';
import { extraerTiendas, extraerTipos, normalizarTienda } from '../src/glovo.js';
import { validarImportacion } from '../src/importar.js';
import { claveLocal, puntuacion, unir } from '../src/unir.js';

const clave = (n) => claveLocal(n, config.palabrasDeZona);
const local = (nombre, extra = {}) => ({ nombre, url: 'https://x', logo: null, tipos: [], nota: null, envio: null, ...extra });

test('reconoce el mismo local con nombres distintos', () => {
  for (const grupo of [
    ['King Kebab', 'King Doner Kebab'],
    ['Ali Baba', 'Alibaba Doner Kebab'],
    ['Estambul Doner Kebab Villagarcía', 'Estambul Doner Kebab'],
    ["McDonald's®", 'McDonald´s Vilagarcía de Arousa', "McDonald's (Villagarcia)"],
    ["Domino's Pizza Vilagarcia de Arousa", "Domino's Pizza", "Domino's - Villagarcia de Arousa"],
    ['Dolce Vita Villagarcia', 'Dolce Vita', 'Dolce Vita - Vilagarcía'],
    ['Meneo Villa García de Arousa', 'Meneo'],
    ['Pizzeria Do Boludo', 'Do Boludo'],
    ['Petit & Fashion', 'Petit & fashion'],
    ['Burger King Vilanova de Arousa', 'Burger King - Vilanova de Arousa'],
    ['Hibernia', 'HIBERNIA'],
  ]) assert.equal(new Set(grupo.map(clave)).size, 1, `${grupo} -> ${grupo.map(clave)}`);
});

test('no junta locales distintos', () => {
  // "Burger King" y "King Kebab" llegaron a confundirse.
  const nombres = ['King Kebab', 'Burger King', 'Poke Bowl', 'Momen Pizza', 'Do Boludo', 'Dolce Vita', 'El Dorado', 'El Patron del Sabor', 'Cafetería La Ola', 'Pizzería La Vikinga', 'Elite Café Bar', 'Elias tapas & bar', 'Bar tranquilo'];
  assert.equal(new Set(nombres.map(clave)).size, nombres.length);
});

test('une las ofertas de varias apps y respeta mismoLocal', () => {
  const r = unir({
    justeat: [local('Ali Baba', { tipos: ['Kebab'] })],
    glovo: [local('Alibaba Doner Kebab', { tipos: ['pizza'] }), local('Otro Nombre')],
  }, { mismoLocal: [['Ali Baba', 'Otro Nombre']] });
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].ofertas.map((o) => o.app), ['justeat', 'glovo', 'glovo']);
  assert.deepEqual(r[0].categorias, ['Pizza', 'Kebab']);
});

test('unifica las categorías', () => {
  assert.deepEqual(categorizar(['India'], 'SULTAN TURKISH KEBAB'), ['Kebab']);
  assert.deepEqual(categorizar(['Japonesa', 'Sushi']), ['Asiática']);
  assert.deepEqual(categorizar(['Internacional'], 'El Dorado'), ['Otros']);
  assert.deepEqual(categorizar(['Árabe']), ['Kebab']);
  assert.deepEqual(categorizar(['Hamburguesas', 'Parrilla', 'Asado'], 'Burger King'), ['Hamburguesas']);
  assert.deepEqual(categorizar(['Pizza', 'Mediterránea'], 'Luna Di Napoli'), ['Pizza']);
});

test('un solo voto no gana a cientos', () => {
  const de = (valor, votos) => puntuacion([{ nota: { valor, votos, sobre: 5 } }]);
  assert.ok(de(4.8, 593) > de(5, 1));
  assert.equal(puntuacion([{ nota: null }]), null);
});

test('lee las tiendas incrustadas en la página de Glovo', () => {
  const tienda = {
    id: '7', image: {}, title: 'La {Buena}®', slug: 'la-buena', tag: 'Pizza',
    promotions: [{ benefit: '-20%', description: 'con Prime', isPrime: true }, { benefit: '2x1', description: 'en "todo"', isPrime: false }],
    ratings: { score: '98%', votes: '(500+)' }, logo: { lightImage: 'dh:a/b' },
    deliveryFee: { baseFee: '0,49 €', isFreeDeliveryFee: true }, metadata: { deliveryFee: 0.49 },
    availability: { status: 'CLOSED', description: 'Cerrado hasta las 19:30' },
  };
  const datos = JSON.stringify({ lista: [tienda] });
  const html = `<script>self.__next_f.push([1,${JSON.stringify(datos.slice(0, 60))}])</script><script>self.__next_f.push([1,${JSON.stringify(datos.slice(60))}])</script><a href="/x/categories/comida_1?type=pizza_34701">`;
  const [t] = extraerTiendas(html);
  const l = normalizarTienda(t, 'https://glovoapp.com/es/es/z');
  assert.deepEqual(extraerTipos(html), new Map([['pizza', 'pizza_34701']]));
  assert.equal(l.nombre, 'La {Buena}');
  assert.equal(l.url, 'https://glovoapp.com/es/es/z/stores/la-buena');
  assert.deepEqual(l.nota, { valor: 98, sobre: 100, votos: 500, masDe: true });
  assert.deepEqual([l.envio, l.envioPromo, l.estado, l.abreA, l.oferta], [0.49, 0, 'cerrado', '19:30', '2x1 en "todo"']);
});

test('la importación descarta enlaces ajenos y valores raros', () => {
  const ok = { nombre: 'Bueno', url: 'https://www.just-eat.es/restaurants-bueno/menu', envio: 1, minutos: [10, 20], logo: 'https://malo.com/x.png', estado: 'raro' };
  const r = validarImportacion({ app: 'justeat', locales: [ok, { ...ok, url: 'https://malo.com/' }, { ...ok, url: 'javascript:alert(1)' }, null] });
  assert.equal(r.locales.length, 1);
  assert.deepEqual([r.locales[0].logo, r.locales[0].estado, r.locales[0].envio], [null, null, 1]);
  for (const malo of [null, {}, { app: 'glovo', locales: [] }, { app: '__proto__', locales: [] }, { app: 'justeat', locales: [] }]) assert.throws(() => validarImportacion(malo));
});
