/* ============================================================
   Carte Leaflet : villes du continent choisi, camion, itinéraire.
   Tuiles OSM mises en cache (IndexedDB) par map-tiles.js.
   ============================================================ */

import { S } from './store.js';
import { ALL_WORLD_CITIES, CONTINENTS, continentById } from './continents.js';
import { countryName } from './data.js';
import { countryFlagSVG } from './country-flags.js';
import { formatGameDateTime } from './clock.js';
import { bearingOnRoute, pointOnRoute } from './routing.js';
import { createCachedTileLayer, prefetchTilesAround, preloadRegionTiles } from './map-tiles.js';
import { createVectorMapLayer, createVectorBackgroundLayer } from './map-vector.js';

const TILE_URL = 'https://tile.openstreetmap.de/{z}/{x}/{y}.png';

/* Carte OSM classique (tuiles raster), comme Euro Coach Manager.
   Les packs PMTiles restent dans le projet : passer à true pour
   basculer sur le rendu vectoriel hors ligne. */
const USE_VECTOR_MAP = false;
const MAX_ZOOM = 7;
const VECTOR_MAPS = {
  europe: 'assets/maps/europe.pmtiles',
  america: 'assets/maps/america.pmtiles',
  asia: 'assets/maps/asia.pmtiles',
  africa: 'assets/maps/africa.pmtiles',
  oceania: 'assets/maps/oceania.pmtiles'
};
const WORLD_VECTOR_URL = 'assets/maps/world.pmtiles';
const WORLD_BOUNDS = L.latLngBounds([[-58, -180], [82, 180]]);

/* Camion vu de dessus : le cab est en haut, la remorque derrière.
   Le bloc est pivoté selon le cap réel de l'itinéraire. */
const TRUCK_SVG = `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
  <path d="M11 4h18v12.5H11z" fill="currentColor"/>
  <rect x="14" y="6.8" width="12" height="4.4" rx="1.4" fill="#0f172a" opacity=".28"/>
  <rect x="11" y="17.5" width="18" height="18" rx="3.2" fill="currentColor"/>
  <rect x="14.3" y="20.5" width="11.4" height="11.5" rx="1.6" fill="#0f172a" opacity=".14"/>
  <rect x="7.6" y="5" width="2.8" height="6.2" rx="1.2" fill="#0f172a" opacity=".72"/>
  <rect x="29.6" y="5" width="2.8" height="6.2" rx="1.2" fill="#0f172a" opacity=".72"/>
  <rect x="7.6" y="26.5" width="2.8" height="6.8" rx="1.2" fill="#0f172a" opacity=".78"/>
  <rect x="29.6" y="26.5" width="2.8" height="6.8" rx="1.2" fill="#0f172a" opacity=".78"/>
  <clipPath id="truckTrailer"><rect x="11" y="17.5" width="18" height="18" rx="3.2"/></clipPath>
  <g clip-path="url(#truckTrailer)" opacity=".18">
    <rect x="17" y="17.5" width="2" height="18" fill="#0f172a"/>
    <rect x="23" y="17.5" width="2" height="18" fill="#0f172a"/>
  </g>
  <circle cx="13.2" cy="5.4" r="1.15" fill="#fde68a"/>
  <circle cx="26.8" cy="5.4" r="1.15" fill="#fde68a"/>
</svg>`;

function cityTier(city) {
  if (!city) return 3;
  if (S.truck && city.name === S.truck.city) return 1;
  if (S.company && city.name === S.company.homeCity) return 1;
  if (!city.country) return 2;              // villes françaises
  return city.tier || 3;
}

function cityPopup(city) {
  const country = countryName(city);
  const region = city.region && city.region !== country ? city.region : '';
  const activeContinent = !S.company || city.continent === S.company.continent;

  if (!activeContinent) {
    return `
      <div class="city-popup">
        <div class="city-popup__name">${city.name}</div>
        ${region ? `<div class="city-popup__region">${region}</div>` : ''}
        <div class="city-popup__country">${countryFlagSVG(city.country, 11)} ${country}</div>
        <div class="city-popup__row"><span>Zone d’opération</span><b>Hors continent</b></div>
        <p style="margin:6px 0 0;font-size:9px;color:#94a3b8;line-height:1.4;">
          Ce continent n’est pas celui de votre partie.
        </p>
      </div>`;
  }

  const fromHere = S.truck && S.truck.city === city.name;
  const offersHere = S.offers.filter(offer => offer.fromName === city.name).length;
  return `
    <div class="city-popup">
      <div class="city-popup__name">${city.name}</div>
      ${region ? `<div class="city-popup__region">${region}</div>` : ''}
      <div class="city-popup__country">${countryFlagSVG(city.country, 11)} ${country}</div>
      ${fromHere ? `<div class="city-popup__row"><span>Votre camion</span><b>sur place</b></div>` : ''}
      ${offersHere ? `<div class="city-popup__row"><span>Offres de fret</span><b>${offersHere}</b></div>` : ''}
      <div class="city-popup__row"><span>Distance depuis le camion</span><b>${distanceLabel(city)}</b></div>
    </div>`;
}

