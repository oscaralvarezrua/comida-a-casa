const estado = document.getElementById('estado');
try {
  const datos = decodeURIComponent(location.hash.slice(1));
  if (!datos) throw new Error('No ha llegado ninguna lista. Pulsa el marcador estando en Just Eat o Uber Eats.');
  const r = await fetch('/api/importar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: datos });
  const { app, total, error } = await r.json();
  if (!r.ok) throw new Error(error);
  location.replace(`/?${new URLSearchParams({ guardado: `${app}: ${total} sitios guardados` })}`);
} catch (e) {
  document.querySelector('h1').textContent = 'No se ha podido guardar';
  estado.textContent = e.message;
}
