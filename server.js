import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { crearAlmacen } from './src/almacen.js';
import { ORDEN_CATEGORIAS } from './src/categorias.js';
import { leerLista, leerTipos } from './src/glovo.js';
import { validarImportacion } from './src/importar.js';
import { unir } from './src/unir.js';

const MIN = 60_000;
const GLOVO_CADUCA = 15 * MIN; // se relee sola al abrir la página
const GLOVO_DESCANSO = 2 * MIN; // ni a mano se relee más a menudo
const TIPOS_CADUCAN = 24 * 60 * MIN;
const TIPOS_REINTENTO = 10 * MIN;
const ESTADO_CADUCA = 90 * MIN; // después ya no afirmamos si está abierto

const ESTATICOS = {
  '/': ['index.html', 'text/html'],
  '/recibir.html': ['recibir.html', 'text/html'],
  '/app.css': ['app.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/recibir.js': ['recibir.js', 'text/javascript'],
  '/marcador.js': ['marcador.js', 'text/javascript'],
  '/icono.svg': ['icono.svg', 'image/svg+xml'],
};
const CABECERAS = {
  'content-security-policy': "default-src 'self'; img-src 'self' https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
};

export function crearServidor({ config, almacen, carpetaWeb, lector = { leerLista, leerTipos } }) {
  const glovo = { error: null, intento: 0, enMarcha: null };
  const tipos = { intento: 0, enMarcha: null };

  async function refrescarGlovo() {
    const { url } = config.plataformas.glovo;
    glovo.intento = Date.now();
    try {
      const { locales, tiposDisponibles } = await lector.leerLista(url);
      await almacen.guardar('glovo', { actualizado: Date.now(), locales, tiposDisponibles });
      glovo.error = null;
    } catch (e) {
      glovo.error = e.name === 'TimeoutError' ? 'Glovo no responde' : e.message;
      console.warn('Glovo:', glovo.error);
    }
  }
  const pedirGlovo = () => (glovo.enMarcha ??= refrescarGlovo().finally(() => { glovo.enMarcha = null; }));

  // Las categorías van aparte y en segundo plano: son muchas páginas y la lista ya se puede enseñar.
  async function pedirTipos() {
    if (tipos.enMarcha || Date.now() - tipos.intento < TIPOS_REINTENTO) return;
    tipos.intento = Date.now();
    const [lista, guardados] = [await almacen.leer('glovo'), await almacen.leer('glovo-tipos')];
    if (!lista?.tiposDisponibles || (guardados && Date.now() - guardados.actualizado < TIPOS_CADUCAN)) {
      if (!lista) tipos.intento = 0;
      return;
    }
    tipos.enMarcha = lector.leerTipos(config.plataformas.glovo.url, lista.tiposDisponibles)
      .then((porLocal) => almacen.guardar('glovo-tipos', { actualizado: Date.now(), porLocal }))
      .catch((e) => console.warn('Categorías de Glovo sin completar:', e.message))
      .finally(() => { tipos.enMarcha = null; });
  }

  async function estado() {
    const ahora = Date.now();
    const fuentes = {};
    const plataformas = {};
    const tiposGlovo = (await almacen.leer('glovo-tipos'))?.porLocal ?? {};
    for (const [id, p] of Object.entries(config.plataformas)) {
      const guardado = await almacen.leer(id);
      const viejo = !guardado || ahora - guardado.actualizado > ESTADO_CADUCA;
      fuentes[id] = (guardado?.locales ?? []).map((l) => ({
        ...l,
        tipos: [...l.tipos, ...(tiposGlovo[l.url] ?? [])],
        ...(viejo && { estado: null, abreA: null }),
      }));
      plataformas[id] = { ...p, automatica: id === 'glovo', actualizado: guardado?.actualizado ?? null, total: fuentes[id].length, error: id === 'glovo' ? glovo.error : null };
    }
    if (ahora - Math.max(plataformas.glovo.actualizado ?? 0, glovo.intento) > GLOVO_CADUCA) pedirGlovo();
    if (!glovo.enMarcha) await pedirTipos();
    return { zona: config.zona, plataformas, actualizando: Boolean(glovo.enMarcha), completando: Boolean(tipos.enMarcha), categorias: ORDEN_CATEGORIAS, locales: unir(fuentes, config) };
  }

  const json = (res, codigo, datos) => {
    res.writeHead(codigo, { ...CABECERAS, 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(datos));
  };

  return createServer(async (req, res) => {
    try {
      const host = req.headers.host ?? '';
      // Solo localhost o una IP: evita que otra web llegue aquí con su propio dominio.
      if (!/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[::1\])(:\d+)?$/.test(host)) return json(res, 403, { error: 'Host no permitido' });
      const { pathname } = new URL(req.url, 'http://local');

      if (req.method === 'GET') {
        if (pathname === '/api/locales') return json(res, 200, await estado());
        if (!Object.hasOwn(ESTATICOS, pathname)) return json(res, 404, { error: 'No existe' });
        const [archivo, tipo] = ESTATICOS[pathname];
        const cuerpo = await readFile(new URL(archivo, carpetaWeb));
        res.writeHead(200, { ...CABECERAS, 'content-type': `${tipo}; charset=utf-8` });
        return res.end(cuerpo);
      }

      if (req.method !== 'POST') return json(res, 405, { error: 'Método no permitido' });
      if (req.headers.origin !== `http://${host}` || !req.headers['content-type']?.startsWith('application/json')) return json(res, 403, { error: 'Petición no permitida' });

      if (pathname === '/api/actualizar') {
        if (Date.now() - glovo.intento > GLOVO_DESCANSO) await pedirGlovo();
        return json(res, 200, await estado());
      }
      if (pathname === '/api/importar') {
        // Las listas solo se cargan desde este ordenador, no desde el resto de la wifi.
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return json(res, 403, { error: 'Solo desde el ordenador donde corre la app' });
        let cuerpo = '';
        for await (const trozo of req) {
          cuerpo += trozo;
          if (cuerpo.length > 1_000_000) return json(res, 413, { error: 'Demasiados datos' });
        }
        let datos;
        try { datos = validarImportacion(JSON.parse(cuerpo)); } catch (e) { return json(res, 400, { error: e instanceof SyntaxError ? 'Datos ilegibles' : e.message }); }
        await almacen.guardar(datos.app, { actualizado: datos.leido, locales: datos.locales });
        return json(res, 200, { app: config.plataformas[datos.app].nombre, total: datos.locales.length });
      }
      return json(res, 404, { error: 'No existe' });
    } catch (e) {
      console.error(e);
      if (!res.headersSent) json(res, 500, { error: 'Error interno' });
      else res.end();
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
  const movil = process.argv.includes('--movil');
  const puerto = config.puerto;
  const abrir = () => {
    if (process.argv.includes('--abrir') && process.platform === 'win32') spawn('explorer', [`http://localhost:${puerto}`], { detached: true, stdio: 'ignore' }).unref();
  };
  const servidor = crearServidor({ config, almacen: crearAlmacen(fileURLToPath(new URL('./datos', import.meta.url))), carpetaWeb: new URL('./public/', import.meta.url) });
  servidor.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `El puerto ${puerto} ya está en uso: puede que la app ya esté abierta en http://localhost:${puerto}` : e.message);
    if (e.code === 'EADDRINUSE') abrir();
    process.exitCode = 1;
  });
  servidor.listen(puerto, movil ? '0.0.0.0' : 'localhost', () => {
    console.log(`Comida a casa: http://localhost:${puerto}`);
    abrir();
    if (!movil) return;
    for (const red of Object.values(networkInterfaces()).flat()) if (red.family === 'IPv4' && !red.internal) console.log(`Desde el móvil (misma wifi): http://${red.address}:${puerto}`);
  });
}
