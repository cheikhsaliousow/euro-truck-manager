/* ============================================================
   Carte Leaflet : villes du continent choisi, camion, itinéraire.
   Tuiles OSM mises en cache (IndexedDB) par map-tiles.js.
   ============================================================ */

import { S } from './store.js';
import { ALL_WORLD_CITIES, CONTINENTS, continentById } from './continents.js';
import { countryName } from './data.js';
import { countryFlagSVG } from './country-flags.js';
import { formatGameDateTime } from './clock.js';
import { pointOnRoute } from './routing.js';
import { createCachedTileLayer, prefetchTilesAround, preloadRegionTiles } from './map-tiles.js';
import { createVectorMapLayer, createVectorBackgroundLayer } from './map-vector.js';
import { ensureSites, siteById, stationFuelPrice } from './sites.js';
import { stopPlanForSite } from './mission-stops.js';
import { instantFinishCoinCost } from './trip-cost.js';
import { escapeHtml as esc } from './utils.js';

const TILE_URLS = [
  'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  'https://tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png'
];
const TILE_URL = TILE_URLS[0];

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

/* Camion de profil, dans un badge rond comme le bus d'Euro Coach. */
const TRUCK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="2.4" y="6.3" width="10.8" height="8.6" rx="1.5"/>
  <path d="M13.2 9h3.4l3.2 3.1v2.8h-6.6z"/>
  <path d="M15.2 10.4h1.5l1.7 1.7h-3.2z" fill="currentColor" stroke="none" opacity=".5"/>
  <circle cx="6.6" cy="16.9" r="1.8"/>
  <circle cx="17.4" cy="16.9" r="1.8"/>
  <path d="M8.6 16.9h6.6" opacity=".55"/>
</svg>`;

const STATION_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="4" y="3" width="9" height="18" rx="1.6"/>
  <path d="M6.5 6.5h4"/>
  <path d="M13 8h3l3 3v8a2 2 0 0 1-4 0v-4h-2"/>
  <path d="M6.5 15.5h4"/>
</svg>`;

const GARAGE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.2-2.2z"/>
  <path d="M6.5 18.5 5 20"/>
</svg>`;

/* Hangar du dépôt : un seul point d'entrée pour tous les véhicules de la base. */
const HANGAR_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35a2 2 0 0 1 1.26-1.85l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
  <path d="M6 18h12"/>
  <path d="M6 14h12"/>
  <path d="M6 10h12"/>
</svg>`;

/* Remorque, pour distinguer les lignes du hangar. */
const TRAILER_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="2" y="7" width="16" height="8" rx="1.5"/>
  <path d="M18 10h3v5h-3"/>
  <circle cx="7" cy="17" r="1.6"/>
  <circle cx="16" cy="17" r="1.6"/>
</svg>`;

const COIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="12" cy="12" r="9"/>
  <path d="M12 7v10"/>
  <path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>
</svg>`;

function cityTier(city) {
  if (!city) return 3;
  if (S.truck && city.name === S.truck.city) return 1;
  if (S.company && city.name === S.company.homeCity) return 1;
  if (!city.country) return 2;              // villes françaises
  return city.tier || 3;
}

function cityPhotoSlug(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[ß]/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .replace(/[đĐ]/g, 'd')
    .replace(/[ðÐ]/g, 'd')
    .replace(/[þÞ]/g, 'th')
    .replace(/[ı]/g, 'i')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cityInitials(name) {
  const words = String(name || '').trim().split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) return ((words[0][0] || '') + (words[1][0] || '')).toUpperCase();
  return String(name || '').slice(0, 2).toUpperCase();
}

/* Photo de la ville : les images embarquées viennent d'Euro Coach Manager. */
function cityPhotoBlock(city) {
  const slug = cityPhotoSlug(city.name);
  return `<div class="city-popup__photo">
        <img src="assets/cities/${slug}.webp" alt="${city.name}" loading="lazy"
          onerror="this.closest('.city-popup__photo').classList.add('is-empty');this.remove();">
        <span class="city-popup__initials">${cityInitials(city.name)}</span>
      </div>`;
}

function cityPopup(city) {
  const country = countryName(city);
  const region = city.region && city.region !== country ? city.region : '';
  const activeContinent = !S.company || city.continent === S.company.continent;

  if (!activeContinent) {
    return `
      <div class="city-popup">
        ${cityPhotoBlock(city)}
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
      ${cityPhotoBlock(city)}
      <div class="city-popup__name">${city.name}</div>
      ${region ? `<div class="city-popup__region">${region}</div>` : ''}
      <div class="city-popup__country">${countryFlagSVG(city.country, 11)} ${country}</div>
      ${fromHere ? `<div class="city-popup__row"><span>Un camion</span><b>sur place</b></div>` : ''}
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

function siteIcon(sites) {
  const station = sites.find(site => site.kind === 'station') || null;
  const garage = sites.find(site => site.kind === 'garage') || null;
  const primary = station || garage;
  const compact = sites.every(site => Number(site.tier) >= 2);
  const size = compact ? 22 : 26;
  const color = primary.color || (station ? '#047857' : '#1d4ed8');
  const bg = primary.bg || (station ? '#ecfdf5' : '#eff6ff');
  const title = [station && station.name, garage && garage.name].filter(Boolean).join(' / ');
  return L.divIcon({
    className: 'site-marker-wrap',
    html: `<div class="site-marker site-marker--${primary.kind}${compact ? ' site-marker--compact' : ''}" title="${esc(title)}" style="color:${color};background:${bg};border-color:${color}">
      ${station ? STATION_SVG : GARAGE_SVG}
      ${station && garage ? `<span class="site-marker__badge" style="background:${garage.bg || '#eff6ff'};color:${garage.color || '#1d4ed8'}">${GARAGE_SVG}</span>` : ''}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2]
  });
}

function idleTrucks() {
  const missions = S.missions || [];
  return (S.fleet || []).filter(truck =>
    truck.status === 'idle'
    && !truck.transfer
    && !missions.some(mission => mission.truckId === truck.id)
  );
}

