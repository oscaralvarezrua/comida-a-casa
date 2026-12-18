# Comida a casa

Todos los sitios que reparten en Vilagarcía de Arousa, juntando Just Eat, Glovo y Uber Eats en una sola página. El pedido se hace siempre en la web de cada app.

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

## Para desarrollar

`npm start` la arranca, `npm run movil` la abre a la wifi y `npm test` pasa las pruebas. Los datos se guardan en `datos/`.
