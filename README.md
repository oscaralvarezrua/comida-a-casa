# Comida a casa

Todos los sitios que reparten en Vilagarcía de Arousa, juntando Just Eat, Glovo y Uber Eats en una sola página. El pedido se hace siempre en la web de cada app.

![Lista de pizzerías y kebabs con el precio de envío de cada app y el más barato en verde](docs/captura.png)

- Filtros por tipo de comida, por app y por abierto ahora, con buscador.
- Orden por valoración, envío, rapidez o nombre.
- Una fila por local y una columna por app, con el envío más barato marcado.
- Adaptada a móvil, con modo claro y oscuro.

Hecha con Node.js, HTML, CSS y JavaScript, sin dependencias.

Necesita Node 22 o superior. No hay que instalar nada más.

## Abrirla

- **En el ordenador:** doble clic en `Abrir Comida a casa.bat`. Se abre en http://localhost:4321. Deja abierta la ventana negra mientras la uses.
- **También desde el móvil (misma wifi):** doble clic en `Abrir tambien para el movil.bat` y escribe en el móvil la dirección que aparece. Windows puede pedir permiso para la red: acepta solo redes privadas.

## De dónde salen los datos

| App | Cómo se actualiza |
| --- | --- |
| Glovo | Sola, al abrir la página si la lista tiene más de 15 minutos |
| Just Eat y Uber Eats | Con el botón de marcadores, porque bloquean los programas automáticos |

Para Just Eat y Uber Eats, pulsa **Actualizar listas** y arrastra **Enviar a Comida a casa** a la barra de marcadores (solo la primera vez). Después abre la página de tu zona en cada app y pulsa ese marcador. Copia únicamente la lista de restaurantes que ves y la guarda en este ordenador.

## Cosas que conviene saber

- El envío de Glovo es el normal; si pone "gratis en promoción", puede depender de tu cuenta.
- Uber Eats no enseña envío, tiempo ni horario sin dirección.
- Si una lista tiene más de 90 minutos, la app deja de decir si el sitio está abierto.
- "Mejor valorados" junta las notas de las apps y tiene en cuenta cuántos votos hay.
- Es para uso personal. Las condiciones de estas webs pueden limitar la copia de datos: no la publiques sin revisarlas.

## Ajustes (`config.json`)

- `zona`, `plataformas` y `palabrasDeZona`: para cambiar de pueblo.
- `mismoLocal`: si un sitio sale dos veces con nombres distintos, únelo así: `[["Nombre en una app", "Nombre en otra"]]`.

Tras cambiarlo, cierra la ventana negra y vuelve a abrir la app.

## Cómo funciona por dentro

```
Glovo ──────────────── src/glovo.js ─────┐
                                         ├─ datos/ ─ src/unir.js ─ server.js ─ public/
Just Eat, Uber Eats ─ public/marcador.js ┘
                      + src/importar.js
```

**El mismo local con nombres distintos.** "McDonald's®", "McDonald´s Vilagarcía de Arousa" y "McDonald's (Villagarcia)" son el mismo sitio. [`src/unir.js`](src/unir.js) quita tildes, signos, el nombre del pueblo y palabras genéricas como "doner" o "pizzería", y compara lo que queda. El riesgo es pasarse: si también se ignora "burger", "Burger King" y "King Kebab" acaban siendo el mismo local. Hay una prueba para ese caso.

**Valoraciones comparables.** Just Eat puntúa sobre 5 y Glovo en porcentaje. Se pasan a la misma escala y se aplica una media ajustada por número de votos: cada local parte de una nota neutra que pesa como 15 votos. Así, un 5 con un solo voto no supera a un 4,8 con cientos.

**Datos incrustados en vez de HTML.** Glovo incluye los datos de cada local en los bloques con los que Next.js hidrata la página. [`src/glovo.js`](src/glovo.js) los reconstruye y extrae de ahí, sin depender de clases CSS que cambian a menudo. Las categorías se leen despacio y en segundo plano, una vez al día.

**Respetar los bloqueos.** Just Eat y Uber Eats rechazan los navegadores automáticos. En lugar de intentar saltárselo, un marcador copia la lista que el usuario ya tiene abierta y la pasa a la app.

**No afirmar lo que no se sabe.** Cada lista muestra su antigüedad, los horarios caducan a los 90 minutos y, si Glovo falla, se conserva la última lectura y se avisa.

**Seguridad.** El servidor solo escucha en el propio ordenador salvo que se pida lo contrario, comprueba `Host` y `Origin`, valida todo lo que recibe y solo admite enlaces de cada plataforma. La web usa una política CSP y no inserta texto ajeno como HTML.

## Para desarrollar

`npm start` la arranca, `npm run movil` la abre a la wifi y `npm test` pasa las 12 pruebas (unión de locales, categorías, valoración, lectura de Glovo, validación y servidor), que no necesitan conexión. Los datos se guardan en `datos/`.