function sitePhoto(site) {
  if (site && site.photo) return site.photo;
  return site && site.kind === 'station'
    ? 'assets/sites/station.webp'
    : 'assets/sites/garage.webp';
}

function sitePopup(sites) {
  const cityName = sites[0].city;
  const city = S.continent && S.continent.cities.find(item => item.name === cityName);
  const trucks = idleTrucks();
  const here = trucks.filter(truck => truck.city === cityName);
  const away = trucks.filter(truck => truck.city !== cityName);
  const hasStation = sites.some(site => site.kind === 'station');
  const hasGarage = sites.some(site => site.kind === 'garage');
  const multiple = hasStation && hasGarage;
  const defaultKind = hasStation ? 'station' : 'garage';
  const tabs = multiple ? `
    <div class="site-tabs">
      <button type="button" class="site-tab is-active" data-action="site-tab" data-tab="station">Station</button>
      <button type="button" class="site-tab" data-action="site-tab" data-tab="garage">Atelier intégré</button>
    </div>` : '';

  const sections = sites.map(site => {
    const price = site.kind === 'station' ? stationFuelPrice(site) : 0;
    const station = site.kind === 'station';
    const missionStops = station ? [] : (S.missions || [])
      .map(mission => {
        if (mission.phase !== 'driving' || mission.stop) return null;
        const plan = stopPlanForSite(mission, site, S.gameMinutes);
        if (!plan) return null;
        const truck = (S.fleet || []).find(item => item.id === mission.truckId);
        if (!truck) return null;
        return { mission, plan, truck };
      })
      .filter(Boolean)
      .slice(0, 3);

    const truckButton = (truck, local) => {
      const base = city && S.continent.cities.find(item => item.name === truck.city);
      const km = base ? Math.round(haversineKm(base.coords, city.coords)) : 0;
      const label = truck.plate || `${truck.brand} ${truck.model}`;
      return `
        <button type="button" class="site-action ${local ? 'site-action--local' : ''}" data-action="${local ? 'site-use' : 'site-send'}" data-site="${site.id}" data-truck="${truck.id}">
          <span class="min-w-0 flex-1 text-left">
            <b class="block text-[10px] font-semibold text-slate-900 truncate">${esc(label)}</b>
            <span class="block text-[8.5px] text-slate-500">${local ? 'Sur place' : `${esc(truck.city)} · ${km.toLocaleString('fr-FR')} km`}</span>
          </span>
          <span class="site-action__cta">${local ? 'Réviser' : 'Envoyer'}</span>
        </button>`;
    };

    const card = `
      <div class="site-card">
        <div class="site-card__photo">
          <img src="${esc(sitePhoto(site))}" alt="" decoding="async">
          <span class="site-card__brand" style="background:${site.bg};color:${site.color}">
            <span class="site-card__brand-icon">${site.kind === 'station' ? STATION_SVG : GARAGE_SVG}</span>
            ${esc(site.name)}
          </span>
        </div>
        <div class="site-card__body">
          <div class="flex items-center justify-between gap-2">
            <p class="site-card__kind">${site.kind === 'station' ? 'Station-service' : 'Garage & atelier'} · ${esc(cityName)}</p>
            <span class="site-card__money">${site.kind === 'station' ? `${price.toFixed(2).replace('.', ',')} €/L` : 'Atelier'}</span>
          </div>
          ${missionStops.length ? `
            <p class="site-popup__label">Camions en mission</p>
            <div class="site-actions">
              ${missionStops.map(({ mission, plan, truck }) => `
                <button type="button" class="site-action site-action--local" data-action="mission-stop-add" data-id="${mission.id}" data-site="${site.id}">
                  <span class="min-w-0 flex-1 text-left">
                    <b class="block text-[10px] font-semibold text-slate-900 truncate">${esc(truck.plate || `${truck.brand} ${truck.model}`)}</b>
                    <span class="block text-[8.5px] text-slate-500">${esc(mission.offer.fromName)} → ${esc(mission.offer.toName)} · arrêt à ${Math.round(plan.kmAhead)} km</span>
                  </span>
                  <span class="site-action__cta">Programmer</span>
                </button>`).join('')}
            </div>` : ''}
          ${station ? '' : `
            <p class="site-popup__label">Camions libres</p>
            ${here.length ? `<div class="site-actions">${here.slice(0, 4).map(truck => truckButton(truck, true)).join('')}</div>` : ''}
            ${away.length ? `<div class="site-actions">${away.slice(0, 6).map(truck => truckButton(truck, false)).join('')}</div>` : ''}
            ${!here.length && !away.length && !missionStops.length ? '<p class="site-popup__hint">Aucun camion libre.</p>' : ''}`}
        </div>
      </div>`;

    const visible = !multiple || site.kind === defaultKind;
    return `<div class="site-pane ${visible ? '' : 'hidden'}" data-site-pane="${site.kind}">${card}</div>`;
  }).join('');

  return `<div class="city-popup site-popup">${tabs}${sections}</div>`;
}

export function syncSiteLayers() {
  if (!S.map || !S.layers.sites) return;
  /* Les stations et garages restent visibles à tous les niveaux de zoom.
     Une seule icône est créée par ville pour limiter la surcharge. */
  if (!S.map.hasLayer(S.layers.sites)) S.layers.sites.addTo(S.map);
}

