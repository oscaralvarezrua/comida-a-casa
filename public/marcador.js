// Código del botón de marcadores. Se ejecuta en la página de Just Eat o Uber Eats
// que tienes abierta, copia la lista que estás viendo y la lleva a tu app local.
// Debe ser autocontenido: se convierte en texto para el enlace javascript:.
export function capturar(destino) {
  const host = location.hostname;
  let app;
  let locales;
  if (host === 'www.just-eat.es') {
    app = 'justeat';
    let datos = {};
    try {
      datos = JSON.parse(document.getElementById('__NEXT_DATA__').textContent).props.appProps.preloadedState.discovery.restaurantList.restaurantData;
    } catch { /* se avisa abajo */ }
    locales = Object.values(datos).filter((r) => r.isDelivery && !r.isTestRestaurant).map((r) => {
      const tarifa = r.deliveryFees && r.deliveryFees.byMinOrder;
      const rebaja = r.deliveryFees && r.deliveryFees.numBands > 1 ? r.deliveryFees.byMaxOrder : null;
      const eta = r.deliveryEtaMinutes;
      const entrega = (r.availability && r.availability.delivery) || {};
      const desde = entrega.nextAvailability && entrega.nextAvailability.from;
      return {
        nombre: r.name,
        url: location.origin + '/restaurants-' + r.uniqueName + '/menu',
        logo: r.logoUrl,
        tipos: r.cuisines.map((c) => c.name),
        nota: r.rating && r.rating.count ? { valor: r.rating.starRating, votos: r.rating.count } : null,
        envio: tarifa ? tarifa.fee / 100 : null,
        envioRebajado: rebaja && rebaja.fee < tarifa.fee ? { envio: rebaja.fee / 100, desde: rebaja.minimumAmount / 100 } : null,
        minimo: tarifa ? tarifa.minimumAmount / 100 : null,
        minutos: eta ? [eta.rangeLower, eta.rangeUpper] : null,
        estado: r.isTemporarilyOffline ? 'cerrado' : r.isOpenNowForDelivery ? 'abierto' : r.isOpenNowForPreorder ? 'programable' : 'cerrado',
        abreA: !r.isOpenNowForDelivery && desde ? desde.slice(11, 16) : null,
        oferta: (r.deals && r.deals[0] && r.deals[0].description) || null,
      };
    });
  } else if (host === 'www.ubereats.com') {
    app = 'ubereats';
    const vistos = new Set();
    locales = [];
    for (const a of document.querySelectorAll('a[href*="/store/"]')) {
      const titulo = a.querySelector('h3');
      if (a.hostname !== host || !titulo || vistos.has(a.pathname)) continue;
      vistos.add(a.pathname);
      const lineas = a.innerText.split('\n').map((l) => l.trim()).filter(Boolean);
      const tipos = lineas.find((l) => l.includes('•'));
      const oferta = lineas[0] !== titulo.innerText.trim() ? lineas[0] : null;
      const img = a.querySelector('img');
      locales.push({ nombre: titulo.innerText.trim(), url: a.origin + a.pathname, logo: img && img.src, tipos: tipos ? tipos.split('•').map((t) => t.trim()) : [], oferta });
    }
  } else {
    alert('Este botón funciona en la página de tu zona de Just Eat o de Uber Eats.');
    return;
  }
  if (!locales.length) {
    alert('No veo ningún restaurante en esta página. Recárgala y comprueba que sale la lista de tu zona.');
    return;
  }
  location.href = destino + '#' + encodeURIComponent(JSON.stringify({ app, leido: Math.round(performance.timeOrigin), locales }));
}

export const enlaceMarcador = (destino) => 'javascript:' + encodeURIComponent(`(${capturar})(${JSON.stringify(destino)})`);