function distanceLabel(city) {
  if (!S.truck || !S.continent) return '—';
  const base = S.continent.cities.find(item => item.name === S.truck.city);
  if (!base) return '—';
  const km = haversineKm(base.coords, city.coords);
  return `${Math.round(km).toLocaleString('fr-FR')} km`;
}

function haversineKm(a, b) {
  const R = 6371;
  const dLat = (b[0] - a[0]) * Math.PI / 180;
  const dLng = (b[1] - a[1]) * Math.PI / 180;
  const lat1 = a[0] * Math.PI / 180;
  const lat2 = b[0] * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* Relie chaque ville à ses deux voisines les plus proches.
   Cela complète le réseau routier réel, très sparse au zoom régional,
   avec un maillage pointillé dans le même style. */
function buildCityNetwork() {
  if (!S.layers.network || !S.continent) return;
  S.layers.network.clearLayers();
  const cities = S.continent.cities;
  const continentId = S.company && S.company.continent;
  const maxKm = ({ africa: 600, europe: 250, america: 350, asia: 350, oceania: 600 })[continentId] || 350;
  const excludedCountries = new Set(['CV', 'ST']);
  const edges = new Set();

  for (const city of cities) {
    const nearest = cities
      .filter(other => other.name !== city.name && !excludedCountries.has(other.country))
      .map(other => ({ city: other, km: haversineKm(city.coords, other.coords) }))
      .filter(item => item.km <= maxKm)
      .sort((a, b) => a.km - b.km)
      .slice(0, 4);

    for (const { city: other } of nearest) {
      const key = [city.name, other.name].sort().join('|');
      if (edges.has(key)) continue;
      edges.add(key);
      L.polyline([city.coords, other.coords], {
        color: '#b9a8c9',
        weight: 1,
        opacity: 0.62,
        dashArray: '2 4',
        interactive: false
      }).addTo(S.layers.network);
    }
  }
}

export function createCityMarker(city) {
  const tier = cityTier(city);
  const hq = S.company && S.company.homeCity === city.name;

  if (tier === 1) {
    return L.marker(city.coords, {
      icon: L.divIcon({
        className: 'city-dot-marker',
        html: `<div class="city-dot ${hq ? 'city-dot--hq' : ''}" style="--city-color:${city.color || '#6366f1'}"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      }),
      keyboard: false,
      riseOnHover: true
    }).bindPopup(() => cityPopup(city)).bindTooltip(city.name, {
      direction: 'top', offset: [0, -8], className: 'city-dot-label', opacity: 1
    });
  }

  return L.circleMarker(city.coords, {
    radius: tier === 2 ? 4 : 3,
    color: city.color || '#6366f1',
    weight: tier === 2 ? 1.6 : 1.3,
    fillColor: '#ffffff',
    fillOpacity: 1,
    opacity: 0.95
  }).bindPopup(() => cityPopup(city)).bindTooltip(city.name, {
    direction: 'top', offset: [0, -6], className: 'city-dot-label', opacity: 1
  });
}

function truckIcon(moving, bearing = 0) {
  return L.divIcon({
    className: '',
    html: `<div class="truck-marker ${moving ? 'truck-marker--moving' : 'truck-marker--idle'}" title="Votre camion">
      <span class="truck-marker__pulse"></span>
      <span class="truck-marker__disc">
        <span class="truck-marker__vehicle" style="transform:rotate(${Math.round(bearing)}deg)">${TRUCK_SVG}</span>
      </span>
      <span class="truck-marker__status"></span>
    </div>`,
    iconSize: [46, 46],
    iconAnchor: [23, 23],
    popupAnchor: [0, -27]
  });
}

function truckBearing() {
  const mission = S.mission;
  if (!mission || !mission.route || mission.phase !== 'driving') return 0;
  return bearingOnRoute(mission.route, mission.route.distanceKm * missionRatio());
}

export function initMap() {
  const element = document.getElementById('france-map');
  if (!element || S.map) return;

  const continent = continentById(S.company && S.company.continent);
  S.continent = continent;
  const bounds = L.latLngBounds(continent.bounds);
  const southWest = bounds.getSouthWest();
  const northEast = bounds.getNorthEast();
  /* Europe + 2° de marge : évite les bords vides sans laisser filer
     la carte vers l'Afrique ou le Moyen-Orient. */
  const mapLimit = L.latLngBounds(
    [southWest.lat - 2, southWest.lng - 2],
    [northEast.lat + 2, northEast.lng + 2]
  );
  const homeName = (S.truck && S.truck.city) || (S.company && S.company.homeCity);
  const startCity = continent.cities.find(city => city.name === homeName)
    || { coords: [49.5, 8] };

  S.map = L.map(element, {
    zoomControl: false,
    scrollWheelZoom: true,
    preferCanvas: true,
    maxBounds: mapLimit,
    maxBoundsViscosity: 1.0,
    minZoom: 5,
    maxZoom: MAX_ZOOM,
    zoomSnap: 0.5
  });
  element.style.backgroundColor = '#aad3df';

  const loading = document.createElement('div');
  loading.className = 'map-loading';
  loading.innerHTML = `<div class="map-loading__box"><span class="map-loading__spinner"></span><span>Chargement de la carte</span></div>`;
  (element.parentElement || element).appendChild(loading);
  const hideLoading = () => loading.classList.add('hidden');
  setTimeout(hideLoading, 3500);

  /* Chaque continent utilise son pack vectoriel PMTiles local (hors ligne).
     Si le moteur vectoriel manque ou si le pack ne se charge pas,
     la carte bascule automatiquement sur les tuiles OSM en cache. */
  const vectorUrl = VECTOR_MAPS[continent.id];
  let vectorReady = false;

  const addRasterLayers = () => {
    /* Fond grossier : évite les carrés blancs pendant les déplacements. */
    createCachedTileLayer(TILE_URL, {
      minZoom: 4, maxZoom: MAX_ZOOM, maxNativeZoom: 4,
      updateWhenIdle: false, updateWhenZooming: false,
      keepBuffer: 2, fadeAnimation: false, opacity: 1, zIndex: 0
    }).addTo(S.map);

    const detail = createCachedTileLayer(TILE_URL, {
      maxZoom: MAX_ZOOM,
      updateWhenIdle: false,
      updateWhenZooming: true,
      keepBuffer: 8,
      fadeAnimation: false,
      zIndex: 1,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
    });
    detail.addTo(S.map);
    detail.once('load', hideLoading);

    let prefetchTimer = 0;
    S.map.on('moveend', () => {
      clearTimeout(prefetchTimer);
      prefetchTimer = setTimeout(() => prefetchTilesAround(S.map, TILE_URL, { pad: 0.4, limit: 60 }), 700);
    });
  };

  if (USE_VECTOR_MAP && window.protomapsL && vectorUrl) {
    try {
      const background = createVectorBackgroundLayer(WORLD_VECTOR_URL);
      if (background) {
        S.vectorBackgroundLayer = background;
        background.addTo(S.map);
      }

      const layer = createVectorMapLayer(vectorUrl, continent.bounds);
      if (layer) {
        S.vectorLayer = layer;
        layer.addTo(S.map);
        layer.once('load', () => {
          vectorReady = true;
          hideLoading();
        });
        /* Filet de sécurité : pack illisible (fichier absent, Range refusé) → tuiles. */
        setTimeout(() => {
          if (vectorReady) return;
          try {
            if (S.vectorLayer) S.map.removeLayer(S.vectorLayer);
            if (S.vectorBackgroundLayer) S.map.removeLayer(S.vectorBackgroundLayer);
          } catch (error) { /* déjà retiré */ }
          S.vectorLayer = null;
          S.vectorBackgroundLayer = null;
          addRasterLayers();
        }, 6000);
      } else {
        addRasterLayers();
      }
    } catch (error) {
      S.vectorLayer = null;
      S.vectorBackgroundLayer = null;
      addRasterLayers();
    }
  } else {
    addRasterLayers();
  }

  S.layers.citiesMajor = L.layerGroup().addTo(S.map);
  S.layers.cities = L.layerGroup();
  S.layers.citiesSecondary = L.layerGroup();
  S.layers.citiesOther = L.layerGroup().addTo(S.map);
  S.layers.route = L.layerGroup().addTo(S.map);

  S.cityMarkers.clear();
  CONTINENTS.forEach(other => {
    if (other.id === continent.id) {
      other.cities.forEach(city => {
        const marker = createCityMarker(city);
        const tier = cityTier(city);
        const layer = tier === 1
          ? S.layers.citiesMajor
          : tier === 2
            ? S.layers.cities
            : S.layers.citiesSecondary;
        marker.addTo(layer);
        S.cityMarkers.set(city.name, marker);
      });
      return;
    }
    other.cities.filter(city => (city.tier || 4) === 1).forEach(city => {
      L.circleMarker(city.coords, {
        radius: 2.4,
        color: '#94a3b8',
        weight: 1,
        fillColor: '#ffffff',
        fillOpacity: 0.9,
        opacity: 0.75
      })
        .bindTooltip(`${city.name} · hors zone`, {
          direction: 'top', offset: [0, -4], className: 'city-dot-label', opacity: 1
        })
        .bindPopup(() => cityPopup(city))
        .addTo(S.layers.citiesOther);
    });
  });

  const syncCityLayers = () => {
    const zoom = S.map.getZoom();
    const withMid = zoom >= 4.5;
    const withSecondary = zoom >= 6.5;

    if (withMid && !S.map.hasLayer(S.layers.cities)) S.layers.cities.addTo(S.map);
    if (!withMid && S.map.hasLayer(S.layers.cities)) S.map.removeLayer(S.layers.cities);
    if (withSecondary && !S.map.hasLayer(S.layers.citiesSecondary)) S.layers.citiesSecondary.addTo(S.map);
    if (!withSecondary && S.map.hasLayer(S.layers.citiesSecondary)) S.map.removeLayer(S.layers.citiesSecondary);
  };
  S.map.on('zoomend', syncCityLayers);
  syncCityLayers();

  S.map.setView(startCity.coords, 5.5, { animate: false });

  setTimeout(() => {
    S.map.invalidateSize();
    if (S.mission && S.mission.route) {
      S.map.fitBounds(L.latLngBounds(S.mission.route.coords), { padding: [42, 42], maxZoom: 8, animate: false });
      S.routeFocused = true;
    } else {
      S.map.setView(startCity.coords, 5.5, { animate: false });
    }
    if (!S.vectorLayer) {
      prefetchTilesAround(S.map, TILE_URL, { pad: 0.4, limit: 50 });
      preloadRegionTiles(S.map, TILE_URL, { bounds, minZoom: 3, maxZoom: 4, limit: 120 });
    }
  }, 250);

  refreshTruckMarker();
  S.mapReady = true;
}

/* Affiche un pointillé vers chaque destination disponible. */
export function drawOfferRoutes() {
  if (!S.map || !S.layers.offerRoutes || !S.continent || !S.truck) return;
  S.layers.offerRoutes.clearLayers();
  if (S.mission) return;

  const base = S.continent.cities.find(city => city.name === S.truck.city);
  if (!base) return;

  for (const offer of S.offers || []) {
    const destination = S.continent.cities.find(city => city.name === offer.toName);
    if (!destination) continue;
    L.polyline([base.coords, destination.coords], {
      color: '#b9a8c9',
      weight: 1.2,
      opacity: 0.72,
      dashArray: '3 5',
      interactive: false
    }).addTo(S.layers.offerRoutes);
  }
}

export function refreshTruckMarker() {
  if (!S.map || !S.truck) return;
  const mission = S.mission;
  const moving = !!(mission && mission.phase === 'driving');

  if (!S.truckMarker) {
    S.truckMarker = L.marker(positionOfTruck(), {
      icon: truckIcon(moving, truckBearing()),
      zIndexOffset: 2000,
      riseOnHover: true,
      title: 'Votre camion'
    }).addTo(S.map);
    S.truckMarker.bindPopup(truckPopup);
    S.truckMarker.bindTooltip(
      () => (S.mission ? `En route · ${S.mission.offer.toName}` : 'Votre camion'),
      { direction: 'top', offset: [0, -29], className: 'truck-marker-tooltip', opacity: 1 }
    );
  } else {
    S.truckMarker.setIcon(truckIcon(moving, truckBearing()));
    S.truckMarker.setLatLng(positionOfTruck());
  }
}

export function updateTruckPosition() {
  if (!S.map || !S.truckMarker) return;
  S.truckMarker.setLatLng(positionOfTruck());
  const element = S.truckMarker.getElement();
  const vehicle = element && element.querySelector('.truck-marker__vehicle');
  if (vehicle) vehicle.style.transform = `rotate(${Math.round(truckBearing())}deg)`;
}

function positionOfTruck() {
  const mission = S.mission;
  if (mission && mission.route && mission.phase === 'driving') {
    const ratio = missionRatio();
    const km = mission.route.distanceKm * ratio;
    const point = pointOnRoute(mission.route, km);
    if (point) return point;
  }
  if (mission && mission.route && mission.phase === 'loading') {
    return mission.route.coords[0];
  }
  const city = S.continent && S.continent.cities.find(item => item.name === (S.truck && S.truck.city));
  return city ? city.coords : [46.6, 2.4];
}

export function missionRatio(mission = S.mission) {
  if (!mission) return 0;
  const start = mission.departAt;
  const end = mission.arriveAt;
  if (S.gameMinutes <= start) return 0;
  if (S.gameMinutes >= end) return 1;
  return (S.gameMinutes - start) / Math.max(1, end - start);
}

function truckPopup() {
  if (!S.truck) return '';
  const mission = S.mission;
  const city = S.continent && S.continent.cities.find(item => item.name === S.truck.city);
  return `
    <div class="city-popup">
      <div class="city-popup__name">${S.truck.model}</div>
      <div class="city-popup__region">${S.truck.plate} · ${city ? city.name : '—'}</div>
      ${mission ? `
        <div class="city-popup__row"><span>Mission</span><b>${mission.offer.fromName} → ${mission.offer.toName}</b></div>
        <div class="city-popup__row"><span>Progression</span><b>${Math.round(missionRatio() * 100)} %</b></div>
        <div class="city-popup__row"><span>Arrivée estimée</span><b>${formatGameDateTime(mission.arriveAt)}</b></div>
      ` : `<div class="city-popup__row"><span>Statut</span><b>Disponible</b></div>`}
    </div>`;
}

export function drawMissionRoute() {
  if (!S.map) return;
  S.layers.route.clearLayers();
  S.routeLine = null;
  const mission = S.mission;
  if (!mission || !mission.route) return;

  L.polyline(mission.route.coords, {
    color: '#ffffff', weight: 5, opacity: 0.9, lineCap: 'round', smoothFactor: 0, interactive: false
  }).addTo(S.layers.route);

  S.routeLine = L.polyline(mission.route.coords, {
    color: '#2563eb', weight: 2.2, opacity: 0.95, lineCap: 'round', smoothFactor: 0, interactive: false
  }).addTo(S.layers.route);

  const start = mission.route.coords[0];
  const end = mission.route.coords[mission.route.coords.length - 1];
  L.circleMarker(start, {
    radius: 4, color: '#047857', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false
  }).addTo(S.layers.route);
  L.circleMarker(end, {
    radius: 4, color: '#1d4ed8', weight: 1.5, fillColor: '#60a5fa', fillOpacity: 1, interactive: false
  }).addTo(S.layers.route);

  refreshTruckMarker();
  updateTruckPosition();
}

export function focusMission() {
  if (!S.map) return;
  if (S.mission && S.mission.route) {
    S.map.fitBounds(L.latLngBounds(S.mission.route.coords), { padding: [42, 42], maxZoom: 8 });
  } else if (S.truck) {
    focusCity(S.truck.city, 7);
  }
}

export function focusContinent() {
  if (!S.map || !S.continent) return;
  /* La carte vient peut-être d'être affichée : on force sa taille avant
     de calculer le cadrage, sinon le zoom peut partir au maximum. */
  S.map.invalidateSize();
  setTimeout(() => {
    S.map.fitBounds(L.latLngBounds(S.continent.bounds), { padding: [24, 24], animate: true });
  }, 60);
}

export function focusCity(name, zoom = 6) {
  const city = (S.continent && S.continent.cities.find(item => item.name === name))
    || ALL_WORLD_CITIES.find(item => item.name === name);
  if (!city || !S.map) return;
  S.map.setView(city.coords, zoom, { animate: true });
}

export function invalidateMap() {
  if (S.map) setTimeout(() => S.map.invalidateSize(), 80);
}