export function renderSiteMarkers() {
  if (!S.map || !S.layers.sites) return;
  S.layers.sites.clearLayers();
  const groups = new Map();
  for (const site of ensureSites()) {
    if (!groups.has(site.city)) groups.set(site.city, []);
    groups.get(site.city).push(site);
  }

  for (const [city, list] of groups) {
    /* Une seule icône par ville : station et garage intégrés. */
    list.sort((a, b) => (a.kind === 'station' ? -1 : 1) - (b.kind === 'station' ? -1 : 1));
    const primary = list[0];
    const label = list.map(site => site.kind === 'station' ? 'Station' : 'Atelier').join(' + ');
    const marker = L.marker(primary.coords, {
      icon: siteIcon(list),
      zIndexOffset: 900,
      riseOnHover: true,
      title: `${city} · ${label}`
    });
    marker._siteId = primary.id;
    marker._siteIds = list.map(site => site.id);
    marker
      .bindPopup(() => sitePopup(list), {
        className: 'site-popup-wrap',
        maxWidth: 240,
        minWidth: 220,
        autoPanPadding: [18, 18]
      })
      .bindTooltip(`${city} · ${label}`, {
        direction: 'top', offset: [0, -16], className: 'site-tooltip', opacity: 1
      })
      .addTo(S.layers.sites);
  }
  syncSiteLayers();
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

function truckIcon(moving) {
  return L.divIcon({
    className: '',
    html: `<div class="truck-marker ${moving ? 'truck-marker--moving' : 'truck-marker--idle'}" title="Camion de l’entreprise">
      <span class="truck-marker__pulse"></span>
      <span class="truck-marker__disc">${TRUCK_SVG}</span>
      <span class="truck-marker__status"></span>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -19]
  });
}

export function initMap() {
  const element = document.getElementById('france-map');
  if (!element || S.map) return S.map || null;
  /* Ne jamais créer une carte dans un conteneur caché ou sans taille :
     Leaflet resterait ensuite bloqué sur une surface de 0 × 0. */
  if (element.offsetParent === null || element.offsetWidth < 2 || element.offsetHeight < 2) {
    return null;
  }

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

  const isTouchMap = document.documentElement.classList.contains('touch-device')
    || (navigator.maxTouchPoints || 0) > 0;

  S.map = L.map(element, {
    zoomControl: false,
    scrollWheelZoom: true,
    preferCanvas: true,
    zoomAnimation: !isTouchMap,
    markerZoomAnimation: !isTouchMap,
    maxBounds: mapLimit,
    maxBoundsViscosity: 1.0,
    minZoom: 5,
    maxZoom: MAX_ZOOM,
    zoomSnap: 0.5
  });
  element.style.backgroundColor = '#aad3df';
  S.truckRenderer = null;
  S.vehicleMarkerMode = false;

  const loading = document.createElement('div');
  loading.className = 'map-loading';
  loading.innerHTML = `<div class="map-loading__box"><span class="map-loading__spinner"></span><span>Chargement de la carte</span></div>`;
  (element.parentElement || element).appendChild(loading);
  const mapError = document.createElement('div');
  mapError.className = 'map-error hidden';
  mapError.innerHTML = `<div class="map-error__box">
    <p class="map-error__title">Carte temporairement indisponible</p>
    <p class="map-error__text">Les tuiles n’ont pas pu être chargées. Vérifiez la connexion puis réessayez.</p>
    <button type="button" class="map-error__button" data-action="map-retry">Réessayer</button>
  </div>`;
  (element.parentElement || element).appendChild(mapError);
  const hideLoading = () => loading.classList.add('hidden');
  const hasVisibleTile = () => [...element.querySelectorAll('.leaflet-tile')]
    .some(tile => tile.complete && tile.naturalWidth > 0);
  const showMapError = () => {
    /* Même si le calque détaillé échoue, une tuile de fond suffit :
       on ne masque jamais une carte déjà lisible. */
    if (S.mapTileLoaded || hasVisibleTile()) {
      hideLoading();
      hideMapError();
      return;
    }
    hideLoading();
    mapError.classList.remove('hidden');
  };
  const hideMapError = () => mapError.classList.add('hidden');
  S.mapError = mapError;
  S.mapShowError = showMapError;
  S.mapHideError = hideMapError;
  S.mapTileLoaded = false;
  setTimeout(() => {
    if (!S.mapTileLoaded) hideLoading();
  }, 7000);
  setTimeout(() => {
    if (!S.mapTileLoaded) showMapError();
  }, 8500);

  if (typeof ResizeObserver === 'function') {
    const resizeObserver = new ResizeObserver(() => {
      if (S.map) S.map.invalidateSize({ pan: false });
    });
    resizeObserver.observe(element);
    S.mapResizeObserver = resizeObserver;
  }
  setTimeout(() => {
    if (S.map) S.map.invalidateSize({ pan: false });
    if (S.truck) updateTruckPosition();
  }, 900);

  /* Chaque continent utilise son pack vectoriel PMTiles local (hors ligne).
     Si le moteur vectoriel manque ou si le pack ne se charge pas,
     la carte bascule automatiquement sur les tuiles OSM en cache. */
  const vectorUrl = VECTOR_MAPS[continent.id];
  let vectorReady = false;

  const addRasterLayers = () => {
    /* Fond grossier : évite les carrés blancs pendant les déplacements. */
    const rough = createCachedTileLayer(TILE_URLS, {
      minZoom: 3, maxZoom: MAX_ZOOM, maxNativeZoom: isTouchMap ? 3 : 4,
      updateWhenIdle: isTouchMap, updateWhenZooming: false,
      keepBuffer: isTouchMap ? 1 : 2, fadeAnimation: false, opacity: 1, zIndex: 0
    }).addTo(S.map);

    const detail = createCachedTileLayer(TILE_URLS, {
      maxZoom: MAX_ZOOM,
      updateWhenIdle: isTouchMap,
      updateWhenZooming: !isTouchMap,
      keepBuffer: isTouchMap ? 3 : 8,
      fadeAnimation: false,
      zIndex: 1,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
    });
    detail.addTo(S.map);
    S.mapTileLayers = [rough, detail];
    S.mapTileLoaded = false;
    let tileErrors = 0;
    const tileLoaded = () => {
      S.mapTileLoaded = true;
      tileErrors = 0;
      hideLoading();
      hideMapError();
    };
    rough.on('tileload', tileLoaded);
    detail.on('tileload', tileLoaded);
    detail.on('tileerror', () => {
      tileErrors += 1;
      if (!S.mapTileLoaded && tileErrors >= 6) setTimeout(showMapError, 700);
    });

    let prefetchTimer = 0;
    S.map.on('moveend', () => {
      clearTimeout(prefetchTimer);
      prefetchTimer = setTimeout(
        () => prefetchTilesAround(S.map, TILE_URL, {
          pad: isTouchMap ? 0.3 : 0.4,
          limit: isTouchMap ? 24 : 60
        }),
        isTouchMap ? 1200 : 700
      );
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
  S.layers.sites = L.layerGroup().addTo(S.map);
  S.layers.hangar = L.layerGroup().addTo(S.map);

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
    const withSecondary = zoom >= 7;

    if (withMid && !S.map.hasLayer(S.layers.cities)) S.layers.cities.addTo(S.map);
    if (!withMid && S.map.hasLayer(S.layers.cities)) S.map.removeLayer(S.layers.cities);
    if (withSecondary && !S.map.hasLayer(S.layers.citiesSecondary)) S.layers.citiesSecondary.addTo(S.map);
    if (!withSecondary && S.map.hasLayer(S.layers.citiesSecondary)) S.map.removeLayer(S.layers.citiesSecondary);
    syncSiteLayers();
    if ((S.fleet || []).length > 40) renderTruckClusters();
  };
  S.map.on('zoomend', syncCityLayers);
  syncCityLayers();

  S.map.setView(startCity.coords, 5.5, { animate: false });

  setTimeout(() => {
    S.map.invalidateSize();
    const routeCoords = (S.missions || []).flatMap(mission => mission.route ? mission.route.coords : []);
    if (routeCoords.length) {
      S.map.fitBounds(L.latLngBounds(routeCoords), { padding: [42, 42], maxZoom: 8, animate: false });
      S.routeFocused = true;
    } else {
      S.map.setView(startCity.coords, 5.5, { animate: false });
    }
    if (!S.vectorLayer) {
      prefetchTilesAround(S.map, TILE_URL, { pad: 0.4, limit: isTouchMap ? 20 : 50 });
      preloadRegionTiles(S.map, TILE_URL, {
        bounds, minZoom: 3, maxZoom: 4, limit: isTouchMap ? 40 : 120
      });
    }
  }, 250);

  renderSiteMarkers();
  renderHangarMarker();
  refreshTruckMarker();
  S.mapReady = true;
  mapFailures = 0;
  hideMapFallback();
}

function missionOfTruck(truck) {
  return (S.missions || []).find(mission => mission.truckId === (truck && truck.id)) || null;
}

function primaryMission() {
  return (S.missions || [])[0] || null;
}

/* Affiche un pointillé vers chaque destination disponible, depuis chaque camion. */
export function drawOfferRoutes() {
  if (!S.map || !S.layers.offerRoutes || !S.continent) return;
  S.layers.offerRoutes.clearLayers();
  const seen = new Set();
  const perTruck = new Map();
  for (const offer of S.offers || []) {
    const truck = (S.fleet || []).find(item => item.id === offer.truckId);
    if (!truck) continue;
    /* On garde la carte lisible : les 4 destinations les plus proches. */
    const drawn = perTruck.get(truck.id) || 0;
    if (drawn >= 4) continue;
    const base = S.continent.cities.find(city => city.name === truck.city);
    const destination = S.continent.cities.find(city => city.name === offer.toName);
    if (!base || !destination) continue;
    const key = `${truck.city}>${destination.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    perTruck.set(truck.id, drawn + 1);
    L.polyline([base.coords, destination.coords], {
      color: '#b9a8c9', weight: 1.2, opacity: 0.72, dashArray: '3 5', interactive: false
    }).addTo(S.layers.offerRoutes);
  }
}

export function refreshTruckMarker() {
  if (!S.map) return;
  const fleet = S.fleet || [];

  /* Grosse flotte : on regroupe les camions par zone à l'écran au lieu de
     créer des centaines de marqueurs individuels. */
  if (fleet.length > 40) {
    S.vehicleMarkers.forEach(marker => {
      if (S.map.hasLayer(marker)) S.map.removeLayer(marker);
    });
    S.vehicleMarkers.clear();
    S.truckMarker = null;
    renderTruckClusters();
    syncHangarMarker();
    return;
  }

  if (S.truckClusterLayer) {
    if (S.map.hasLayer(S.truckClusterLayer)) S.map.removeLayer(S.truckClusterLayer);
    S.truckClusterLayer = null;
  }

  const alive = new Set(fleet.map(truck => truck.id));
  S.vehicleMarkers.forEach((marker, id) => {
    if (alive.has(id)) return;
    if (S.map.hasLayer(marker)) S.map.removeLayer(marker);
    S.vehicleMarkers.delete(id);
  });
  const tooltipText = truck => {
    if (truck.transfer) return `${truck.plate || ''} · convoyage vers ${truck.transfer.toCity}`;
    const current = missionOfTruck(truck);
    if (current && current.stop) {
      return `${truck.plate || ''} · arrêt ${current.stop.siteName}`;
    }
    return current
      ? `${truck.plate || ''} · vers ${current.offer.toName}`
      : `${truck.plate || ''} · ${truck.city || '—'}`;
  };

  for (const truck of fleet) {
    /* Les véhicules garés au dépôt sont regroupés sous l'icône Hangar. */
    if (isAtHomeBase(truck)) {
      const parked = S.vehicleMarkers.get(truck.id);
      if (parked) {
        if (S.map.hasLayer(parked)) S.map.removeLayer(parked);
        S.vehicleMarkers.delete(truck.id);
      }
      if (truck.id === S.activeVehicleId) S.truckMarker = null;
      continue;
    }
    const mission = missionOfTruck(truck);
    const transferring = !!truck.transfer && S.gameMinutes < Number(truck.transfer.arriveAt);
    const servicing = !!(mission && mission.stop && mission.stop.state === 'service');
    const moving = !!truck.stressRoute || !!((mission && mission.phase === 'driving' && !servicing) || transferring);
    const active = truck.id === S.activeVehicleId;
    let marker = S.vehicleMarkers.get(truck.id);
    if (!marker) {
      marker = L.marker(vehiclePosition(truck), {
        icon: truckIcon(moving),
        zIndexOffset: active ? 2200 : 1800,
        riseOnHover: true,
        title: `${truck.plate || ''} · ${truck.brand} ${truck.model}`
      }).addTo(S.map);
      marker.bindPopup(() => truckPopup(truck));
      marker.bindTooltip(
        () => tooltipText(truck),
        { direction: 'top', offset: [0, -22], className: 'truck-marker-tooltip', opacity: 1 }
      );
      marker._moving = moving;
      S.vehicleMarkers.set(truck.id, marker);
    } else {
      marker.setLatLng(vehiclePosition(truck));
      if (marker._moving !== moving) {
        marker.setIcon(truckIcon(moving));
      }
      marker._moving = moving;
      marker.setZIndexOffset(active ? 2200 : 1800);
    }
    if (active) S.truckMarker = marker;
  }
  if (!S.vehicleMarkers.has(S.activeVehicleId)) S.truckMarker = null;
  syncHangarMarker();
}

function truckClusterIcon(count, moving, active) {
  return L.divIcon({
    className: 'truck-cluster-wrap',
    html: `<div class="truck-marker truck-cluster ${moving ? 'truck-marker--moving' : 'truck-marker--idle'}${active ? ' truck-cluster--active' : ''}" title="${count} camion${count > 1 ? 's' : ''}">
      <span class="truck-marker__disc">${TRUCK_SVG}</span>
    </div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -19]
  });
}

function renderTruckClusters() {
  if (!S.map) return;
  if (!S.truckClusterLayer) S.truckClusterLayer = L.layerGroup().addTo(S.map);
  S.truckClusterLayer.clearLayers();
  const zoom = S.map.getZoom();
  const cell = 70;
  const groups = new Map();
  for (const truck of S.fleet || []) {
    if (isAtHomeBase(truck)) continue;
    const point = S.map.project(vehiclePosition(truck), zoom);
    const key = `${Math.floor(point.x / cell)}:${Math.floor(point.y / cell)}`;
    const group = groups.get(key) || { point: [0, 0], count: 0, active: false, moving: false };
    group.point[0] += point.x;
    group.point[1] += point.y;
    group.count += 1;
    group.active = group.active || truck.id === S.activeVehicleId;
    group.moving = group.moving || !!truck.stressRoute || !!truck.transfer
      || (missionOfTruck(truck) && missionOfTruck(truck).phase === 'driving');
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const center = S.map.unproject(
      L.point(group.point[0] / group.count, group.point[1] / group.count),
      zoom
    );
    const marker = L.marker(center, {
      icon: truckClusterIcon(group.count, group.moving, group.active),
      zIndexOffset: group.active ? 2200 : 1800,
      riseOnHover: true
    }).addTo(S.truckClusterLayer);
    marker.bindTooltip(
      group.count > 1 ? `${group.count} camions` : '1 camion',
      { direction: 'top', offset: [0, -22], className: 'truck-marker-tooltip', opacity: 1 }
    );
    if (group.count > 1) {
      marker.on('click', () => {
        S.map.setView(center, Math.min(7, S.map.getZoom() + 1));
      });
    }
  }
}

export function updateTruckPosition() {
  if (!S.map) return;
  for (const truck of S.fleet || []) {
    if (truck.stressRoute) {
      const [from, to] = truck.stressRoute;
      const phase = ((Date.now() / 30000 + (Number(truck.stressOffset) || 0)) % 1);
      const t = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
      truck.stressPosition = [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t
      ];
    }
    const marker = S.vehicleMarkers.get(truck.id);
    if (marker) marker.setLatLng(vehiclePosition(truck));
  }
  if ((S.fleet || []).length > 40) {
    const now = Date.now();
    if (now - (S._clusterRenderedAt || 0) > 350) {
      S._clusterRenderedAt = now;
      renderTruckClusters();
    }
  }
}

function missionPosition(mission) {
  if (!mission || !mission.route) return null;
  const stop = mission.stop;
  if (stop && Number(stop.startedAt)) {
    const leavePoint = pointOnRoute(mission.route, Number(stop.km) || 0);
    const rejoinPoint = pointOnRoute(mission.route, Number(stop.rejoinKm) || Number(stop.km) || 0);
    const site = siteById(stop.siteId);
    if (leavePoint && site) {
      if (stop.state === 'detour') {
        const ratio = Math.max(0, Math.min(1,
          (S.gameMinutes - Number(stop.startedAt))
          / Math.max(1, Number(stop.detourEnd) - Number(stop.startedAt))
        ));
        return [
          leavePoint[0] + (site.coords[0] - leavePoint[0]) * ratio,
          leavePoint[1] + (site.coords[1] - leavePoint[1]) * ratio
        ];
      }
      if (stop.state === 'service') return site.coords;
      if (stop.state === 'return' && rejoinPoint) {
        const ratio = Math.max(0, Math.min(1,
          (S.gameMinutes - Number(stop.serviceEnd))
          / Math.max(1, Number(stop.returnEnd) - Number(stop.serviceEnd))
        ));
        return [
          site.coords[0] + (rejoinPoint[0] - site.coords[0]) * ratio,
          site.coords[1] + (rejoinPoint[1] - site.coords[1]) * ratio
        ];
      }
    }
  }
  if (mission.phase === 'driving') {
    return pointOnRoute(mission.route, Number(mission.routeKm) || 0);
  }
  if (mission.phase === 'loading') return mission.route.coords[0];
  return null;
}

function vehiclePosition(truck) {
  if (truck && truck.stressPosition) return truck.stressPosition;
  const transfer = truck.transfer;
  if (transfer) {
    const from = S.continent && S.continent.cities.find(item => item.name === transfer.fromCity);
    const to = S.continent && S.continent.cities.find(item => item.name === transfer.toCity);
    if (from && to) {
      const ratio = Math.max(0, Math.min(1,
        (S.gameMinutes - Number(transfer.departAt))
        / Math.max(1, Number(transfer.arriveAt) - Number(transfer.departAt))
      ));
      return [
        from.coords[0] + (to.coords[0] - from.coords[0]) * ratio,
        from.coords[1] + (to.coords[1] - from.coords[1]) * ratio
      ];
    }
  }
  const mission = missionOfTruck(truck);
  const missionPoint = missionPosition(mission);
  if (missionPoint) return missionPoint;
  const city = S.continent && S.continent.cities.find(item => item.name === (truck && truck.city));
  return city ? city.coords : [46.6, 2.4];
}

export function missionRatio(mission = primaryMission()) {
  if (!mission || !mission.route) return 0;
  const total = Math.max(1, Number(mission.route.distanceKm) || 1);
  return Math.max(0, Math.min(1, (Number(mission.routeKm) || 0) / total));
}

function truckPopup(truck) {
  if (!truck) return '';
  const mission = missionOfTruck(truck);
  const city = S.continent && S.continent.cities.find(item => item.name === truck.city);
  const driver = mission && mission.driverId
    ? (S.drivers || []).find(item => item.id === mission.driverId)
    : null;
  const canSendToGarage = !mission && !truck.transfer && truck.status !== 'maintenance';
  const canInstant = !!mission && ['loading', 'driving'].includes(mission.phase);
  const remainingDistance = canInstant
    ? Math.max(1,
      (Number(mission.route && mission.route.distanceKm) || 0) - (Number(mission.routeKm) || 0))
    : 0;
  const remainingKm = Math.max(1, Math.round(remainingDistance));
  const instantCost = canInstant ? instantFinishCoinCost(remainingDistance) : 0;
  const coinBalance = Number(S.coins) || 0;
  const canPay = coinBalance >= instantCost;
  return `
    <div class="city-popup">
      <div class="city-popup__name">${truck.brand} ${truck.model}</div>
      <div class="city-popup__region">${truck.plate || ''} · ${city ? city.name : '—'}</div>
      ${truck.transfer ? `
        <div class="city-popup__row"><span>Convoyage</span><b>${esc(truck.transfer.fromCity)} → ${esc(truck.transfer.toCity)}</b></div>
        <div class="city-popup__row"><span>Arrivée estimée</span><b>${formatGameDateTime(truck.transfer.arriveAt)}</b></div>
      ` : mission ? `
        <div class="city-popup__row"><span>Mission</span><b>${mission.offer.fromName} → ${mission.offer.toName}</b></div>
        <div class="city-popup__row"><span>Chauffeur</span><b>${driver ? driver.name : 'Sans chauffeur'}</b></div>
        ${mission.stop ? `<div class="city-popup__row"><span>Arrêt</span><b>${esc(mission.stop.siteName)} · ${mission.stop.state === 'pending' ? 'prévu' : mission.stop.state === 'detour' ? 'détour' : mission.stop.state === 'service' ? 'service' : 'départ vers la destination'}</b></div>` : ''}
        <div class="city-popup__row"><span>Progression</span><b>${Math.round(missionRatio(mission) * 100)} %</b></div>
        <div class="city-popup__row"><span>Arrivée estimée</span><b>${formatGameDateTime(mission.arriveAt)}</b></div>
      ` : `<div class="city-popup__row"><span>Statut</span><b>${truck.status === 'maintenance' ? 'À l’atelier' : 'Disponible'}</b></div>`}
      ${canInstant ? `
        <button type="button" class="site-action site-action--coin mt-2" data-action="mission-finish-instant" data-id="${mission.id}" ${canPay ? '' : 'disabled'}>
          <span class="truck-instant-icon">${COIN_SVG}</span>
          <span class="min-w-0 flex-1 text-left">
            <b class="block text-[10px] font-semibold text-slate-900">Terminer le voyage</b>
            <span class="block text-[8.5px] text-slate-500">${remainingKm.toLocaleString('fr-FR')} km · ${instantCost} pièce${instantCost > 1 ? 's' : ''}</span>
          </span>
          <span class="site-action__cta">${canPay ? 'Terminer' : `Manque ${instantCost - coinBalance}`}</span>
        </button>` : ''}
      ${canSendToGarage ? `
        <button type="button" class="site-action site-action--local mt-2" data-action="truck-garage-open" data-truck="${truck.id}">
          <span class="site-marker-inline site-marker-inline--garage">${GARAGE_SVG}</span>
          <span class="min-w-0 flex-1 text-left">
            <b class="block text-[10px] font-semibold text-slate-900">Envoyer en maintenance</b>
            <span class="block text-[8.5px] text-slate-500">Choisir une station avec atelier</span>
          </span>
          <span class="site-action__cta">Choisir</span>
        </button>` : ''}
    </div>`;
}

/* ────────────────────────── Hangar du dépôt ────────────────────────── */

function parkedAtHome(vehicle, isTrailer) {
  const home = S.company && S.company.homeCity;
  if (!home || !vehicle || vehicle.city !== home) return false;
  if (vehicle.transfer) return false;
  const mission = isTrailer
    ? (S.missions || []).find(item => item.trailerId === vehicle.id)
    : missionOfTruck(vehicle);
  return !(mission && mission.phase === 'driving');
}

function isAtHomeBase(truck) {
  return parkedAtHome(truck, false);
}

function homeParkedCount() {
  return (S.fleet || []).filter(vehicle => parkedAtHome(vehicle, false)).length
    + (S.trailers || []).filter(vehicle => parkedAtHome(vehicle, true)).length;
}

function hangarStatus(vehicle, isTrailer) {
  if (vehicle.transfer) return `Convoyage vers ${vehicle.transfer.toCity}`;
  const mission = isTrailer
    ? (S.missions || []).find(item => item.trailerId === vehicle.id)
    : missionOfTruck(vehicle);
  if (mission) {
    return mission.phase === 'loading'
      ? `Chargement · ${mission.offer.toName}`
      : `En route · ${mission.offer.toName}`;
  }
  if (isTrailer) {
    if (S.activeTrailerId === vehicle.id) return 'Attelée au tracteur';
    const driver = (S.drivers || []).find(item => item.trailerId === vehicle.id);
    return driver ? `Confiée à ${driver.name}` : 'Libre';
  }
  if (vehicle.status === 'maintenance') return 'En atelier';
  const driver = (S.drivers || []).find(item => item.tractorId === vehicle.id);
  if (driver) return `Confié à ${driver.name}`;
  if (vehicle.id === S.activeVehicleId) return 'Véhicule actif';
  return 'Garé';
}

function hangarRow(vehicle, isTrailer) {
  return `
    <button type="button" class="site-action hangar-row" data-action="hangar-open-vehicle" data-id="${vehicle.id}">
      <span class="hangar-row__icon">${isTrailer ? TRAILER_SVG : TRUCK_SVG}</span>
      <span class="min-w-0 flex-1 text-left">
        <b class="block text-[10px] font-semibold text-slate-900 truncate">${esc(vehicle.brand)} ${esc(vehicle.model)}</b>
        <span class="block text-[8.5px] text-slate-500 truncate">${esc(vehicle.plate || '')}${isTrailer ? ' · Remorque' : ''}</span>
        <span class="block text-[8px] text-slate-400 truncate">${esc(vehicle.city || '—')} · ${esc(hangarStatus(vehicle, isTrailer))}</span>
      </span>
      <span class="site-action__cta">Ouvrir</span>
    </button>`;
}

function hangarPopup() {
  const home = (S.company && S.company.homeCity) || 'Dépôt';
  const fleet = (S.fleet || []).map(vehicle => ({ vehicle, isTrailer: false }));
  const trailers = (S.trailers || []).map(vehicle => ({ vehicle, isTrailer: true }));
  const all = [...fleet, ...trailers]
    .map(item => ({ ...item, parked: parkedAtHome(item.vehicle, item.isTrailer) }));
  const here = all.filter(item => item.parked);
  const away = all.filter(item => !item.parked);
  const section = (label, items) => items.length ? `
    <p class="site-popup__label">${label} · ${items.length}</p>
    <div class="hangar-list">
      ${items.map(({ vehicle, isTrailer }) => hangarRow(vehicle, isTrailer)).join('')}
    </div>` : '';

  return `
    <div class="city-popup hangar-popup">
      <div class="hangar-popup__head">
        <span class="hangar-popup__badge">${HANGAR_SVG}</span>
        <div class="min-w-0">
          <div class="city-popup__name">Hangar</div>
          <div class="city-popup__region">${esc(home)} · ${here.length} au dépôt</div>
        </div>
      </div>
      ${section('Au dépôt', here)}
      ${section('Ailleurs', away)}
      ${!all.length ? '<p class="site-popup__hint">Aucun véhicule. Achetez votre premier camion pour démarrer.</p>' : ''}
      <button type="button" class="site-action site-action--local hangar-buy" data-action="hangar-buy-vehicle">
        <span class="min-w-0 flex-1 text-left">
          <b class="block text-[10px] font-semibold text-slate-900">Acheter un véhicule</b>
          <span class="block text-[8.5px] text-slate-500">Concession et modèles premium en pièces</span>
        </span>
        <span class="site-action__cta">Voir</span>
      </button>
    </div>`;
}

function hangarIcon() {
  const home = (S.company && S.company.homeCity) || '';
  const count = homeParkedCount();
  return L.divIcon({
    className: 'hangar-marker-wrap',
    html: `<div class="hangar-marker" title="Hangar · ${esc(home)}">
      <span class="hangar-marker__disc">${HANGAR_SVG}</span>
      ${count ? `<span class="hangar-marker__count">${count}</span>` : ''}
    </div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -20]
  });
}

export function renderHangarMarker() {
  if (!S.map) return;
  if (!S.layers.hangar) S.layers.hangar = L.layerGroup().addTo(S.map);
  S.layers.hangar.clearLayers();
  S.hangarMarker = null;
  const home = S.company && S.company.homeCity;
  if (!home) return;
  const city = (S.continent && S.continent.cities.find(item => item.name === home))
    || ALL_WORLD_CITIES.find(item => item.name === home);
  if (!city) return;
  const marker = L.marker(city.coords, {
    icon: hangarIcon(),
    zIndexOffset: 2600,
    riseOnHover: true,
    title: `Hangar · ${home}`
  });
  marker._hangarHome = home;
  marker._hangarCount = homeParkedCount();
  marker.bindPopup(() => hangarPopup(), {
    className: 'hangar-popup-wrap',
    maxWidth: 300,
    minWidth: 260,
    autoPanPadding: [18, 18]
  });
  marker.addTo(S.layers.hangar);
  S.hangarMarker = marker;
}

function syncHangarMarker() {
  if (!S.map) return;
  const home = S.company && S.company.homeCity;
  if (!home) return;
  const count = homeParkedCount();
  if (!S.hangarMarker || S.hangarMarker._hangarHome !== home || S.hangarMarker._hangarCount !== count) {
    renderHangarMarker();
  }
}

export function openHangar() {
  if (!S.map) return;
  if (!S.hangarMarker) renderHangarMarker();
  if (!S.hangarMarker) return;
  S.map.setView(
    S.hangarMarker.getLatLng(),
    Math.max(6, S.map.getZoom()),
    { animate: true }
  );
  S.hangarMarker.openPopup();
}

export function drawMissionRoute() {
  if (!S.map) return;
  S.layers.route.clearLayers();
  S.routeLine = null;
  const missions = S.missions || [];
  if (!missions.length) return;

  missions.forEach((mission, index) => {
    if (!mission.route || !mission.route.coords) return;
    const active = mission.truckId === S.activeVehicleId;
    const color = active ? '#2563eb' : '#0d9488';
    L.polyline(mission.route.coords, {
      color: '#ffffff', weight: 5, opacity: 0.9, lineCap: 'round', smoothFactor: 0, interactive: false
    }).addTo(S.layers.route);
    const line = L.polyline(mission.route.coords, {
      color, weight: 2.2, opacity: 0.95, lineCap: 'round', smoothFactor: 0, interactive: false
    }).addTo(S.layers.route);
    if (active) S.routeLine = line;
    const start = mission.route.coords[0];
    const end = mission.route.coords[mission.route.coords.length - 1];
    L.circleMarker(start, {
      radius: 4, color: '#047857', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false
    }).addTo(S.layers.route);
    L.circleMarker(end, {
      radius: 4, color, weight: 1.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false
    }).addTo(S.layers.route);

    if (mission.stop && Number(mission.stop.startedAt)) {
      const stopPoint = pointOnRoute(mission.route, Number(mission.stop.km) || 0);
      const rejoinPoint = pointOnRoute(mission.route, Number(mission.stop.rejoinKm) || Number(mission.stop.km) || 0);
      const site = siteById(mission.stop.siteId);
      if (stopPoint && site) {
        L.polyline([stopPoint, site.coords], {
          color: '#f59e0b', weight: 1.6, opacity: 0.9, dashArray: '3 5', interactive: false
        }).addTo(S.layers.route);
        if (rejoinPoint) {
          L.polyline([site.coords, rejoinPoint], {
            color: '#0d9488', weight: 1.6, opacity: 0.9, dashArray: '3 5', interactive: false
          }).addTo(S.layers.route);
        }
        L.circleMarker(site.coords, {
          radius: 4, color: '#d97706', weight: 1.5, fillColor: '#fef3c7', fillOpacity: 1, interactive: false
        }).addTo(S.layers.route);
      }
    }
  });

  refreshTruckMarker();
  updateTruckPosition();
}

export function focusMission(missionId = null) {
  if (!S.map) return;
  const mission = (missionId && (S.missions || []).find(item => item.id === missionId)) || primaryMission();
  if (mission && mission.route) {
    S.map.fitBounds(L.latLngBounds(mission.route.coords), { padding: [42, 42], maxZoom: 8 });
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

let mapRepairAt = 0;
let mapFailures = 0;

export function hideMapFallback() {
  document.getElementById('map-fallback')?.classList.add('hidden');
}

export function showMapFallback() {
  document.getElementById('map-fallback')?.classList.remove('hidden');
}

/* Chien de garde : si l'onglet Carte est visible mais que la carte a disparu,
   n'a plus de taille ou n'a plus de calques, on la reconstruit tout seul. */
export function ensureMap() {
  if (!S.started || S.view !== 'carte') return false;
  const element = document.getElementById('france-map');
  if (!element || element.offsetParent === null
      || element.offsetWidth < 2 || element.offsetHeight < 2) {
    return false;
  }
  const now = Date.now();
  if (now - mapRepairAt < 1200) return false;

  let needsRepair = !S.map;
  if (S.map) {
    let size = null;
    try { size = S.map.getSize(); } catch (error) { needsRepair = true; }
    const pane = element.querySelector('.leaflet-map-pane');
    if (!pane || !size || size.x < 20 || size.y < 20) needsRepair = true;
  }
  if (!needsRepair) {
    mapFailures = 0;
    hideMapFallback();
    return false;
  }

  mapRepairAt = now;
  try {
    if (!S.map) {
      initMap();
      renderSiteMarkers();
    } else {
      try { S.map.invalidateSize({ pan: false }); } catch (error) { /* carte cassée */ }
      const size = S.map.getSize();
      const pane = element.querySelector('.leaflet-map-pane');
      if (!pane || size.x < 20 || size.y < 20) resetMap();
    }
  } catch (error) {
    /* On garde le jeu utilisable et on retentera au prochain tick. */
  }
  const healthy = !!S.map && !!element.querySelector('.leaflet-map-pane');
  if (healthy) {
    mapFailures = 0;
    hideMapFallback();
  } else {
    mapFailures += 1;
    if (mapFailures >= 3) showMapFallback();
  }
  setTimeout(invalidateMap, 80);
  return true;
}

/* Reconstruit complètement la carte, par exemple après le chargement d'une
   sauvegarde d'un autre continent ou si la carte n'a jamais été créée. */
export function resetMap() {
  if (S.mapResizeObserver && typeof S.mapResizeObserver.disconnect === 'function') {
    S.mapResizeObserver.disconnect();
  }
  S.mapResizeObserver = null;
  if (S.map) {
    try { S.map.remove(); } catch (error) { /* carte déjà détruite */ }
  }
  S.map = null;
  S.mapReady = false;
  S.mapTileLoaded = false;
  S.mapTileLayers = [];
  S.mapError = null;
  S.mapShowError = null;
  S.mapHideError = null;
  S.vectorLayer = null;
  S.vectorBackgroundLayer = null;
  S.truckMarker = null;
  S.truckClusterLayer = null;
  S.truckRenderer = null;
  S.layers = {};
  S.cityMarkers = new Map();
  S.vehicleMarkers = new Map();
  const element = document.getElementById('france-map');
  if (element) element.innerHTML = '';
  document.querySelectorAll('.map-loading, .map-error').forEach(node => node.remove());
  initMap();
  renderSiteMarkers();
  return S.map;
}

/* Relance le chargement des tuiles après une erreur réseau. */
export function retryMap() {
  if (!S.map) {
    initMap();
    renderSiteMarkers();
    invalidateMap();
    if (!S.map) showMapFallback();
    return !!S.map;
  }
  hideMapFallback();
  S.mapTileLoaded = false;
  const loading = document.querySelector('.map-loading');
  const error = document.querySelector('.map-error');
  if (error) error.classList.add('hidden');
  if (loading) loading.classList.remove('hidden');
  try { S.map.invalidateSize({ pan: false }); } catch (errorSize) { S.map.invalidateSize(); }
  (S.mapTileLayers || []).forEach(layer => {
    try { layer.redraw(); } catch (errorRedraw) { /* calque déjà retiré */ }
  });
  setTimeout(() => {
    if (!S.mapTileLoaded) {
      if (loading) loading.classList.add('hidden');
      if (typeof S.mapShowError === 'function') S.mapShowError();
    }
  }, 7000);
  return true;
}

