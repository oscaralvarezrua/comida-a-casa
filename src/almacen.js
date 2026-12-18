import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function crearAlmacen(carpeta) {
  return {
    async leer(nombre) {
      try {
        return JSON.parse(await readFile(join(carpeta, `${nombre}.json`), 'utf8'));
      } catch {
        return null;
      }
    },
    // Escribe en un temporal y renombra: un corte a medias no estropea lo guardado.
    async guardar(nombre, datos) {
      await mkdir(carpeta, { recursive: true });
      const destino = join(carpeta, `${nombre}.json`);
      await writeFile(`${destino}.tmp`, JSON.stringify(datos, null, 1));
      await rename(`${destino}.tmp`, destino);
    },
  };
}
