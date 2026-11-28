/* ============================================================
   Interface : rendu des écrans, navigation, HUD de carte.
   Aucune règle métier ici : on lit S et on appelle les modules.
   ============================================================ */

import { S } from './store.js';
import { CONTINENTS, citiesOf } from './continents.js';
import { BRANDS, VEHICLES, VEHICLE_FAMILIES, familyOf, photoOf, countryName } from './data.js';
import {
  formatGameDate, formatGameDateCompact, formatGameDateTime, formatGameTime,
  updateClockUI
} from './clock.js';
import {
  acceptOffer, acceptCounterOffer, availableMissionStops, cancelMissionStop, cityByName,
  generateAllOffers, missionForTruck, missionProgress, missionNetEstimate,
  missionInstantFinishCost, finishMissionInstantly,
  negotiateOffer, negotiationChance, refuseRequest, scheduleMissionStop,
  MAX_NEGOTIATION_ROUNDS
} from './missions.js';
import {
  formatDuration, formatKm, formatMoney, formatSignedMoney, formatTonnes, formatVolume, formatCoins,
  round, escapeHtml as esc
} from './utils.js';
import { ensureMap, focusCity, focusMission, hideMapFallback, initMap, invalidateMap, openHangar, renderSiteMarkers, resetMap, retryMap, updateTruckPosition } from './map.js';
import { loadRoute } from './routing.js';
import { markNotificationsRead, closeModal, openModal, confirmAction, notify, toast } from './feedback.js';
import { buyVehicle, selectVehicle, sellVehicle, saleValue, maintenanceCost, maintenanceDueKm, serviceVehicle, sendTruckToSite, useSite, garageChoicesForTruck, grantVehicles, attachTrailer, detachTrailer, sellTrailer } from './fleet.js';
import { saveNow, resetGame, loadGame } from './persistence.js';
import { settings, setSetting, resetSettings } from './settings.js';
import { BANKS, bankStatus, takeLoan, repayLoan, quote } from './bank.js';
import { hireCandidate, refuseCandidate, fireDriver, assignEnsemble, unassignEnsemble, driverPermit, driverEnsemble, ensembleCompatible, freeVehicles, freeTrailers, trailerInUse, restDriver, trainDriver, renewDriverContract, allowedCategories, PERMIT_LABELS, requiredPermit } from './drivers.js';
import { claimAllObjectives, claimObjective, objectivesSummary } from './objectives.js';
import { NATIONAL_ZONE, ZONES, canOpenHub, canUnlockZone, reputationOf, reputationTier, zoneById } from './network.js';
import {
  renderMail, renderBank, renderBankSimulator, renderStats, renderObjectivesPage,
  renderAccount, renderRanking, renderSettingsPage, renderRewards, renderOperations,
  renderNetwork, refreshRankingOnline
} from './pages.js';
import { addTransaction, grantBonusCash } from './finance.js';
import { coinPriceOf, coinSaleValue, isCoinVehicle } from './coin-prices.js';
import {
  ADS_PER_DAY, AD_SECONDS, AD_STREAK_DAYS, AD_STREAK_COINS, REPAIR_WEAR_PERCENT,
  adChestProgress, adProgress, claimAdReward, claimAdChest, repairAdProgress, claimRepairAd
} from './ad-rewards.js';
import {
  LOYALTY_DAYS, claimLoyalty, loyaltyPhoto, loyaltyReward, unlockLoyalty
} from './ad-loyalty.js';
import { getDailyExtraStatus, getDailyRewardStatus } from './daily-reward.js';
import { recordCoinDelta } from './anti-cheat.js';
import { leaveOnlineRanking, setOnlineEnabled, setServerUrl } from './online-ranking.js';
import { hasGarageIn } from './sites.js';

import { productImage, preloadProductImages } from './product-images.js';
import { countryFlagSVG, countryCodeFromName } from './country-flags.js';

/* Drapeau pays en SVG (rendu identique partout, y compris Windows). */
function flagOf(country, height = 12) {
  const code = countryCodeFromName(country || '');
  return code ? countryFlagSVG(code, height) : '';
}

/* Drapeau d'une ville pour les trajets (contrats, missions, historique). */
function cityFlagByName(name, height = 11) {
  const list = S.continent
    ? S.continent.cities
    : (S.company ? citiesOf(S.company.continent) : []);
  const city = list.find(item => item.name === name);
  return city ? flagOf(city.country, height) : '';
}

/* Carte de choix d'un véhicule dans les fenêtres de sélection. */
function ensureDriverDraft(driverId) {
  if (S.driverDraft && S.driverDraft.driverId === driverId) return S.driverDraft;
  const driver = (S.drivers || []).find(item => item.id === driverId);
  S.driverDraft = {
    driverId,
    tractorId: driver ? (driver.tractorId || '') : '',
    trailerId: driver ? (driver.trailerId || '') : ''
  };
  return S.driverDraft;
}

/* Choix d'un ensemble en une seule fenêtre : tracteur puis remorque. */
function openEnsemblePicker(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return;
  const draft = ensureDriverDraft(driverId);
  const vehicles = freeVehicles(driverId, true);
  const trailers = freeTrailers(driverId);

  /* Un véhicule est proposé seulement si le chauffeur peut le conduire
     (permis) et, pour un tracteur, s'il existe une remorque compatible. */
  const eligible = vehicles.filter(vehicle => {
    if (vehicle.family === 'tracteur') {
      return trailers.some(trailer =>
        (!vehicle.city || !trailer.city || vehicle.city === trailer.city)
        && ensembleCompatible(driver, vehicle, trailer));
    }
    return ensembleCompatible(driver, vehicle, null);
  });

  let vehicle = eligible.find(item => item.id === draft.tractorId) || null;
  const isTractor = !!(vehicle && vehicle.family === 'tracteur');
  const compatibleTrailers = isTractor
    ? trailers.filter(trailer =>
      (!vehicle.city || !trailer.city || vehicle.city === trailer.city)
      && ensembleCompatible(driver, vehicle, trailer))
    : [];
  let trailer = compatibleTrailers.find(item => item.id === draft.trailerId) || null;
  if (!trailer) draft.trailerId = '';

  const ready = !!vehicle && (!isTractor || !!trailer);

  const vehicleRow = item => {
    const selected = vehicle && vehicle.id === item.id;
    const kind = item.family === 'tracteur' ? 'Tracteur' : item.type || 'Véhicule';
    return `
      <button type="button" class="vehicle-pick-card ${selected ? 'is-selected' : ''}" data-action="ensemble-pick-vehicle" data-id="${item.id}">
        <span class="vehicle-pick-photo">${photoOf(item) ? `<img src="${photoOf(item)}" alt="" loading="lazy" decoding="async">` : icon('truck', 'w-7 h-7 text-slate-300')}</span>
        <span class="min-w-0 flex-1 text-left">
          <span class="block text-[8px] font-semibold uppercase tracking-wider text-slate-500">${esc(item.plate || '')} · catégorie ${esc(item.class || '-')}</span>
          <span class="block text-[12px] font-bold text-slate-900 truncate">${esc(item.brand)} ${esc(item.model)}</span>
          <span class="block text-[9px] text-slate-500 truncate">${esc(kind)} · ${formatTonnes(item.payloadKg)} · ${esc(item.city || '')}</span>
        </span>
        <span class="vehicle-pick-check">${selected ? icon('check', 'w-3.5 h-3.5') : ''}</span>
      </button>`;
  };

  const trailerRow = item => {
    const selected = trailer && trailer.id === item.id;
    return `
      <button type="button" class="vehicle-pick-card ${selected ? 'is-selected' : ''}" data-action="ensemble-pick-trailer" data-id="${item.id}">
        <span class="vehicle-pick-photo">${photoOf(item) ? `<img src="${photoOf(item)}" alt="" loading="lazy" decoding="async">` : icon('container', 'w-7 h-7 text-slate-300')}</span>
        <span class="min-w-0 flex-1 text-left">
          <span class="block text-[8px] font-semibold uppercase tracking-wider text-slate-500">${esc(item.plate || '')} · catégorie ${esc(item.class || '-')}</span>
          <span class="block text-[12px] font-bold text-slate-900 truncate">${esc(item.brand)} ${esc(item.model)}</span>
          <span class="block text-[9px] text-slate-500 truncate">${esc(item.type || '')} · ${formatTonnes(item.payloadKg)}</span>
        </span>
        <span class="vehicle-pick-check">${selected ? icon('check', 'w-3.5 h-3.5') : ''}</span>
      </button>`;
  };

  const summary = !vehicle
    ? ''
    : isTractor
      ? (trailer ? `
        <div class="vehicle-summary">
          <p class="text-[9px] font-bold uppercase tracking-wider text-emerald-800">Ensemble prêt</p>
          <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${esc(vehicle.brand)} ${esc(vehicle.model)} + ${esc(trailer.brand)} ${esc(trailer.model)}</p>
          <p class="text-[9px] text-slate-600">${formatTonnes(trailer.payloadKg)} · ${esc(trailer.type)} · le chauffeur attend vos contrats</p>
        </div>` : `
        <p class="mt-4 text-[10px] text-slate-500">Choisissez une remorque pour compléter l'ensemble.</p>`)
      : `
        <div class="vehicle-summary">
          <p class="text-[9px] font-bold uppercase tracking-wider text-emerald-800">Véhicule prêt</p>
          <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${esc(vehicle.brand)} ${esc(vehicle.model)}</p>
          <p class="text-[9px] text-slate-600">${esc(vehicle.type || '')} · ${formatTonnes(vehicle.payloadKg)} · le chauffeur attend vos contrats</p>
        </div>`;

  const body = `
    <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">1 · Véhicule</p>
    <div class="vehicle-pick-list mt-1.5">
      ${eligible.length ? eligible.map(vehicleRow).join('') : `<div class="empty-state">${icon('truck', 'w-5 h-5 mx-auto mb-2')}<p>Aucun véhicule disponible pour ce chauffeur. Vérifiez le permis, la ville et les véhicules déjà confiés.</p></div>`}
    </div>

    ${isTractor ? `
      <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-4">2 · Remorque</p>
      <div class="vehicle-pick-list mt-1.5">
        ${compatibleTrailers.length
          ? compatibleTrailers.map(trailerRow).join('')
          : `<div class="empty-state">${icon('container', 'w-5 h-5 mx-auto mb-2')}<p>Aucune remorque libre compatible dans la ville du tracteur (${esc(vehicle.city || '—')}).</p></div>`}
      </div>` : ''}

    ${summary}`;

  openModal({
    title: `Véhicule de ${driver.name}`,
    sub: `Permis ${driverPermit(driver)} · ${allowedCategories(driverPermit(driver)).map(code => PERMIT_LABELS[code]).join(' · ')}`,
    body,
    actions: [
      { label: 'Annuler', className: 'btn-light' },
      {
        label: 'Confier le véhicule',
        className: 'btn-dark',
        onClick: () => {
          if (!draft.tractorId || (isTractor && !draft.trailerId)) {
            toast(isTractor ? 'Choisissez un tracteur et une remorque.' : 'Choisissez un véhicule.', {
              icon: 'alert-triangle', tone: 'amber'
            });
            return;
          }
          if (assignEnsemble(driverId, draft.tractorId, draft.trailerId || null)) {
            S.driverDraft = null;
            renderMail();
            renderIcons();
          }
        }
      }
    ]
  });

  /* Le bouton de confirmation reste inactif tant que le choix n'est pas complet. */
  const confirmButton = Array.from(document.querySelectorAll('#modal-actions button'))
    .find(button => /Confier/.test(button.textContent));
  if (confirmButton) {
    confirmButton.disabled = !ready;
    confirmButton.setAttribute('aria-disabled', String(!ready));
  }

  renderIcons();
}


/* Préchargement raisonné : uniquement les photos voisines du véhicule
   affiché. Charger les 66 photos d'un coup saturait le décodeur d'images
   et rendait le menu Flotte saccadé. */
const preloadedPhotos = new Set();

function preloadPhoto(src) {
  if (!src || preloadedPhotos.has(src)) return;
  preloadedPhotos.add(src);
  const image = new Image();
  image.decoding = 'async';
  image.src = src;
}

/* Vitrine : la nouvelle photo arrive en fondu, l'ancienne reste visible
   jusqu'à la fin du décodage (plus d'écran vide entre deux véhicules). */
function setFleetPhoto(visual, photo, alt, fallbackHtml) {
  if (!visual) return;

  let fallback = visual.querySelector('.truck-fallback');
  if (!fallback) {
    fallback = document.createElement('div');
    fallback.className = 'truck-fallback';
    fallback.setAttribute('aria-hidden', 'true');
    visual.appendChild(fallback);
  }
  if (fallback.dataset.html !== fallbackHtml) {
    fallback.innerHTML = fallbackHtml;
    fallback.dataset.html = fallbackHtml;
  }

  if (!photo) {
    fallback.classList.add('is-visible');
    visual.querySelectorAll('img.truck-photo').forEach(node => node.remove());
    visual.dataset.photo = '';
    return;
  }

  /* Même véhicule : on ne touche à rien (évite tout clignotement). */
  if (visual.dataset.photo === photo && visual.querySelector('img.truck-photo.is-current')) return;
  visual.dataset.photo = photo;

  const image = new Image();
  image.className = 'truck-photo';
  image.alt = alt;
  image.width = 1280;
  image.height = 853;
  image.decoding = 'async';
  image.style.opacity = '0';

  let settled = false;
  const reveal = () => {
    if (settled) return;
    settled = true;
    /* Le joueur a changé de véhicule entre-temps : on jette ce chargement. */
    if (visual.dataset.photo !== photo) {
      image.remove();
      return;
    }
    /* Image déjà décodée : le remplacement est instantané, sans fondu ni
       frame vide. L'ancienne photo reste affichée pendant le chargement. */
    visual.querySelectorAll('img.truck-photo').forEach(node => {
      if (node !== image) node.remove();
    });
    image.classList.add('is-current');
    image.style.opacity = '1';
    fallback.classList.remove('is-visible');
  };

  image.onload = reveal;
  image.onerror = () => {
    if (settled) return;
    settled = true;
    if (visual.dataset.photo !== photo) { image.remove(); return; }
    image.remove();
    fallback.classList.add('is-visible');
  };
  image.src = photo;
  visual.appendChild(image);

  if (typeof image.decode === 'function') {
    image.decode().then(reveal).catch(() => {});
  }
}

/* Concessionnaire : tous les véhicules (hors remorques) mélangés, du moins cher au plus cher. */
export function shopList() {
  return VEHICLES.filter(vehicle => vehicle.kind !== 'trailer')
    .sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
}

/* Les remorques restent séparées : elles ont leur propre catalogue. */
export function trailerShopList() {
  return VEHICLES.filter(vehicle => vehicle.kind === 'trailer')
    .sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
}

const VIEW_META = {
  carte: ['Carte du réseau', 'Les camions et les routes de votre continent'],
  missions: ['Missions de fret', 'Mission en cours et historique'],
  flotte: ['Flotte', 'Le véhicule, son état et son équipement'],
  mail: ['Mail', 'Les nouvelles de votre entreprise'],
  plus: ['Plus', 'Banque, statistiques et réglages'],
  banque: ['Banque', 'Prêts et remboursements'],
  statistiques: ['Statistiques', 'Revenus, coûts et performances'],
  objectifs: ['Objectifs', 'Vos défis de carrière'],
  compte: ['Compte', 'Profil, entreprise et achats'],
  classement: ['Classement', 'Saison 1 des transporteurs'],
  exploitation: ['Exploitation', 'Chauffeurs, tracteurs et remorques'],
  reseau: ['Réseau', 'Autorisations, réputation et agences'],
  guide: ['Guide', 'Boucle de jeu, règles et conseils'],
  recompenses: ['Récompenses', 'Pièces gagnées avec les publicités'],
  parametres: ['Paramètres', 'Sauvegarde, affichage et préférences']
};

/* Les écrans accessibles depuis le hub « Plus » gardent son onglet actif. */
const PLUS_SPACE = ['plus', 'banque', 'statistiques', 'objectifs', 'exploitation', 'reseau', 'guide', 'compte', 'classement', 'recompenses', 'parametres'];

const icon = (name, cls = 'w-4 h-4') => `<i data-lucide="${name}" class="${cls}"></i>`;

const coinIcon = (size = 14) => `<svg class="b-coin-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><use href="#b-coin-symbol"></use></svg>`;

function resaleIsCoins(vehicle) {
  return isCoinVehicle(vehicle);
}

function resaleAmount(vehicle) {
  return resaleIsCoins(vehicle)
    ? `${coinSaleValue(vehicle).toLocaleString('fr-FR')} pièces`
    : formatMoney(saleValue(vehicle));
}

function resaleAmountHtml(vehicle) {
  return resaleIsCoins(vehicle)
    ? `<span class="inline-flex items-center gap-1">${coinIcon(11)} ${coinSaleValue(vehicle).toLocaleString('fr-FR')} pièces</span>`
    : formatMoney(saleValue(vehicle));
}

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}

/* Vignette du produit : image fournie, sinon icône de catégorie. */
function productThumb(item, size = 'sm') {
  const name = item && (item.productName || item.cargoLabel);
  const src = name ? productImage(name) : null;
  const cls = size === 'lg' ? 'product-thumb product-thumb--lg' : 'product-thumb';
  if (!src) {
    return `<div class="${cls} product-thumb--fallback">${icon(item && item.cargoIcon ? item.cargoIcon : 'package', 'w-4 h-4')}</div>`;
  }
  return `<div class="${cls}"><img src="${src}" alt="" width="160" height="160" loading="eager" decoding="async"></div>`;
}

/* Icône produit compacte pour les tableaux d'offres et d'historique. */
function cargoIconHtml(item) {
  const name = item && (item.productName || item.cargoLabel);
  const src = name ? productImage(name) : null;
  if (src) {
    return `<span class="cargo-ico"><img src="${src}" alt="" width="160" height="160" loading="lazy" decoding="async"></span>`;
  }
  return `<span class="cargo-ico">${icon(item && item.cargoIcon ? item.cargoIcon : 'package', 'w-3.5 h-3.5 text-slate-400')}</span>`;
}

function cargoChipClass(id) {
  return {
    frais: 'chip--blue',
    adr: 'chip--rose',
    animaux: 'chip--green',
    fragile: 'chip--violet',
    hors_gabarit: 'chip--slate'
  }[id] || 'chip--amber';
}

export function currentCity() {
  if (!S.company) return null;
  const name = (S.truck && S.truck.city) || S.company.homeCity;
  return citiesOf(S.company.continent).find(city => city.name === name) || null;
}

/* ────────────────────────── Navigation ────────────────────────── */

export function showView(name) {
  if (!VIEW_META[name]) return;
  const previousView = S.view;
  S.view = name;
  /* Chaque changement de page repart du haut, comme dans Euro Coach Manager. */
  if (previousView !== name) window.scrollTo(0, 0);
  document.body.classList.toggle('map-view', name === 'carte');

  /* Photo de fond des menus, comme dans Euro Coach Manager.
     Les panneaux des menus Plus restent translucides sur cette photo. */
  const backdrops = { plus: 'plus', flotte: 'flotte', missions: 'missions', mail: 'mail' };
  const background = PLUS_SPACE.includes(name) ? 'plus' : backdrops[name];
  if (background) document.body.dataset.background = background;
  else document.body.removeAttribute('data-background');

  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('hidden', view.dataset.viewName !== name);
  });
  const activeView = PLUS_SPACE.includes(name) ? 'plus' : name;
  document.querySelectorAll('.nav-item[data-view]').forEach(button => {
    button.classList.toggle('active', button.dataset.view === activeView);
  });

  const meta = VIEW_META[name];
  const title = document.getElementById('pageTitle');
  const subtitle = document.getElementById('pageSubtitle');
  const mobileTitle = document.getElementById('mobile-view-title');
  if (title) title.textContent = meta[0];
  if (subtitle) subtitle.textContent = meta[1];
  if (mobileTitle) mobileTitle.textContent = meta[0];

  /* Comme Euro Coach : le bloc de titre disparaît sur la Flotte et la date
     n'encombre pas les menus de gestion. */
  const heading = document.getElementById('pageHeading');
  if (heading) heading.classList.toggle('hidden', name === 'flotte');
  const pageDate = document.getElementById('pageDate');
  const noDate = ['mail', 'plus', 'banque', 'statistiques', 'objectifs', 'reseau', 'guide', 'compte', 'classement', 'recompenses', 'parametres'];
  if (pageDate) pageDate.classList.toggle('hidden', noDate.includes(name));

  if (name === 'carte') {
    /* La carte peut ne pas avoir été initialisée si la partie a été chargée
       depuis les réglages ou si l'écran a été reconstruit. On la crée dès
       l'ouverture de l'onglet, puis on recalcule sa taille après affichage. */
    initMap();
    renderSiteMarkers();
    if (S.map) hideMapFallback();
    setTimeout(() => {
      invalidateMap();
      updateTruckPosition();
      if ((S.missions || []).length && !S.routeFocused) {
        focusMission();
        S.routeFocused = true;
      }
    }, 120);
    setTimeout(() => invalidateMap(), 620);
  }
  renderView();
  renderIcons();
}

export function renderAll() {
  renderHeader();
  updateClockUI();
  renderView();
  renderIcons();
}

function reputationTierKey(value) {
  const score = Number(value) || 0;
  if (score >= 90) return 'emerald';
  if (score >= 75) return 'blue';
  if (score >= 55) return 'amber';
  if (score >= 35) return 'slate';
  return 'rose';
}

function updateReputationWidget() {
  const widget = document.getElementById('reputation-widget');
  if (!widget) return;
  const value = Math.round(reputationOf(S.company));
  const tier = reputationTier(value);
  widget.dataset.tier = reputationTierKey(value);
  widget.title = `Réputation ${value}/100 · ${tier.label}`;
  const ring = document.getElementById('reputation-ring-value');
  if (ring) ring.style.strokeDasharray = `${Math.max(0, Math.min(100, value))} 100`;
  const score = document.getElementById('reputation-score');
  if (score) score.textContent = String(value);
}

function updateRewardsButton() {
  const button = document.getElementById('rewards-button');
  const badge = document.getElementById('rewards-notification-badge');
  if (!badge) return;
  /* Système Euro Coach : 1 récompense principale + 2 bonus par jour. */
  const status = getDailyRewardStatus();
  const extras = getDailyExtraStatus();
  const available = (status.claimed ? 0 : 1) + extras.filter(item => !item.claimed).length;
  badge.textContent = String(available);
  badge.classList.toggle('hidden', available <= 0);
  if (button) {
    button.classList.toggle('has-rewards', available > 0);
    button.title = available > 0
      ? `${available} récompense${available > 1 ? 's' : ''} à récupérer`
      : 'Récompenses du jour récupérées';
  }
}

function renderHeader() {
  const wallet = document.getElementById('walletAmount');
  if (wallet) wallet.textContent = formatMoney(S.money);

  updateReputationWidget();
  updateRewardsButton();

  const missionsBadge = document.getElementById('missions-badge');
  if (missionsBadge) {
    const count = (S.missions || []).length || S.offers.length;
    missionsBadge.textContent = String(count);
    missionsBadge.classList.toggle('hidden', count === 0);
  }

  const notifBadge = document.getElementById('notification-badge');
  if (notifBadge) {
    notifBadge.textContent = String(S.unread);
    notifBadge.classList.toggle('hidden', S.unread === 0);
  }
}

function renderView() {
  if (S.view === 'missions') renderMissions();
  if (S.view === 'flotte') renderFleet();
  if (S.view === 'mail') { renderMail(); renderIcons(); }
  if (PLUS_SPACE.includes(S.view)) renderPlus();
}

/* ────────────────────────── Missions ────────────────────────── */

function tabButton(tab, label, count) {
  const on = S.missionTab === tab;
  return `<button type="button" data-mtab="${tab}" class="seg-btn ${on ? 'is-on' : ''}">
    ${label}${count != null ? ` <span class="seg-count">${count}</span>` : ''}
  </button>`;
}

function missionKpi(label, value, tone = 'text-slate-900') {
  return `<div class="stat-tile"><p class="stat-label">${label}</p><p class="stat-value ${tone}">${value}</p></div>`;
}

export function renderMissions() {
  const tabs = document.getElementById('mission-tabs');
  if (tabs) {
    tabs.innerHTML = [
      tabButton('active', 'En cours', (S.missions || []).length),
      tabButton('history', 'Historique', (S.history || []).length)
    ].join('');
  }

  const host = document.getElementById('missions-content');
  if (!host) return;

  if (S.missionTab === 'history') renderMissionHistory(host);
  else renderMissionActive(host);

  renderIcons();
}

function selectedMission() {
  const missions = S.missions || [];
  return missions.find(mission => mission.id === S.missionSelectedId) || missions[0] || null;
}

function renderMissionActive(host) {
  const missions = S.missions || [];
  preloadProductImages(missions.slice(0, 8).map(mission => mission.offer.productName));
  if (!missions.length) {
    host.innerHTML = `
      <div class="panel-head">
        <p class="panel-title">Missions en cours</p>
        <p class="panel-sub">Journal de la journée</p>
      </div>
      ${emptyState('route', 'Aucune mission en cours. Les clients vous écrivent dans le Mail.')}
      <div class="p-4 pt-0 text-center">
        <button type="button" data-action="open-requests" class="btn-dark">Voir les demandes de fret</button>
      </div>`;
    return;
  }

  if (!missions.some(mission => mission.id === S.missionSelectedId)) {
    S.missionSelectedId = missions[0].id;
  }
  const mission = selectedMission();
  const missionTruck = (S.fleet || []).find(vehicle => vehicle.id === mission.truckId) || null;
  const missionDriver = mission.driverId ? (S.drivers || []).find(driver => driver.id === mission.driverId) : null;
  const switcher = missions.map(item => {
    const itemTruck = (S.fleet || []).find(vehicle => vehicle.id === item.truckId) || null;
    const itemDriver = item.driverId ? (S.drivers || []).find(driver => driver.id === item.driverId) : null;
    const pct = Math.round(missionProgress(item) * 100);
    return `<button type="button" class="mission-switch ${item.id === mission.id ? 'is-active' : ''}" data-action="mission-select" data-id="${item.id}">
      <span class="mission-switch__dot ${item.phase === 'driving' ? 'is-driving' : ''}"></span>
      <span class="min-w-0 flex-1 text-left">
        <span class="block text-[8px] font-bold uppercase tracking-wider text-slate-500">${esc(itemTruck ? itemTruck.plate : '')} · ${esc(itemTruck ? `${itemTruck.brand} ${itemTruck.model}` : 'Camion')}</span>
        <span class="block text-[10px] font-semibold text-slate-800 truncate">${esc(item.offer.fromName)} → ${esc(item.offer.toName)} · ${esc(itemDriver ? itemDriver.name : 'Sans chauffeur')}</span>
      </span>
      <span class="text-[9px] font-bold text-slate-600 tabular-nums">${pct}%</span>
    </button>`;
  }).join('');

  const offer = mission.offer;
  const ratio = Math.round(missionProgress(mission) * 100);
  const remainingMin = Math.max(0, mission.arriveAt - S.gameMinutes);
  const routeDistance = Number(mission.route && mission.route.distanceKm) || offer.distanceKm;
  const effectiveKm = mission.stop && Number(mission.stop.rejoinKm)
    ? Number(mission.stop.rejoinKm)
    : Number(mission.routeKm) || 0;
  const remainingKm = Math.max(0, Math.round(routeDistance - effectiveKm));
  const net = missionNetEstimate(offer, missionTruck);
  const loadingDone = S.gameMinutes >= mission.departAt;
  const driving = mission.phase === 'driving';

  host.innerHTML = `
    <div class="panel-head">
      <p class="panel-title">Missions en cours</p>
      <p class="panel-sub">${missions.length} camion${missions.length > 1 ? 's' : ''} en service</p>
    </div>

    <div class="mission-switcher">${switcher}</div>

    <div class="mission-journal">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          ${productThumb(offer, 'lg')}
          <div class="min-w-0">
            <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">${offer.shipper}${offer.shipperSector ? ` · ${offer.shipperSector}` : ''}</p>
            <p class="text-[16px] font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1.5 flex-wrap">${cityFlagByName(offer.fromName, 12)}<span>${offer.fromName}</span><span class="text-slate-400">→</span>${cityFlagByName(offer.toName, 12)}<span>${offer.toName}</span></p>
            <p class="text-[10px] text-slate-500 mt-0.5">${offer.productName || offer.cargoLabel}${offer.zoneLabel ? ` · ${offer.zoneLabel}` : ''} · ${formatTonnes(offer.weightKg)} · ${formatKm(offer.distanceKm)}</p>
            ${offer.ferry ? `<p class="text-[9px] font-semibold text-sky-700 mt-0.5 inline-flex items-center gap-1">${icon('ship', 'w-3 h-3')} ${esc(offer.ferry.label || 'Ferry Manche')} · ${formatMoney(offer.ferry.cost)} · ${formatDuration(offer.ferry.minutes)}</p>` : ''}
            <p class="text-[9px] text-slate-500 mt-0.5">${missionTruck ? `${esc(missionTruck.brand)} ${esc(missionTruck.model)}` : 'Camion'} · ${missionDriver ? esc(missionDriver.name) : 'Sans chauffeur'}</p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <span class="chip ${mission.phase === 'loading' ? 'chip--amber' : 'chip--green'}">${mission.phase === 'loading' ? 'Chargement' : 'En route'}</span>
          <p class="text-[18px] font-extrabold text-emerald-700 tabular-nums leading-none mt-2">${formatMoney(offer.price)}</p>
        </div>
      </div>

      <div class="mt-4">
        <div class="flex items-center justify-between text-[10px] text-slate-500">
          <span>Progression</span><b class="text-slate-900" id="mission-pct">${ratio} %</b>
        </div>
        <div class="gauge mt-1.5"><span id="mission-progress-bar" style="width:${ratio}%"></span></div>
        <div class="flex items-center justify-between mt-2 text-[10px] text-slate-500">
          <span>Temps restant</span><b class="text-slate-900" id="mission-eta">${formatDuration(remainingMin)}</b>
        </div>
      </div>

      <ol class="mission-steps">
        <li class="mission-step is-done">
          <span class="mission-step-dot">${icon('check', 'w-3 h-3')}</span>
          <div><p>Départ</p><span>${formatGameDateTime(mission.startedAt)}</span></div>
        </li>
        <li class="mission-step ${loadingDone ? 'is-done' : 'is-current'}">
          <span class="mission-step-dot">${loadingDone ? icon('check', 'w-3 h-3') : icon('package', 'w-3 h-3')}</span>
          <div><p>Chargement</p><span>Fin ${formatGameDateTime(mission.departAt)}</span></div>
        </li>
        <li class="mission-step ${driving ? 'is-current' : ''}">
          <span class="mission-step-dot">${icon('truck', 'w-3 h-3')}</span>
          <div><p>En route</p><span>${driving ? `${ratio} % · ${formatKm(remainingKm)} restants` : 'Départ à ' + formatGameDateTime(mission.departAt)}</span></div>
        </li>
        <li class="mission-step">
          <span class="mission-step-dot">${icon('flag', 'w-3 h-3')}</span>
          <div><p>Livraison avant</p><span>${formatGameDateTime(offer.deadlineAt)}</span></div>
        </li>
      </ol>

      ${missionStopsBlock(mission)}

      <div class="grid grid-cols-2 sm:grid-cols-4 border-t border-slate-100 mt-4">
        ${missionKpi('Arrivée estimée', formatGameTime(mission.arriveAt))}
        ${missionKpi('Distance restante', formatKm(remainingKm))}
        ${missionKpi('Net estimé', formatSignedMoney(net.net), net.net >= 0 ? 'text-emerald-700' : 'text-rose-700')}
        ${missionKpi('Échéance', formatGameTime(offer.deadlineAt))}
      </div>

      <div class="flex flex-wrap gap-2 p-4">
        <button type="button" class="btn-dark" data-action="focus-mission" data-id="${mission.id}">${icon('map', 'w-4 h-4')} Voir sur la carte</button>
        <button type="button" class="btn-light" data-action="mission-open" data-id="${mission.id}">Détail de la mission</button>
      </div>
    </div>`;
}

function renderMissionHistory(host) {
  const all = Array.isArray(S.history) ? S.history : [];
  const period = Number(S.histPeriod) || 0;
  const from = period ? S.gameMinutes - period * 1440 : 0;
  let records = all.filter(record => Number(record.arrivedAt) >= from);
  if (S.histStatus === 'late') records = records.filter(record => Number(record.lateMinutes) > 0);
  if (S.histStatus === 'ontime') records = records.filter(record => !(Number(record.lateMinutes) > 0));
  preloadProductImages(records.slice(0, 20).map(record => record.productName));

  const totalNet = records.reduce((sum, record) => sum + (Number(record.net) || 0), 0);
  const totalKm = records.reduce((sum, record) => sum + (Number(record.distanceKm) || 0), 0);

  host.innerHTML = `
    <div class="panel-head">
      <p class="panel-title">Historique des livraisons</p>
      <p class="panel-sub">${records.length} livraison${records.length > 1 ? 's' : ''} · ${formatKm(totalKm)} · net ${formatSignedMoney(totalNet)}</p>
    </div>

    <div class="mission-toolbar">
      <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-slate-500"></i>
      <select data-action="history-filter" data-field="period" data-action-on="change" class="mission-filter">
        <option value="1" ${period === 1 ? 'selected' : ''}>Aujourd’hui</option>
        <option value="7" ${period === 7 ? 'selected' : ''}>7 derniers jours</option>
        <option value="30" ${period === 30 ? 'selected' : ''}>30 derniers jours</option>
        <option value="0" ${period === 0 ? 'selected' : ''}>Tout l’historique</option>
      </select>
      <select data-action="history-filter" data-field="status" data-action-on="change" class="mission-filter">
        <option value="" ${!S.histStatus ? 'selected' : ''}>Tous les statuts</option>
        <option value="ontime" ${S.histStatus === 'ontime' ? 'selected' : ''}>À l’heure</option>
        <option value="late" ${S.histStatus === 'late' ? 'selected' : ''}>En retard</option>
      </select>
      <button type="button" data-action="history-reset" class="mission-filter-reset">Réinitialiser</button>
      <span class="ml-auto text-[9px] font-medium text-slate-500">${records.length} résultat${records.length > 1 ? 's' : ''}</span>
    </div>

    ${records.length ? `
      <div class="mission-table-head mission-table-head--history">
        <span>Date</span><span>Trajet</span><span>Marchandise</span><span>Distance</span><span>Retard</span><span class="text-right">Net</span><span></span>
      </div>
      <div>
        ${records.map(record => `
          <button type="button" class="mission-table-row mission-table-row--history" data-action="history-open" data-id="${record.id}">
            <span class="mt-date">${formatGameDateCompact(record.arrivedAt)}<small>${formatGameTime(record.arrivedAt)}</small></span>
            <span class="mt-route"><span class="mt-cities">${cityFlagByName(record.fromName)} <span>${record.fromName}</span> ${icon('arrow-right', 'w-3 h-3 inline-block')} ${cityFlagByName(record.toName)} <span>${record.toName}</span></span></span>
            <span class="mt-cargo">${cargoIconHtml(record)}<span class="cargo-name">${record.productName || record.cargoLabel}</span></span>
            <span class="mt-distance">${formatKm(record.distanceKm)}</span>
            <span class="mt-eta">${Number(record.lateMinutes) > 0 ? `<span class="chip chip--rose">${formatDuration(record.lateMinutes)}</span>` : '<span class="chip chip--green">À l’heure</span>'}</span>
            <span class="mt-price ${record.net >= 0 ? '' : 'text-rose-700'}"><b>${formatSignedMoney(record.net)}</b><small>net</small></span>
            <span class="mt-chevron">${icon('chevron-right', 'w-4 h-4')}</span>
          </button>`).join('')}
      </div>`
      : emptyState('history', all.length ? 'Aucune livraison sur cette période.' : 'Aucune livraison effectuée pour le moment.')}`;
}

function emptyState(iconName, text) {
  return `<div class="empty-state">${icon(iconName, 'w-5 h-5 mx-auto mb-2')}<p>${text}</p></div>`;
}

function missionStopsBlock(mission) {
  if (!mission) return '';
  if (mission.phase !== 'driving' && !mission.stop) return '';
  const stop = mission.stop;
  if (stop) {
    const stateLabel = stop.autoFuel && stop.state === 'pending' ? 'Plein automatique prévu'
      : stop.state === 'pending' ? 'Arrêt prévu'
        : stop.state === 'detour' ? 'Détour vers le site'
          : stop.state === 'service' ? 'Service en cours'
            : 'Départ du site vers la destination';
    return `
      <div class="mt-4 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-[9px] font-bold uppercase tracking-wider text-sky-800">${stateLabel}</p>
            <p class="text-[12px] font-semibold text-slate-900 mt-0.5">${esc(stop.siteName)} · ${esc(stop.city)}</p>
            <p class="text-[9px] text-slate-600 mt-0.5">Arrêt au km ${Math.round(stop.km)} · détour ${formatKm(Math.round(stop.detourKm))} · ${formatDuration(stop.totalMinutes)}</p>
            <p class="text-[9px] text-slate-600 mt-0.5">Réinsertion ${Math.round((Number(stop.rejoinKm) || 0) - (Number(stop.km) || 0))} km plus loin, vers la destination.</p>
            ${stop.result ? `<p class="text-[9px] font-semibold text-sky-800 mt-1">${esc(stop.result)}</p>` : ''}
            <p class="text-[9px] text-slate-500 mt-1">Après le service, le camion quitte le site et rejoint le point de route le plus proche devant lui, sans revenir au point d’arrêt.</p>
          </div>
          ${stop.state === 'pending' && !stop.autoFuel ? `<button type="button" class="btn-light shrink-0" data-action="mission-stop-cancel" data-id="${mission.id}">Annuler</button>` : ''}
        </div>
      </div>`;
  }

  const proposals = availableMissionStops(mission);
  return `
    <div class="mt-4 rounded-xl border border-slate-200 p-3">
      <div class="flex items-center justify-between gap-2">
        <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Révision en route</p>
        <span class="text-[9px] text-slate-400">${proposals.length} garage${proposals.length > 1 ? 's' : ''} devant</span>
      </div>
      <p class="text-[9px] text-slate-500 mt-1">Les réparations restent manuelles. Choisissez un garage devant le camion : il continuera jusqu’au point prévu, sera révisé, puis rejoindra la route au plus court vers la destination. Le carburant, lui, est géré automatiquement par le chauffeur.</p>
      ${proposals.length ? `<div class="mt-2 grid grid-cols-1 gap-1.5">
        ${proposals.slice(0, 6).map(plan => `
          <button type="button" class="site-action" data-action="mission-stop-add" data-id="${mission.id}" data-site="${plan.siteId}">
            <span class="site-marker-inline site-marker-inline--garage">${icon('wrench', 'w-3.5 h-3.5')}</span>
            <span class="min-w-0 flex-1 text-left">
              <b class="block text-[10px] font-semibold text-slate-900 truncate">${esc(plan.siteName)}</b>
              <span class="block text-[8.5px] text-slate-500">${esc(plan.city)} · à ${formatKm(Math.round(plan.kmAhead))} · détour ${formatKm(Math.round(plan.detourKm))} · ${formatDuration(plan.totalMinutes)}</span>
            </span>
            <span class="site-action__cta">Programmer</span>
          </button>`).join('')}
      </div>` : `<p class="text-[9px] text-slate-400 mt-2">Aucun garage devant le camion sur cet itinéraire.</p>`}
    </div>`;
}

function activeMissionDetail(mission = selectedMission()) {
  if (!mission) return emptyState('route', 'Aucune mission en cours.');
  const offer = mission.offer;
  const truck = (S.fleet || []).find(vehicle => vehicle.id === mission.truckId) || null;
  const driver = mission.driverId ? (S.drivers || []).find(item => item.id === mission.driverId) : null;
  const ratio = Math.round(missionProgress(mission) * 100);
  const phase = mission.phase === 'loading' ? 'Chargement en cours' : 'En route';
  const remaining = Math.max(0, mission.arriveAt - S.gameMinutes);
  const instantCost = missionInstantFinishCost(mission);
  const coins = Number(S.coins) || 0;
  const canInstant = coins >= instantCost;
  const remainingKm = Math.max(1, Math.round(
    (Number(mission.route && mission.route.distanceKm) || 0) - (Number(mission.routeKm) || 0)
  ));

  return `
    <div class="detail-hero">
      <div class="flex items-center justify-between gap-2">
        <span class="chip chip--green">${phase}</span>
        <span class="text-[10px] font-semibold text-slate-500">${formatMoney(offer.price)}</span>
      </div>
      <div class="flex items-center gap-3 mt-2">
        ${productThumb(offer, 'lg')}
        <div class="detail-route">
          <span class="detail-city">${cityFlagByName(offer.fromName, 12)} ${offer.fromName}</span>
          <span class="detail-arrow">${icon('arrow-right', 'w-4 h-4')}</span>
          <span class="detail-city">${cityFlagByName(offer.toName, 12)} ${offer.toName}</span>
        </div>
      </div>
      <div class="flex items-center justify-between mt-3 text-[10px] text-slate-500">
        <span>Progression</span><b class="text-slate-900" id="mission-pct">${ratio} %</b>
      </div>
      <div class="gauge mt-1"><span id="mission-progress-bar" style="width:${ratio}%"></span></div>
      <div class="flex items-center justify-between mt-2 text-[10px] text-slate-500">
        <span>Temps restant</span><b class="text-slate-900" id="mission-eta">${formatDuration(remaining)}</b>
      </div>
    </div>

    <dl class="mt-3">
      <div class="kv"><dt>Camion</dt><dd>${truck ? `${esc(truck.brand)} ${esc(truck.model)}` : '—'}</dd></div>
      <div class="kv"><dt>Chauffeur</dt><dd>${driver ? esc(driver.name) : 'Sans chauffeur'}</dd></div>
      <div class="kv"><dt>Expéditeur</dt><dd>${offer.shipper}${offer.shipperSector ? `<span class="block text-[9px] font-normal text-slate-400">${offer.shipperSector}</span>` : ''}</dd></div>
      <div class="kv"><dt>Marchandise</dt><dd>${offer.productName || offer.cargoLabel} · ${offer.cargoLabel}</dd></div>
      <div class="kv"><dt>Distance</dt><dd>${formatKm(offer.distanceKm)}</dd></div>
      <div class="kv"><dt>Départ</dt><dd>${formatGameDateTime(mission.departAt)}</dd></div>
      <div class="kv"><dt>Arrivée estimée</dt><dd>${formatGameDateTime(mission.arriveAt)}</dd></div>
      ${offer.ferry ? `<div class="kv"><dt>${esc(offer.ferry.label || 'Ferry Manche')}</dt><dd>${formatMoney(offer.ferry.cost)} · ${formatDuration(offer.ferry.minutes)}</dd></div>` : ''}
      <div class="kv"><dt>Livraison avant</dt><dd>${formatGameDateTime(offer.deadlineAt)}</dd></div>
    </dl>

    ${missionStopsBlock(mission)}

    <button type="button" class="btn-light w-full mt-3" data-action="mission-finish-instant" data-id="${mission.id}" ${canInstant ? '' : 'disabled'}>
      ${icon('zap', 'w-4 h-4')} Terminer instantanément · ${instantCost} pièces
    </button>
    <p class="text-[9px] text-slate-500 mt-1.5">
      ${remainingKm} km restants · 1 pièce par tranche de 25 km · la livraison rapporte 1 pièce.
    </p>
    ${canInstant ? '' : `<p class="text-[9px] font-semibold text-rose-600 mt-1">Il manque ${instantCost - coins} pièce${instantCost - coins > 1 ? 's' : ''}.</p>`}

    <button type="button" class="btn-dark w-full mt-2" data-action="focus-mission" data-id="${mission.id}">
      ${icon('map', 'w-4 h-4')} Voir le véhicule sur la carte
    </button>`;
}

function historyDetail(record) {
  return `
    <div class="detail-hero">
      <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Dernière livraison</p>
      <div class="flex items-center gap-3 mt-1">
        ${productThumb(record, 'lg')}
        <div class="detail-route">
          <span class="detail-city">${cityFlagByName(record.fromName, 12)} ${record.fromName}</span>
          <span class="detail-arrow">${icon('arrow-right', 'w-4 h-4')}</span>
          <span class="detail-city">${cityFlagByName(record.toName, 12)} ${record.toName}</span>
        </div>
      </div>
      <p class="text-[10px] text-slate-500 mt-1">${formatGameDate(record.arrivedAt)} · ${formatGameTime(record.arrivedAt)}</p>
    </div>
    <dl class="mt-3">
      <div class="kv"><dt>Marchandise</dt><dd>${record.productName || record.cargoLabel}</dd></div>
      <div class="kv"><dt>Distance</dt><dd>${formatKm(record.distanceKm)}</dd></div>
      <div class="kv"><dt>Prix du fret</dt><dd class="pos">${formatMoney(record.price)}</dd></div>
      <div class="kv"><dt>Pénalité</dt><dd class="${record.penalty ? 'neg' : ''}">${record.penalty ? `−${formatMoney(record.penalty)}` : 'Aucune'}</dd></div>
      <div class="kv"><dt>Retard</dt><dd class="${record.lateMinutes ? 'neg' : 'pos'}">${record.lateMinutes ? formatDuration(record.lateMinutes) : 'Aucun'}</dd></div>
      <div class="kv"><dt>Revenu net</dt><dd class="${record.net >= 0 ? 'pos' : 'neg'}">${formatSignedMoney(record.net)}</dd></div>
    </dl>
    <p class="text-[9px] text-slate-400 mt-3">Le détail complet des opérations est dans « Plus → Finances ».</p>`;
}

/* ────────────────────────── Flotte ────────────────────────── */

const BADGE_SHAPES = {
  fleur: `
    <circle r="10" fill="#1e3a8a" stroke="#fbbf24" stroke-width="1"/>
    <path d="M0 -6.2c1.5 2.3 2.3 3.9 2.3 5.2 0 1-.6 1.9-1.6 2.3.6.8 1 1.6 1 2.5 0 1.5-1 2.7-2.4 3.1V9.5h-1.2V6.9C-3.3 6.5-4.3 5.3-4.3 3.8c0-.9.4-1.7 1-2.5-.9-.4-1.5-1.3-1.5-2.3 0-1.3.8-2.9 2.3-5.2.5 1.7.9 2.7 1.4 3.1.5-.4.9-1.4 1.1-3.1z" fill="#fbbf24"/>
  `,
  sun: `
    <circle r="10" fill="#0f172a"/>
    <g stroke="#dc2626" stroke-width="1.3" stroke-linecap="round">
      <path d="M0 -7.6V-5.4M0 7.6V5.4M-7.6 0H-5.4M7.6 0H5.4"/>
      <path d="M-5.4 -5.4l1.5 1.5M5.4 5.4l-1.5-1.5M-5.4 5.4l1.5-1.5M5.4 -5.4l-1.5 1.5"/>
    </g>
    <circle r="4.1" fill="#dc2626"/>
  `,
  bull: `
    <circle r="10" fill="#7f1d1d" stroke="#e5e7eb" stroke-width="1"/>
    <path d="M-6.8 -4.1c1.4 1.8 3 2.4 4.4 2.5L-2.4 -6l2 4.4c.1.1.3.1.4 0L2 -6l.4 4.4c1.4-.1 3-.7 4.4-2.5 1.2 3.6-.5 7.6-4.8 8.6C-2.7 3.5-4.4-.5-6.8-4.1z" fill="#f8fafc"/>
    <circle cx="-1.7" cy=".1" r=".75" fill="#7f1d1d"/>
    <circle cx="1.7" cy=".1" r=".75" fill="#7f1d1d"/>
  `,
  bullstar: `
    <circle r="10" fill="#111827"/>
    <path d="M0 -8.2l2.4 5 5.5.8-4 3.9.9 5.5L0 4.4l-4.8 2.8.9-5.5-4-3.9 5.5-.8z" fill="none" stroke="#dc2626" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M-4.8 -2.9c1 1.3 2.1 1.7 3.1 1.8L-1.7 -4.2l1.4 3.1c.1.1.2.1.3 0l1.4-3.1.3 3.1c1-.1 2.1-.5 3.1-1.8.9 2.5-.3 5.4-3.4 6.1C-2.9 2.5-5.7-.4-4.8-2.9z" fill="#cbd5e1"/>
  `,
  lion: `
    <circle r="10" fill="#0f172a"/>
    <path d="M0 -8l1.6 2.2 2.6-1.1-.2 2.8 2.6.9-1.7 2.2 1.5 2.4-2.8.2-.7 2.7L0 6.6l-2.9 2.7-.7-2.7-2.8-.2 1.5-2.4L-6.6 1.8l2.6-.9-.2-2.8 2.6 1.1z" fill="#cbd5e1"/>
    <path d="M-3.8 -4.2l-1.4-2 2.6.7M3.8 -4.2l1.4-2-2.6.7" fill="#cbd5e1"/>
    <circle r="4.3" fill="#94a3b8"/>
    <circle cx="-1.4" cy="-.4" r=".55" fill="#0f172a"/>
    <circle cx="1.4" cy="-.4" r=".55" fill="#0f172a"/>
    <path d="M-1.2 1.6h2.4l-1.2 1.4z" fill="#0f172a"/>
  `,
  goldlion: `
    <circle r="10" fill="#1c1917"/>
    <path d="M0 -8l1.6 2.2 2.6-1.1-.2 2.8 2.6.9-1.7 2.2 1.5 2.4-2.8.2-.7 2.7L0 6.6l-2.9 2.7-.7-2.7-2.8-.2 1.5-2.4L-6.6 1.8l2.6-.9-.2-2.8 2.6 1.1z" fill="#f59e0b"/>
    <path d="M-3.8 -4.2l-1.4-2 2.6.7M3.8 -4.2l1.4-2-2.6.7" fill="#f59e0b"/>
    <circle r="4.3" fill="#fbbf24"/>
    <circle cx="-1.4" cy="-.4" r=".55" fill="#78350f"/>
    <circle cx="1.4" cy="-.4" r=".55" fill="#78350f"/>
    <path d="M-1.2 1.6h2.4l-1.2 1.4z" fill="#78350f"/>
  `,
  boltred: `
    <circle r="10" fill="#b91c1c" stroke="#f8fafc" stroke-width="1"/>
    <path d="M1.2 -7.2L-4.6 .2h3.7l-1 6.9L4.6 -1.4H.9z" fill="#fbbf24"/>
  `,
  boltblack: `
    <path d="M0 -9.4l7.4 4.3v10.2L0 9.4l-7.4-4.3V-5.1z" fill="#111827" stroke="#cbd5e1" stroke-width="1"/>
    <path d="M1.1 -6.4L-4.5 .3h3.5l-.9 6.2L4.2 -1.2H.8z" fill="#f8fafc"/>
  `,
  axe: `
    <circle r="10" fill="#1d4ed8" stroke="#cbd5e1" stroke-width="1"/>
    <rect x="-.9" y="-6.2" width="1.8" height="11.2" rx=".9" fill="#cbd5e1"/>
    <path d="M-1 -5.6l-5.2 2.4v6.4l5.2 2.4zM1 -5.6l5.2 2.4v6.4L1 5.6z" fill="#e2e8f0"/>
    <path d="M-1 -5.6l-5.2 2.4 5.2 2.4zM1 -5.6l5.2 2.4L1 -.8z" fill="#94a3b8"/>
  `,
  spartan: `
    <circle r="10" fill="#7f1d1d" stroke="#f59e0b" stroke-width="1"/>
    <path d="M-5.8 -1.4C-5.8 -5 -3.2 -7.6 0 -7.6s5.8 2.6 5.8 6.2c0 2.2-1.1 4.1-2.8 5.2l.4 2.2H-3.4l.4-2.2C-4.7 2.7-5.8 .8-5.8 -1.4z" fill="#fbbf24"/>
    <path d="M-6.4 -4.6C-5.2-7.8-2.9-9.4 0-9.4s5.2 1.6 6.4 4.8c-2-1.4-4-2-6.4-2s-4.4.6-6.4 2z" fill="#dc2626"/>
    <path d="M-2.2 .2h1.4v3.4h-1.4zM.8 .2h1.4v3.4H.8z" fill="#7f1d1d"/>
    <path d="M-1.4 1.4h2.8v1.1h-2.8z" fill="#7f1d1d"/>
  `,
  mountain: `
    <circle r="10" fill="#1e3a8a" stroke="#e2e8f0" stroke-width="1"/>
    <path d="M-7 4.2L-2.6 -5.4 0 -.2l1.9 -3.1L7 4.2z" fill="#f8fafc"/>
    <path d="M-2.6 -5.4l1.5 3.1-1.5 1.1-1.2-1.1z" fill="#cbd5e1"/>
  `,
  rhino: `
    <path d="M0 -9.4l7.2 2.1v5.2c0 5-4.1 8.4-7.2 10.3-3.1-1.9-7.2-5.3-7.2-10.3v-5.2z" fill="#14532d" stroke="#f59e0b" stroke-width="1"/>
    <path d="M-4.6 2.2c0-2.2 1.7-3.8 4.2-3.8h2.8l2.2-2.2 1 2.2c1.1.5 1.8 1.6 1.8 2.8V5h-2.2l-1 2h-1.9l-1-2h-2.6l-1 2h-1.9l-.4-4.8z" fill="#fbbf24"/>
    <path d="M-4.6 .4l-1.6-2.5 1.9.2.8 1.9z" fill="#fbbf24"/>
  `,
  snowflake: `
    <circle r="10" fill="#1e3a8a" stroke="#e2e8f0" stroke-width="1"/>
    <g stroke="#f8fafc" stroke-width="1.3" stroke-linecap="round">
      <path d="M0 -6.6V6.6M-5.7 -3.3L5.7 3.3M-5.7 3.3L5.7 -3.3"/>
      <path d="M0 -6.6l-1.5 1.6M0 -6.6l1.5 1.6M0 6.6l-1.5-1.6M0 6.6l1.5-1.6"/>
      <path d="M-5.7 -3.3l2.1.1M-5.7 -3.3l.1 2.1M5.7 3.3l-2.1-.1M5.7 3.3l-.1-2.1"/>
      <path d="M-5.7 3.3l2.1-.1M-5.7 3.3l.1-2.1M5.7 -3.3l-2.1.1M5.7 -3.3l-.1 2.1"/>
    </g>
  `,
  bear: `
    <circle r="10" fill="#1e3a8a" stroke="#e2e8f0" stroke-width="1"/>
    <path d="M-6.2 4.2c.5-2 1.6-3.2 3.2-4.2.5-2 2-3.3 3.8-3.3 1.6 0 3 .8 3.7 2l1.6.3c1.4 0 2.4 1 2.4 2.2 0 .8-.4 1.4-1 1.8.2.4.3.8.3 1.2H-6.2z" fill="#f8fafc"/>
    <circle cx="6.4" cy="-.8" r=".5" fill="#1e3a8a"/>
    <path d="M-4.2 4.2l.6 1.6M-1 4.2l.5 1.6M1.8 4.2l.5 1.6M4.6 4.2l.5 1.6" stroke="#f8fafc" stroke-width="1.4" stroke-linecap="round"/>
  `,
  condor: `
    <path d="M0 -9.2L8.6 8.4H-8.6z" fill="#b91c1c" stroke="#f59e0b" stroke-width="1"/>
    <path d="M0 -5.4l1.4 2.8 3.6.6-2.6 2.4.7 3.5L0 2.6l-3.1 1.3.7-3.5-2.6-2.4 3.6-.6z" fill="#fbbf24"/>
    <path d="M-4.4 2.2L0 -2l4.4 4.2-2.6-.6L0 3.8l-1.8-2.2z" fill="#fde68a"/>
  `,
  sunlogo: `
    <circle r="10" fill="#16a34a" stroke="#f8fafc" stroke-width="1"/>
    <circle r="3.8" fill="#f97316"/>
    <g stroke="#fbbf24" stroke-width="1.4" stroke-linecap="round">
      <path d="M0 -7.2V-5.2M0 7.2V5.2M-7.2 0H-5.2M7.2 0H5.2"/>
      <path d="M-5.1 -5.1l1.4 1.4M5.1 5.1l-1.4-1.4M-5.1 5.1l1.4-1.4M5.1 -5.1l-1.4 1.4"/>
    </g>
  `,
  swirl: `
    <circle r="10" fill="#2563eb"/>
    <g fill="#f8fafc">
      <path d="M0 -7.6c3.6 0 6.6 2.4 7.4 5.6-2.6-1.4-5.4-1.1-7.4.8-2-1.9-4.8-2.2-7.4-.8.8-3.2 3.8-5.6 7.4-5.6z"/>
      <path d="M7.2 -1.2c1.4 3.2.5 6.9-2.2 9.2-1.2-2.7-3.5-4.3-6-4.2 0-2.7-1.3-5.2-3.4-6.6 3.2-1.5 7.2-.8 9.6 1.6z" opacity=".9"/>
      <path d="M-7.2 -1.2c-1.4 3.2-.5 6.9 2.2 9.2 1.2-2.7 3.5-4.3 6-4.2 0-2.7 1.3-5.2 3.4-6.6-3.2-1.5-7.2-.8-9.6 1.6z" opacity=".75"/>
    </g>
  `,
  maple: `
    <circle r="10" fill="#111827"/>
    <path d="M0 -7.8l1.2 2.6 2.4-.9-.7 2.7 2.2.8-1.8 1.8 1.4 1.9-2.6.3.4 2.4L0 2.9l-2.5 1.5.4-2.4-2.6-.3 1.4-1.9-1.8-1.8 2.2-.8-.7-2.7 2.4.9z" fill="#cbd5e1"/>
    <circle r="8.6" fill="none" stroke="#64748b" stroke-width="1.5" stroke-dasharray="2.2 2.2"/>
  `,
  molecule: `
    <circle r="10" fill="#1d4ed8" stroke="#f8fafc" stroke-width="1"/>
    <path d="M0 -4.2L-3.7 2.2M0 -4.2L3.7 2.2M-3.7 2.2L3.7 2.2" stroke="#e2e8f0" stroke-width="1.2"/>
    <g fill="#cbd5e1">
      <circle cx="0" cy="-4.2" r="2.3"/>
      <circle cx="-3.7" cy="2.2" r="2.3"/>
      <circle cx="3.7" cy="2.2" r="2.3"/>
    </g>
  `,
  pinwheel: `
    <circle r="10" fill="#78350f" stroke="#f8fafc" stroke-width="1"/>
    <g fill="#f97316">
      <path d="M0 0L-1.4 -7.6 2.8 -6.4z"/>
      <path d="M0 0L7.6 -1.4 6.4 2.8z"/>
      <path d="M0 0L1.4 7.6 -2.8 6.4z"/>
      <path d="M0 0L-7.6 1.4 -6.4 -2.8z"/>
    </g>
    <circle r="1.6" fill="#fde68a"/>
  `
};

function brandBadge(brandId, x = 0, y = 0, scale = 1) {
  const brand = BRANDS[brandId] || BRANDS.auvray;
  return `<g transform="translate(${x} ${y}) scale(${scale})">${BADGE_SHAPES[brand.badge] || BADGE_SHAPES.fleur}</g>`;
}

function vanArt(vehicle) {
  const brand = BRANDS[vehicle.brandId] || BRANDS.auvray;
  const body = vehicle.color || '#f8fafc';
  const dark = ['#111827', '#1d4ed8', '#b91c1c', '#4d5d2a', '#64748b', '#1e3a8a', '#475569', '#14b8a6'].includes(body);
  const outline = dark ? '#475569' : '#cbd5e1';
  const belt = dark ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.9)';
  const text = dark ? '#e2e8f0' : '#64748b';
  const fourgon = familyOf(vehicle) === 'fourgon';
  const highRoof = fourgon
    ? `<path d="M104 62V46c0-5 4-9 9-9h198v25z" fill="${body}" stroke="${outline}" stroke-width="2"/>
       <path d="M318 62V50c0-5 4-9 9-9h35c9 0 17 4 22 11l10 14z" fill="${body}" stroke="${outline}" stroke-width="2"/>`
    : '';

  return `<svg viewBox="0 0 520 200" role="img" aria-label="${brand.name} ${vehicle.model}">
    <ellipse cx="260" cy="174" rx="200" ry="9" fill="#0f172a" opacity=".10"/>
    <path d="M96 146V78c0-9 7-16 16-16h206v84z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    ${highRoof}
    <path d="M318 62h44c9 0 17 4 22 11l38 52c2 3 3 6 3 10v11H318z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M330 72h28c5 0 10 2 13 6l24 33h-65z" fill="#bae6fd" opacity=".9"/>
    <path d="M342 78h16c3 0 6 1 8 4l16 24h-40z" fill="#e0f2fe"/>
    <rect x="104" y="70" width="200" height="64" rx="3" fill="${belt}" opacity=".55"/>
    <path d="M104 134h394" stroke="${outline}" stroke-width="2"/>
    <rect x="96" y="146" width="402" height="9" rx="4" fill="#334155"/>
    <rect x="92" y="110" width="10" height="15" rx="3" fill="#f59e0b"/>
    <rect x="420" y="118" width="10" height="10" rx="3" fill="#fde68a"/>
    <g fill="#0f172a"><circle cx="176" cy="155" r="26"/><circle cx="376" cy="155" r="26"/></g>
    <g fill="#cbd5e1"><circle cx="176" cy="155" r="9"/><circle cx="376" cy="155" r="9"/></g>
    <path d="M316 62v84" stroke="${outline}" stroke-width="1.6"/>
    <text x="118" y="100" font-size="13" font-weight="800" letter-spacing="2" fill="${text}" font-family="Inter, sans-serif">${brand.name.toUpperCase()}</text>
    <text x="118" y="116" font-size="9" letter-spacing="2.2" fill="${text}" opacity=".8" font-family="Inter, sans-serif">${vehicle.model.toUpperCase()}</text>
    ${brandBadge(vehicle.brandId, 404, 101, 1.25)}
  </svg>`;
}

function tractorArt(vehicle) {
  const brand = BRANDS[vehicle.brandId] || BRANDS.auvray;
  const body = vehicle.color || '#4b5563';
  const dark = ['#111827', '#1d4ed8', '#b91c1c', '#4d5d2a', '#64748b', '#1e3a8a', '#475569', '#14b8a6', '#4b5563', '#334155'].includes(body);
  const outline = dark ? '#475569' : '#cbd5e1';
  const text = dark ? '#e2e8f0' : '#64748b';

  return `<svg viewBox="0 0 520 200" role="img" aria-label="${brand.name} ${vehicle.model}">
    <ellipse cx="270" cy="176" rx="210" ry="9" fill="#0f172a" opacity=".10"/>
    <rect x="86" y="136" width="380" height="10" rx="4" fill="#334155"/>
    <path d="M232 124h72l-7 12h-58z" fill="#1e293b"/>
    <rect x="146" y="112" width="92" height="24" rx="10" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.5"/>
    <path d="M146 124h92" stroke="#94a3b8" stroke-width="1"/>
    <path d="M318 144V58c0-10 7-16 17-16h40c27 0 50 11 65 32l23 34c2 3 3 6 3 9v27z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M318 58h40c24 0 45 8 60 24l9 10H318z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M380 60h25c14 0 26 5 35 16l18 24h-78z" fill="#bae6fd" opacity=".92"/>
    <path d="M390 66h16c9 0 17 4 23 11l11 15h-50z" fill="#e0f2fe"/>
    <rect x="332" y="64" width="34" height="30" rx="4" fill="#bae6fd" opacity=".9"/>
    <path d="M374 60v80M318 84h56" stroke="${outline}" stroke-width="1.4"/>
    <rect x="350" y="103" width="14" height="3" rx="1.5" fill="${text}"/>
    <rect x="432" y="86" width="28" height="34" rx="3" fill="#111827"/>
    <rect x="438" y="128" width="16" height="6" rx="2" fill="#fde68a"/>
    <rect x="432" y="124" width="12" height="5" rx="2" fill="#f8fafc" opacity=".85"/>
    <path d="M318 134h150v9H318z" fill="#334155"/>
    <text x="322" y="126" font-size="8" font-weight="700" letter-spacing="1.6" fill="${text}" font-family="Inter, sans-serif">${brand.name.toUpperCase()}</text>
    ${brandBadge(vehicle.brandId, 446, 103, 1.35)}
    <g fill="#0f172a"><circle cx="150" cy="152" r="25"/><circle cx="209" cy="152" r="25"/><circle cx="404" cy="152" r="25"/></g>
    <g fill="#cbd5e1"><circle cx="150" cy="152" r="9"/><circle cx="209" cy="152" r="9"/><circle cx="404" cy="152" r="9"/></g>
  </svg>`;
}

function benneArt(vehicle) {
  const brand = BRANDS[vehicle.brandId] || BRANDS.titano;
  const body = vehicle.color || '#4d5d2a';
  const dark = ['#111827', '#1d4ed8', '#b91c1c', '#4d5d2a', '#64748b', '#1e3a8a', '#475569', '#92400e', '#334155'].includes(body);
  const outline = dark ? '#475569' : '#cbd5e1';
  const text = dark ? '#e2e8f0' : '#64748b';

  return `<svg viewBox="0 0 520 200" role="img" aria-label="${brand.name} ${vehicle.model}">
    <ellipse cx="270" cy="176" rx="214" ry="9" fill="#0f172a" opacity=".10"/>
    <path d="M64 128l12-72c1-6 5-9 11-9h200v81z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M88 52v70M124 50v72M160 50v72M196 50v72M232 50v72M268 50v72M300 50v72" stroke="${outline}" stroke-width="1.3" opacity=".55"/>
    <rect x="66" y="120" width="252" height="10" rx="2" fill="#334155"/>
    <rect x="88" y="136" width="378" height="10" rx="4" fill="#334155"/>
    <path d="M318 144V58c0-10 7-16 17-16h40c27 0 50 11 65 32l23 34c2 3 3 6 3 9v27z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M318 58h40c24 0 45 8 60 24l9 10H318z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M380 60h25c14 0 26 5 35 16l18 24h-78z" fill="#bae6fd" opacity=".92"/>
    <path d="M390 66h16c9 0 17 4 23 11l11 15h-50z" fill="#e0f2fe"/>
    <rect x="332" y="64" width="34" height="30" rx="4" fill="#bae6fd" opacity=".9"/>
    <path d="M374 60v80M318 84h56" stroke="${outline}" stroke-width="1.4"/>
    <rect x="432" y="86" width="28" height="34" rx="3" fill="#111827"/>
    <rect x="438" y="128" width="16" height="6" rx="2" fill="#fde68a"/>
    <path d="M318 134h150v9H318z" fill="#334155"/>
    <text x="322" y="126" font-size="8" font-weight="700" letter-spacing="1.6" fill="${text}" font-family="Inter, sans-serif">${brand.name.toUpperCase()}</text>
    ${brandBadge(vehicle.brandId, 446, 103, 1.35)}
    <g fill="#0f172a"><circle cx="130" cy="152" r="25"/><circle cx="190" cy="152" r="25"/><circle cx="250" cy="152" r="25"/><circle cx="404" cy="152" r="25"/></g>
    <g fill="#cbd5e1"><circle cx="130" cy="152" r="9"/><circle cx="190" cy="152" r="9"/><circle cx="250" cy="152" r="9"/><circle cx="404" cy="152" r="9"/></g>
  </svg>`;
}

function frigoArt(vehicle) {
  const brand = BRANDS[vehicle.brandId] || BRANDS.frigor;
  const body = vehicle.color || '#1e3a8a';
  const dark = ['#111827', '#1d4ed8', '#b91c1c', '#4d5d2a', '#64748b', '#1e3a8a', '#475569', '#92400e', '#334155', '#16a34a'].includes(body);
  const outline = dark ? '#475569' : '#cbd5e1';
  const text = dark ? '#e2e8f0' : '#64748b';

  return `<svg viewBox="0 0 520 200" role="img" aria-label="${brand.name} ${vehicle.model}">
    <ellipse cx="260" cy="176" rx="210" ry="9" fill="#0f172a" opacity=".10"/>
    <path d="M54 142V52c0-8 6-14 14-14h246v104z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M68 52v90M92 50v92M116 50v92M140 50v92M164 50v92M188 50v92M212 50v92M236 50v92M260 50v92M284 50v92M308 50v92" stroke="${outline}" stroke-width="1.2" opacity=".35"/>
    <rect x="244" y="18" width="72" height="34" rx="7" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
    <path d="M252 28h56M252 34h56M252 40h56" stroke="#94a3b8" stroke-width="2"/>
    <text x="76" y="106" font-size="13" font-weight="800" letter-spacing="2" fill="${text}" font-family="Inter, sans-serif">${brand.name.toUpperCase()}</text>
    <text x="76" y="122" font-size="9" letter-spacing="2.2" fill="${text}" opacity=".8" font-family="Inter, sans-serif">${vehicle.model.toUpperCase()}</text>
    <rect x="54" y="142" width="410" height="9" rx="4" fill="#334155"/>
    <path d="M318 142V58c0-10 7-16 17-16h40c27 0 50 11 65 32l23 34c2 3 3 6 3 9v25z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M318 58h40c24 0 45 8 60 24l9 10H318z" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M380 60h25c14 0 26 5 35 16l18 24h-78z" fill="#bae6fd" opacity=".92"/>
    <path d="M390 66h16c9 0 17 4 23 11l11 15h-50z" fill="#e0f2fe"/>
    <rect x="332" y="64" width="34" height="30" rx="4" fill="#bae6fd" opacity=".9"/>
    <path d="M374 60v76M318 84h56" stroke="${outline}" stroke-width="1.4"/>
    <rect x="432" y="86" width="28" height="34" rx="3" fill="#111827"/>
    <rect x="438" y="128" width="16" height="6" rx="2" fill="#fde68a"/>
    <text x="322" y="126" font-size="8" font-weight="700" letter-spacing="1.6" fill="${text}" font-family="Inter, sans-serif">${brand.name.toUpperCase()}</text>
    ${brandBadge(vehicle.brandId, 446, 103, 1.35)}
    <g fill="#0f172a"><circle cx="150" cy="152" r="25"/><circle cx="360" cy="152" r="25"/><circle cx="414" cy="152" r="25"/></g>
    <g fill="#cbd5e1"><circle cx="150" cy="152" r="9"/><circle cx="360" cy="152" r="9"/><circle cx="414" cy="152" r="9"/></g>
  </svg>`;
}

function trailerArt(vehicle) {
  const brand = BRANDS[vehicle.brandId] || BRANDS.aerotrail;
  const body = vehicle.color || '#f8fafc';
  const dark = ['#111827', '#1d4ed8', '#b91c1c', '#4d5d2a', '#64748b', '#1e3a8a', '#475569', '#92400e', '#334155', '#16a34a', '#14532d', '#78350f'].includes(body);
  const outline = dark ? '#475569' : '#cbd5e1';
  const text = dark ? '#e2e8f0' : '#64748b';

  return `<svg viewBox="0 0 520 200" role="img" aria-label="${brand.name} ${vehicle.model}">
    <ellipse cx="260" cy="176" rx="200" ry="9" fill="#0f172a" opacity=".10"/>
    <rect x="48" y="34" width="386" height="108" rx="5" fill="${body}" stroke="${outline}" stroke-width="2"/>
    <path d="M60 50v76M88 46v84M116 46v84M144 46v84M172 46v84M200 46v84M228 46v84M256 46v84M284 46v84M312 46v84M340 46v84M368 46v84M396 46v84M420 46v84" stroke="${outline}" stroke-width="1.1" opacity=".3"/>
    <text x="74" y="92" font-size="13" font-weight="800" letter-spacing="2" fill="${text}" font-family="Inter, sans-serif">${brand.name.toUpperCase()}</text>
    <text x="74" y="108" font-size="9" letter-spacing="2.2" fill="${text}" opacity=".8" font-family="Inter, sans-serif">${vehicle.model.toUpperCase()}</text>
    <rect x="48" y="142" width="386" height="9" rx="3" fill="#334155"/>
    <rect x="70" y="120" width="110" height="22" rx="4" fill="#cbd5e1" opacity=".8"/>
    <path d="M70 131h110" stroke="#94a3b8" stroke-width="1"/>
    <rect x="52" y="151" width="8" height="22" rx="2" fill="#334155"/>
    <rect x="410" y="151" width="8" height="22" rx="2" fill="#334155"/>
    ${brandBadge(vehicle.brandId, 398, 78, 1.45)}
    <g fill="#0f172a"><circle cx="110" cy="154" r="24"/><circle cx="166" cy="154" r="24"/><circle cx="222" cy="154" r="24"/></g>
    <g fill="#cbd5e1"><circle cx="110" cy="154" r="8"/><circle cx="166" cy="154" r="8"/><circle cx="222" cy="154" r="8"/></g>
    <rect x="250" y="146" width="6" height="18" rx="2" fill="#f59e0b"/>
  </svg>`;
}

function cityOf(vehicle) {
  if (!vehicle || !S.company) return null;
  return citiesOf(S.company.continent).find(city => city.name === vehicle.city) || null;
}

function specSheet(vehicle, mode) {
  const family = familyOf(vehicle);
  const isTrailer = family === 'remorque';
  const electric = vehicle.energy === 'electric';
  const energyLabel = isTrailer
    ? (electric ? 'Électrique (frigo)' : 'Diesel (frigo)')
    : electric ? 'Électrique' : vehicle.energy === 'essence' ? 'Essence' : 'Diesel';
  const capacityLabel = isTrailer
    ? (electric ? 'Batterie frigo' : 'Réservoir frigo')
    : electric ? 'Batterie' : 'Réservoir';
  const capacityRow = vehicle.capacityValue
    ? [['Capacité', `${Number(vehicle.capacityValue).toLocaleString('fr-FR')} ${vehicle.capacityUnit || ''}`.trim()]]
    : [];
  const rows = [
    ['Gamme', (VEHICLE_FAMILIES[family] || VEHICLE_FAMILIES.camionnette).singular],
    ['Marque', vehicle.brand],
    ['Pays', `${flagOf(vehicle.country, 11)} ${vehicle.country}`],
    ['Modèle', vehicle.model],
    ['Catégorie', vehicle.class],
    ['Permis requis', isTrailer ? '—' : `${requiredPermit(vehicle)} · ${PERMIT_LABELS[requiredPermit(vehicle)] || ''}`],
    ['Années', vehicle.years],
    ['Longueur', `${vehicle.lengthM.toLocaleString('fr-FR')} m`],
    [family === 'tracteur' ? 'Charge tractée' : 'Charge utile', formatTonnes(vehicle.payloadKg)],
    ...capacityRow,
    ['Volume', `${vehicle.volumeM3} m³`],
    [capacityLabel, `${vehicle.tankL} ${vehicle.energyUnit}`],
    ['Consommation', isTrailer ? 'N/A' : `${vehicle.lPer100} ${vehicle.energyUnit}/100 km`],
    ['Autonomie', isTrailer ? 'N/A' : `${vehicle.rangeKm.toLocaleString('fr-FR')} km`],
    ...(electric && vehicle.rechargeMin ? [['Recharge', `${vehicle.rechargeMin} min (DC)`]] : []),
    ['Énergie', energyLabel],
    ['Vitesse max', isTrailer ? `${vehicle.speedKmh} km/h (tractée)` : `${vehicle.speedKmh} km/h`],
    ['Puissance', isTrailer ? 'N/A' : `${vehicle.powerCh} ch`],
    ['Entretien', `${vehicle.maintenanceKm.toLocaleString('fr-FR')} km`],
    ...(mode === 'shop'
      ? (isCoinVehicle(vehicle)
        ? [['Prix premium', `${coinPriceOf(vehicle)} pièces`], ['Valeur marché', formatMoney(vehicle.price)]]
        : [['Prix neuf', formatMoney(vehicle.price)]])
      : [])
  ];

  return `
    <div class="mt-3 pt-3 border-t border-slate-100">
      <div class="flex items-center justify-between mb-2">
        <h4 class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Fiche technique</h4>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5">
        ${rows.map(([label, value]) => `
          <div class="min-w-0">
            <div class="text-[8px] text-slate-500 leading-tight">${label}</div>
            <div class="text-[10px] font-semibold text-slate-800 leading-tight break-words">${value}</div>
          </div>`).join('')}
      </div>
    </div>`;
}

export function renderFleetMaintenance() {
  const box = document.getElementById('fleet-maintenance');
  if (!box) return;
  const repairAds = repairAdProgress(S.gameMinutes, S.repairAdDay, S.repairAdsWatched);

  box.innerHTML = `
    <div class="panel overflow-hidden">
      <div class="panel-head">
        <p class="panel-title">Entretien de la flotte</p>
        <p class="panel-sub">État de la flotte · réparations pub : ${repairAds.remaining}/${repairAds.total} restantes</p>
      </div>
      ${[...S.fleet, ...(S.trailers || [])].map(vehicle => {
        const due = maintenanceDueKm(vehicle);
        const cost = maintenanceCost(vehicle);
        const wear = Math.round(vehicle.wear);
        const overdue = due <= 0;
        const atGarage = ((S.company && S.company.hubs) || []).includes(vehicle.city)
          || hasGarageIn(vehicle.city);
        const canService = S.money >= cost && atGarage;
        const isTrailer = familyOf(vehicle) === 'remorque';
        return `
          <div class="fleet-maintenance-row">
            <div class="fleet-maintenance-icon">${icon(isTrailer ? 'container' : 'wrench', 'w-4 h-4')}</div>
            <div class="min-w-0 flex-1">
              <p class="text-[12px] font-bold text-slate-900">${vehicle.brand} ${vehicle.model}
                <span class="ml-1 text-[9px] font-semibold text-slate-500">${vehicle.plate}</span>
                ${isTrailer ? '<span class="ml-1 text-[8px] font-bold uppercase tracking-wider text-sky-700">Remorque</span>' : ''}
              </p>
              <p class="text-[9px] text-slate-500 mt-0.5">
                ${formatKm(vehicle.odoKm)} · révision tous les ${vehicle.maintenanceKm.toLocaleString('fr-FR')} km
              </p>
              <div class="flex items-center gap-2 mt-1.5">
                <div class="gauge ${wear > 70 ? 'gauge--red' : wear > 40 ? 'gauge--blue' : 'gauge--green'} flex-1"><span style="width:${wear}%"></span></div>
                <span class="text-[9px] font-semibold text-slate-600 tabular-nums">Usure ${wear} %</span>
              </div>
              <p class="text-[9px] font-semibold mt-1 ${overdue ? 'text-rose-600' : 'text-slate-500'}">
                ${overdue ? 'Révision à faire maintenant' : `Prochaine révision dans ${formatKm(due)}`}
              </p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-[12px] font-bold text-slate-900 tabular-nums">${formatMoney(cost)}</p>
              ${isTrailer ? `
                <button type="button" data-action="fleet-service" data-id="${vehicle.id}" ${atGarage ? '' : 'disabled'}
                  class="mt-1.5 rounded-md px-2.5 py-1 text-[10px] font-semibold transition ${canService ? 'bg-slate-900 text-white hover:bg-slate-800' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}">
                  ${atGarage ? 'Réviser la remorque' : 'Garage sur la carte'}
                </button>
                ${atGarage ? '' : `<p class="text-[8px] text-slate-400 mt-1">${esc(vehicle.city || '')}</p>`}`
              : `<p class="text-[8px] text-slate-400 mt-1 max-w-[110px]">Sur la carte : cliquez sur le camion.</p>`}
              ${wear > 0 ? `<button type="button" data-action="fleet-ad-repair" data-id="${vehicle.id}" ${repairAds.remaining ? '' : 'disabled'}
                class="mt-1.5 w-full rounded-md px-2 py-1 text-[9px] font-bold transition ${repairAds.remaining ? 'bg-amber-100 text-amber-900 hover:bg-amber-200' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}">
                ${icon('clapperboard', 'w-3 h-3 inline-block mr-0.5')} Réparer ${REPAIR_WEAR_PERCENT} % · pub
              </button>` : ''}
            </div>
          </div>`;
      }).join('')}
    </div>`;

  renderIcons();
}

/* La vitrine et la fiche occupent la hauteur visible restante, comme dans
   Euro Coach Manager ; la fiche défile à l'intérieur si besoin. */
export function fitFleetToViewport() {
  const main = document.getElementById('fleet-main');
  const view = document.querySelector('[data-view-name="flotte"]');
  if (!main || !view || view.classList.contains('hidden') || main.classList.contains('hidden')) return;
  /* En dessous de 768 px la grille est empilée : on laisse la page défiler. */
  if (window.innerWidth < 768) {
    main.style.height = '';
    return;
  }
  const top = main.getBoundingClientRect().top + window.scrollY;
  const available = Math.round(window.innerHeight - top - 16);
  main.style.height = available >= 300 ? `${available}px` : '';
}

export function renderFleet() {
  requestAnimationFrame(fitFleetToViewport);
  const tab = ['shop', 'trailers', 'maintenance'].includes(S.fleetTab) ? S.fleetTab : 'mine';
  const parkTab = S.parkTab === 'trailers' ? 'trailers' : 'trucks';
  const trailerPark = S.trailers || [];
  const isOwnedTrailers = tab === 'mine' && parkTab === 'trailers';
  const isTrailerShop = tab === 'trailers';
  const list = tab === 'shop'
    ? shopList()
    : isTrailerShop
      ? trailerShopList()
      : isOwnedTrailers ? trailerPark : S.fleet;
  const indexKey = (isTrailerShop || isOwnedTrailers) ? 'trailerIndex' : 'fleetIndex';

  const main = document.getElementById('fleet-main');
  const maintenance = document.getElementById('fleet-maintenance');

  document.querySelectorAll('.fleet-tab').forEach(button => {
    const on = button.dataset.fleetTab === tab;
    button.classList.toggle('bg-white', on);
    button.classList.toggle('text-slate-900', on);
    button.classList.toggle('shadow-sm', on);
    button.classList.toggle('font-semibold', on);
    button.classList.toggle('text-slate-600', !on);
    button.classList.toggle('font-medium', !on);
  });

  /* Interrupteur Camions / Remorques dans « Mes véhicules ». */
  const parkSwitch = document.getElementById('fleet-park-switch');
  if (parkSwitch) parkSwitch.classList.toggle('hidden', tab !== 'mine');
  document.querySelectorAll('.park-tab').forEach(button => {
    button.classList.toggle('is-on', button.dataset.parkTab === parkTab);
  });
  const truckCount = document.getElementById('park-truck-count');
  if (truckCount) truckCount.textContent = String(S.fleet.length);
  const trailerCount = document.getElementById('park-trailer-count');
  if (trailerCount) trailerCount.textContent = String(trailerPark.length);

  if (tab === 'maintenance') {
    if (main) main.classList.add('hidden');
    if (maintenance) {
      maintenance.classList.remove('hidden');
      renderFleetMaintenance();
    }
    return;
  }
  if (main) main.classList.remove('hidden');
  if (maintenance) maintenance.classList.add('hidden');

  const plate = document.getElementById('truck-plate');
  const visual = document.getElementById('truck-visual');
  const name = document.getElementById('truck-name');
  const status = document.getElementById('truck-status');
  const classBadge = document.getElementById('fleet-class');
  const counter = document.getElementById('fleet-counter');
  const info = document.getElementById('truck-info');
  const countBadge = document.getElementById('fleet-count');
  if (!visual || !info) return;

  if (countBadge) countBadge.textContent = String(S.fleet.length);

  if (!list.length) {
    const trailerContext = isTrailerShop || isOwnedTrailers;
    const title = trailerContext ? 'Aucune remorque' : 'Aucun véhicule';
    const subtitle = trailerContext
      ? (isTrailerShop ? 'Aucune remorque au catalogue.' : 'Votre parc de remorques est vide.')
      : 'Achetez votre premier camion pour démarrer les livraisons.';
    visual.innerHTML = `<div class="grid place-items-center h-full text-slate-300"><i data-lucide="${trailerContext ? 'container' : 'truck'}" class="w-14 h-14"></i></div>`;
    if (name) name.textContent = title;
    if (plate) plate.textContent = subtitle;
    if (classBadge) classBadge.textContent = '—';
    if (status) {
      status.textContent = 'Disponible';
      status.className = 'hub-chip hub-chip--open';
    }
    if (counter) counter.textContent = '0 / 0';
    info.innerHTML = `<div class="py-10 text-center">
      <i data-lucide="${trailerContext ? 'container' : 'truck'}" class="w-10 h-10 text-slate-300 mx-auto mb-3"></i>
      <p class="text-[13px] font-medium text-slate-700">${title}</p>
      <p class="text-[11px] text-slate-500 mt-1">${subtitle}</p>
      <button type="button" data-fleet-tab="${trailerContext ? 'trailers' : 'shop'}" class="btn-dark mt-4 inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold rounded-lg">
        <i data-lucide="plus" class="w-3.5 h-3.5"></i> ${trailerContext ? 'Acheter une remorque' : 'Acheter un véhicule'}
      </button>
    </div>`;
    renderIcons();
    return;
  }

  let index = Number(S[indexKey]) || 0;
  if (index >= list.length) index = 0;
  if (index < 0) index = 0;
  S[indexKey] = index;

  const vehicle = list[index];
  const brand = BRANDS[vehicle.brandId] || { name: vehicle.brand, country: vehicle.country };
  const isShop = tab === 'shop';
  const isBuying = isShop || isTrailerShop;
  const isActive = tab === 'mine' && !isOwnedTrailers && !!S.truck && S.truck.id === vehicle.id;
  const isAttached = isOwnedTrailers && !!S.truck && S.activeTrailerId === vehicle.id && S.truck.family === 'tracteur';

  if (name) name.textContent = `${vehicle.brand} ${vehicle.model}`;
  if (plate) {
    plate.textContent = isBuying
      ? `${vehicle.type} · ${vehicle.energy === 'electric' ? 'électrique' : vehicle.energy === 'diesel-frigo' ? 'diesel frigo' : vehicle.energy}`
      : `${vehicle.plate} · ${vehicle.type}`;
  }
  if (classBadge) classBadge.textContent = `Catégorie ${vehicle.class}`;
  if (counter) counter.textContent = `${index + 1} / ${list.length}`;

  const driverUsing = (S.drivers || []).find(driver => driver.trailerId === vehicle.id) || null;
  const driverOfTractor = (S.drivers || []).find(driver => driver.tractorId === vehicle.id) || null;
  const vehicleMission = missionForTruck(vehicle.id);

  if (status) {
    let label = 'Neuf';
    let tone = 'hub-chip--open';
    if (isBuying) {
      label = isCoinVehicle(vehicle) ? 'Premium pièces' : 'Neuf';
      tone = isCoinVehicle(vehicle) ? 'hub-chip--busy' : 'hub-chip--open';
    } else if (vehicle.status === 'maintenance') {
      label = 'En atelier';
      tone = 'hub-chip--busy';
    } else if (vehicle.transfer) {
      label = `Convoyage · ${vehicle.transfer.toCity}`;
      tone = 'hub-chip--busy';
    } else if (isOwnedTrailers) {
      if (driverUsing) {
        label = 'Confiée à un chauffeur';
        tone = 'hub-chip--open';
      } else if (isAttached) {
        label = 'Attelée';
        tone = 'hub-chip--busy';
      } else {
        label = 'Libre';
        tone = 'hub-chip--busy';
      }
    } else if (vehicleMission) {
      label = vehicleMission.phase === 'loading' ? 'Chargement' : 'En route';
      tone = 'hub-chip--busy';
    } else if (driverOfTractor) {
      label = 'Confié à un chauffeur';
      tone = 'hub-chip--open';
    } else {
      if (isActive && S.truck.family === 'tracteur' && !S.activeTrailerId) {
        label = 'Sans remorque';
        tone = 'hub-chip--busy';
      } else if (isActive) {
        label = 'Véhicule actif';
      } else {
        label = 'Garé';
      }
    }
    status.textContent = label;
    status.className = `hub-chip ${tone}`;
  }

  const photo = photoOf(vehicle);
  for (const offset of [0, 1, -1, 2]) {
    const neighbor = list[(index + offset + list.length) % list.length];
    const neighborPhoto = photoOf(neighbor);
    if (neighborPhoto) preloadPhoto(neighborPhoto);
  }
  const family = familyOf(vehicle);
  const fallback = family === 'tracteur'
    ? tractorArt(vehicle)
    : family === 'benne'
      ? benneArt(vehicle)
      : family === 'frigorifique'
        ? frigoArt(vehicle)
        : family === 'remorque' ? trailerArt(vehicle) : vanArt(vehicle);

  setFleetPhoto(visual, photo, `${brand.name} ${vehicle.model}`, fallback);

  const city = cityOf(vehicle);
  const energyPct = vehicle.tankL ? Math.round((vehicle.fuelL / vehicle.tankL) * 100) : 0;
  const wearPct = Math.round(vehicle.wear);
  const energyName = vehicle.energy === 'electric' ? 'Batterie' : vehicle.energy === 'diesel-frigo' ? 'Réservoir frigo' : 'Carburant';
  const attached = (S.trailers || []).find(trailer => trailer.id === S.activeTrailerId) || null;
  const showAttached = isActive && S.truck && S.truck.family === 'tracteur';

  const conditionBlock = isBuying
    ? ''
    : `<div class="space-y-2.5 pb-4 border-b border-slate-100">
        <div class="flex justify-between text-[12px]">
          <span class="text-slate-600">Position</span>
          <span class="font-medium text-slate-900">${city ? `${city.name}${city.country ? ` · ${countryName(city)}` : ''}` : `${vehicle.city}`}</span>
        </div>
        ${vehicle.status === 'maintenance' ? `
          <div class="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-sky-800">Atelier</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">Révision en cours</p>
            <p class="text-[9px] text-slate-600">Prêt à ${formatGameDateTime(vehicle.serviceUntil || S.gameMinutes)}</p>
          </div>` : ''}
        ${vehicle.transfer ? `
          <div class="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-sky-800">Convoyage</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${esc(vehicle.transfer.fromCity)} → ${esc(vehicle.transfer.toCity)}</p>
            <p class="text-[9px] text-slate-600">Arrivée à ${formatGameDateTime(vehicle.transfer.arriveAt)}</p>
          </div>` : ''}
        ${vehicleMission ? `
          <div class="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-amber-800">Mission en cours${driverOfTractor ? ` · ${esc(driverOfTractor.name)}` : ''}</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${esc(vehicleMission.offer.fromName)} → ${esc(vehicleMission.offer.toName)}</p>
            <p class="text-[9px] text-slate-600">${formatMoney(vehicleMission.offer.price)} · arrive ${formatGameDateTime(vehicleMission.arriveAt)}</p>
          </div>` : ''}
        ${showAttached && attached ? `
          <div class="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-sky-800">Remorque attelée</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${attached.brand} ${attached.model} · ${formatTonnes(attached.payloadKg)}</p>
            <p class="text-[9px] text-slate-600">${attached.type}</p>
          </div>` : ''}
        ${isActive && S.truck && S.truck.family === 'tracteur' && !S.activeTrailerId ? `
          <div class="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-amber-800">Tracteur sans remorque</p>
            <p class="text-[10px] text-slate-700 mt-0.5">Attachez une remorque pour accepter du fret.</p>
          </div>` : ''}
        ${driverOfTractor ? `
          <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-emerald-800">Confié à un chauffeur</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${driverOfTractor.name}</p>
            <p class="text-[9px] text-slate-600">${driverOfTractor.trailerId ? 'Ensemble complet' : (vehicle.family === 'tracteur' ? 'Remorque manquante' : 'Véhicule seul')}</p>
          </div>` : ''}
        ${isOwnedTrailers && driverUsing ? `
          <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-emerald-800">Confiée à un chauffeur</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${driverUsing.name}</p>
            <p class="text-[9px] text-slate-600">Retirez l'ensemble pour l'utiliser.</p>
          </div>` : ''}
        ${isOwnedTrailers && !driverUsing && isAttached ? `
          <div class="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2">
            <p class="text-[8px] font-bold uppercase tracking-wider text-sky-800">Attelée à votre tracteur</p>
            <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${S.truck ? `${S.truck.brand} ${S.truck.model}` : '—'}</p>
          </div>` : ''}
        <div class="grid grid-cols-2 gap-3">
          <div>
            <div class="flex items-center justify-between text-[10px] text-slate-500 mb-1"><span>${energyName}</span><b class="text-slate-900">${energyPct} %</b></div>
            <div class="gauge ${energyPct < 20 ? 'gauge--red' : 'gauge--green'}"><span style="width:${energyPct}%"></span></div>
          </div>
          <div>
            <div class="flex items-center justify-between text-[10px] text-slate-500 mb-1"><span>Usure</span><b class="text-slate-900">${wearPct} %</b></div>
            <div class="gauge ${wearPct > 70 ? 'gauge--red' : wearPct > 40 ? 'gauge--blue' : 'gauge--green'}"><span style="width:${wearPct}%"></span></div>
          </div>
        </div>
      </div>`;

  let actions = '';
  if (isBuying) {
    const coinPrice = coinPriceOf(vehicle);
    const paysWithCoins = coinPrice > 0;
    const affordable = paysWithCoins
      ? (Number(S.coins) || 0) >= coinPrice
      : S.money >= vehicle.price;
    actions = `
      <div class="mt-4 border-t border-slate-100 pt-4">
        <p class="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">${paysWithCoins ? 'Prix premium' : 'Prix neuf'}</p>
        <p class="mt-0.5 text-[26px] font-bold tracking-tight text-slate-900 tabular-nums">
          ${paysWithCoins
            ? `<span class="inline-flex items-center gap-1.5">${coinIcon(22)} ${coinPrice.toLocaleString('fr-FR')}<span class="text-[12px] font-semibold text-slate-500">pièces</span></span>`
            : formatMoney(vehicle.price)}
        </p>
        ${paysWithCoins
          ? `<p class="mt-0.5 text-[9px] text-slate-500">Valeur marché ${formatMoney(vehicle.price)} · achat en pièces uniquement</p>`
          : ''}
        <button type="button" data-action="fleet-buy" data-id="${vehicle.id}" ${affordable ? '' : 'disabled'}
          class="mt-3 w-full rounded-lg py-2.5 text-[12px] font-semibold transition ${affordable ? 'bg-slate-900 text-white hover:bg-slate-800' : 'cursor-not-allowed bg-slate-100 text-slate-400'}">
          ${paysWithCoins
            ? `Acheter · ${coinPrice} pièces`
            : (isTrailerShop ? 'Acheter cette remorque' : 'Acheter ce véhicule')}
        </button>
        ${affordable ? '' : `<p class="mt-2 text-center text-[9px] font-semibold text-rose-600">${paysWithCoins ? `Pièces insuffisantes (${(Number(S.coins) || 0).toLocaleString('fr-FR')} disponibles)` : `Trésorerie insuffisante (${formatMoney(S.money)})`}</p>`}
      </div>`;
  } else if (isOwnedTrailers) {
    const canTow = !!S.truck && S.truck.family === 'tracteur';
    const sameCity = !S.truck || !vehicle.city || S.truck.city === vehicle.city;
    const canAttach = canTow && sameCity && !driverUsing;
    actions = `
      <div class="mt-4 flex flex-col gap-2">
        ${driverUsing
          ? `<button type="button" class="btn-light w-full" data-action="driver-unassign" data-id="${driverUsing.id}">${icon('unlink', 'w-4 h-4')} Retirer l'ensemble à ${esc(driverUsing.name)}</button>`
          : isAttached
            ? `<button type="button" class="btn-dark w-full" data-action="fleet-detach">${icon('unlink', 'w-4 h-4')} Dételer la remorque</button>`
            : `<button type="button" class="btn-dark w-full" data-action="fleet-attach" data-id="${vehicle.id}" ${canAttach ? '' : 'disabled'}>${icon('link', 'w-4 h-4')} Atteler au tracteur</button>`}
        ${!driverUsing && !isAttached && !canTow ? `<p class="text-[9px] font-semibold text-amber-700 text-center">Sélectionnez d'abord un tracteur routier comme véhicule actif.</p>` : ''}
        ${!driverUsing && !isAttached && canTow && !sameCity ? `<p class="text-[9px] font-semibold text-amber-700 text-center">La remorque est à ${esc(vehicle.city || '—')}, le tracteur à ${esc(S.truck.city || '—')}.</p>` : ''}
        <button type="button" class="btn-light w-full" data-fleet-tab="trailers">${icon('plus', 'w-4 h-4')} Acheter une remorque</button>
        ${driverUsing || isAttached ? '' : `<div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <div>
            <p class="text-[8px] font-semibold uppercase tracking-wider text-slate-500">Valeur de revente</p>
            <p class="text-[11px] font-bold text-slate-900">${resaleAmountHtml(vehicle)}</p>
          </div>
          <button type="button" class="text-[10px] font-semibold text-rose-600 hover:text-rose-700 transition" data-action="fleet-sell-trailer" data-id="${vehicle.id}">Vendre</button>
        </div>`}
      </div>`;
  } else if (driverOfTractor) {
    actions = `
      <div class="mt-4">
        <button type="button" class="btn-light w-full" data-action="driver-unassign" data-id="${driverOfTractor.id}">
          ${icon('unlink', 'w-4 h-4')} Retirer ${driverOfTractor.trailerId ? "l'ensemble" : 'le véhicule'} à ${esc(driverOfTractor.name)}
        </button>
        <p class="text-[9px] text-slate-500 mt-1 text-center">Tant qu'il est confié, le chauffeur gère ce véhicule.</p>
      </div>`;
  } else {
    actions = `
      <div class="mt-4 flex flex-col gap-2">
        ${isActive
          ? `<button type="button" class="btn-dark w-full" data-action="focus-truck">${icon('map', 'w-4 h-4')} Voir sur la carte</button>`
          : `<button type="button" class="btn-dark w-full" data-action="fleet-select" data-id="${vehicle.id}">${icon('check', 'w-4 h-4')} Utiliser ce véhicule</button>`}
        ${isActive && S.truck && S.truck.family === 'tracteur' && !S.activeTrailerId ? `<button type="button" class="btn-amber w-full" data-action="fleet-attach-picker">${icon('link', 'w-4 h-4')} Atteler une remorque</button>` : ''}
        ${isActive && S.truck && S.truck.family === 'tracteur' && S.activeTrailerId ? `<button type="button" class="btn-light w-full" data-action="fleet-attach-picker">${icon('refresh-cw', 'w-4 h-4')} Changer de remorque</button>` : ''}
        ${isActive && S.truck && S.truck.family === 'tracteur' ? `<button type="button" class="btn-light w-full" data-action="fleet-open-trailers">${icon('container', 'w-4 h-4')} Gérer les remorques</button>` : ''}
        <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <div>
            <p class="text-[8px] font-semibold uppercase tracking-wider text-slate-500">Valeur de revente</p>
            <p class="text-[11px] font-bold text-slate-900">${resaleAmountHtml(vehicle)}</p>
          </div>
          <button type="button" class="text-[10px] font-semibold text-rose-600 hover:text-rose-700 transition" data-action="fleet-sell" data-id="${vehicle.id}">Vendre</button>
        </div>
      </div>`;
  }

  info.innerHTML = `${conditionBlock}${specSheet(vehicle, isBuying ? 'shop' : 'mine')}${actions}`;
  renderIcons();
}

/* ────────────────────────── Cartes hors ligne ────────────────────────── */

/* ────────────────────────── Plus ────────────────────────── */

export function renderPlus() {
  const summary = objectivesSummary();
  const count = document.getElementById('plus-objectives-count');
  if (count) count.textContent = `${summary.done}/${summary.total}`;
  const next = document.getElementById('plus-objectives-next');
  if (next) {
    next.textContent = summary.claimable
      ? `${summary.claimable} récompense${summary.claimable > 1 ? 's' : ''} à réclamer`
      : summary.next ? summary.next.label : 'Tous les objectifs atteints';
    next.classList.toggle('hidden', !summary.claimable && !summary.next);
  }

  const zones = (S.company && S.company.zones) || [NATIONAL_ZONE];
  const networkBadge = document.getElementById('plus-network-badge');
  if (networkBadge) networkBadge.textContent = `${zones.length}/${ZONES.length}`;
  const networkNext = document.getElementById('plus-network-next');
  if (networkNext) {
    const nextZone = ZONES
      .filter(zone => zone.id !== NATIONAL_ZONE && !zones.includes(zone.id))
      .sort((a, b) => a.order - b.order)[0];
    networkNext.textContent = nextZone
      ? `Prochaine zone : ${nextZone.shortLabel} · réputation ${Math.round(reputationOf(S.company))}/100`
      : 'Toutes les autorisations sont ouvertes';
    networkNext.classList.remove('hidden');
  }

  if (S.view === 'banque') renderBank();
  if (S.view === 'statistiques') renderStats();
  if (S.view === 'objectifs') renderObjectivesPage();
  if (S.view === 'exploitation') renderOperations();
  if (S.view === 'reseau') renderNetwork();
  if (S.view === 'compte') renderAccount();
  if (S.view === 'classement') renderRanking();
  if (S.view === 'recompenses') renderRewards();
  if (S.view === 'parametres') renderSettingsPage();
  renderIcons();
}

/* ────────────────────────── Live ────────────────────────── */

export function updateLiveUI() {
  updateClockUI();
  const wallet = document.getElementById('walletAmount');
  if (wallet) wallet.textContent = formatMoney(S.money);
  updateReputationWidget();
  updateRewardsButton();

  /* La messagerie ne contient que le fret et l'équipe : pas les alertes. */
  const unreadRequests = (S.offers || []).filter(offer => offer.read !== true).length;
  const mailCount = unreadRequests + (S.candidates || []).length;
  const coinsEl = document.getElementById('coinAmount');
  if (coinsEl) coinsEl.textContent = String(S.coins || 0);
  document.querySelectorAll('.mail-badge').forEach(badge => {
    badge.textContent = String(mailCount);
    badge.classList.toggle('hidden', mailCount === 0);
  });

  if (S.view === 'carte') {
    updateTruckPosition();
  }

  const mission = selectedMission();
  if (S.view === 'missions' && mission) {
    const ratio = Math.round(missionProgress(mission) * 100);
    const bar = document.getElementById('mission-progress-bar');
    const pct = document.getElementById('mission-pct');
    const eta = document.getElementById('mission-eta');
    if (bar) bar.style.width = `${ratio}%`;
    if (pct) pct.textContent = `${ratio} %`;
    if (eta) eta.textContent = formatDuration(Math.max(0, mission.arriveAt - S.gameMinutes));
  }
}

export function updateSaveState(text) {
  const el = document.getElementById('save-state');
  if (el) el.textContent = text;
}

/* ────────────────────────── Notifications ────────────────────────── */

export function openNotifications() {
  const body = S.notifications.length
    ? `<div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1">${S.notifications.map(item => `
        <div class="notif-item ${item.read ? '' : 'is-unread'} rounded-lg border border-slate-200 px-3 py-2.5">
          <div class="flex items-start gap-2">
            <span class="w-6 h-6 rounded-md grid place-items-center shrink-0 ${item.type === 'money' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}">
              ${icon(item.type === 'money' ? 'wallet' : item.type === 'mission' ? 'package' : 'bell', 'w-3.5 h-3.5')}
            </span>
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-slate-900">${item.title}</p>
              <p class="text-[10px] text-slate-600 leading-snug mt-0.5">${item.body}</p>
              <p class="text-[8px] text-slate-400 mt-1">${formatGameDateCompact(item.at)} · ${formatGameTime(item.at)}</p>
            </div>
          </div>
        </div>`).join('')}</div>`
    : emptyState('bell-off', 'Aucune notification.');

  markNotificationsRead();
  openModal({
    title: 'Notifications',
    sub: 'Journal des événements de la partie',
    body,
    actions: [{ label: 'Fermer', className: 'btn-light' }]
  });
}

/* ────────────────────────── Négociation ────────────────────────── */

function customNegotiationPreview(offer, value) {
  const current = Number(offer && offer.price) || 0;
  const price = Math.max(current, Math.round(Number(value) || 0));
  const percent = current > 0 ? Math.max(0, ((price / current) - 1) * 100) : 0;
  const chance = Math.round(negotiationChance(offer, Math.min(30, percent)) * 100);
  return { current, price, percent, chance };
}

function showNegotiationModal(offerId, result = null) {
  const offer = (S.offers || []).find(item => item.id === offerId);
  if (!offer) return;
  const roundsLeft = Math.max(0, MAX_NEGOTIATION_ROUNDS - (Number(offer.negotiationRounds) || 0));
  const locked = roundsLeft <= 0 || offer.negotiated;
  const reputation = Math.round(reputationOf(S.company));
  const fidelity = Math.round((Number(offer.clientFidelity) || 0) * 100);

  let banner = '';
  if (result && result.ok) {
    banner = `<div class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 mb-3">
      <p class="text-[11px] font-bold text-emerald-800">Le client accepte votre prix.</p>
      <p class="text-[10px] text-emerald-700 mt-0.5">Nouveau tarif : <b>${formatMoney(result.price)}</b> · négociation terminée.</p>
    </div>`;
  } else if (result && result.refused) {
    banner = `<div class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 mb-3">
      <p class="text-[11px] font-bold text-amber-800">Le client refuse ce montant.</p>
      <p class="text-[10px] text-amber-700 mt-0.5">${offer.counterPrice
        ? `Il propose une contre-offre à ${formatMoney(offer.counterPrice)} (+${offer.counterPercent} %).`
        : 'La négociation est close pour cette offre.'}</p>
    </div>`;
  }

  const counter = offer.counterPrice && !offer.negotiated ? `
    <div class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 mt-2">
      <p class="text-[8px] font-bold uppercase tracking-wider text-amber-800">Contre-proposition du client</p>
      <div class="flex items-center justify-between gap-2 mt-1">
        <p class="text-[16px] font-extrabold text-slate-900 tabular-nums">${formatMoney(offer.counterPrice)}</p>
        <button type="button" class="btn-dark" data-action="neg-counter" data-id="${offer.id}">Accepter</button>
      </div>
      <p class="text-[8px] text-amber-700 mt-0.5">+${offer.counterPercent} % par rapport au prix actuel.</p>
    </div>` : '';

  const customDefault = Math.round(((Number(offer.price) || 0) * 1.05) / 10) * 10;
  const custom = customNegotiationPreview(offer, customDefault);

  const body = `
    <div class="rounded-xl border border-slate-200 px-3 py-2.5">
      <div class="flex items-end justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[8px] font-bold uppercase tracking-wider text-slate-500">Prix actuel</p>
          <p class="text-[22px] font-extrabold text-slate-900 tabular-nums leading-none mt-1">${formatMoney(offer.price)}</p>
          <p class="text-[9px] text-slate-500 mt-1 truncate">${esc(offer.shipper || 'Client')} · ${esc(offer.fromName)} → ${esc(offer.toName)}</p>
        </div>
        <div class="text-right shrink-0">
          <p class="text-[8px] text-slate-500">Réputation <b class="text-slate-700">${reputation}/100</b></p>
          <p class="text-[8px] text-slate-500 mt-0.5">Fidélité <b class="${fidelity > 0 ? 'text-emerald-700' : 'text-slate-700'}">${fidelity > 0 ? `+${fidelity} %` : '—'}</b></p>
        </div>
      </div>
    </div>
    ${banner}
    <div class="mt-2 rounded-xl border border-slate-200 p-3">
      <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Proposer votre prix</p>
      <div class="flex items-center gap-2 mt-1.5">
        <input id="neg-custom-price" type="number" inputmode="numeric" min="${Number(offer.price) || 0}" step="10" value="${customDefault}"
          data-action="neg-price-preview" data-action-on="input" data-id="${offer.id}"
          class="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[12px] font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/10">
        <span class="text-[12px] font-semibold text-slate-500">€</span>
        <button type="button" class="btn-dark shrink-0" data-action="neg-custom" data-id="${offer.id}" ${locked ? 'disabled' : ''}>Proposer</button>
      </div>
      <p id="neg-custom-hint" class="text-[9px] font-semibold ${custom.chance >= 55 ? 'text-emerald-700' : custom.chance >= 35 ? 'text-amber-700' : 'text-rose-700'} mt-1.5">
        ${formatMoney(custom.price)} · +${Math.round(custom.percent)} % · ${custom.chance} % de réussite
      </p>
    </div>
    ${counter}
    <p class="text-[9px] text-slate-400 mt-2">${locked
      ? offer.negotiated ? 'Cette offre a déjà été renégociée.' : 'Le client ne négocie plus cette offre.'
      : `Round ${Math.min(MAX_NEGOTIATION_ROUNDS, (Number(offer.negotiationRounds) || 0) + 1)} sur ${MAX_NEGOTIATION_ROUNDS}.`}</p>
  `;

  openModal({
    title: 'Négocier le contrat',
    sub: 'Proposez votre prix',
    body,
    actions: [{ label: 'Fermer', className: 'btn-light' }]
  });
}

/* ────────────────────────── Actions globales ────────────────────────── */

function previewLoan() {
  const box = document.getElementById('loan-preview');
  const amountEl = document.getElementById('loan-amount');
  const termEl = document.getElementById('loan-term');
  if (!box || !amountEl || !termEl) return;
  const offer = quote(box.dataset.bank || BANKS[0].id, Number(amountEl.value), Number(termEl.value));
  const apportOk = S.money >= offer.apport;
  box.innerHTML = `Échéance <b class="text-slate-900">${formatMoney(offer.daily)}/jour</b> · coût total <b class="text-slate-900">${formatMoney(offer.total)}</b> · intérêts ${formatMoney(offer.interest)}<br>
    <span class="${apportOk ? 'text-emerald-700' : 'text-rose-600 font-semibold'}">Apport ${Math.round(offer.apportRatio * 100)} % : ${formatMoney(offer.apport)} ${apportOk ? 'disponible' : 'insuffisant'}</span>`;
}

function openGarageChooser(truckId) {
  const truck = (S.fleet || []).find(item => item.id === truckId);
  if (!truck) return;
  if (missionForTruck(truck.id) || truck.transfer || truck.status === 'maintenance') {
    toast('Terminez la mission ou le convoyage avant d’envoyer ce camion en maintenance.', {
      icon: 'wrench', tone: 'amber'
    });
    return;
  }
  const options = garageChoicesForTruck(truck.id, 6);
  if (!options.length) {
    toast('Aucune station avec atelier disponible pour ce camion.', { icon: 'map', tone: 'amber' });
    return;
  }
  const revision = options[0].revisionCost;
  const rows = options.map((option, index) => {
    const detail = option.local
      ? 'Sur place'
      : `${formatKm(Math.round(option.distanceKm))} · ${formatDuration(option.travelMin)} · ${formatMoney(option.travelCost)}`;
    const title = option.station ? option.station.name : option.site.name;
    const atelier = option.station ? `${option.site.name} · ` : '';
    return `
      <button type="button" class="site-action ${index === 0 ? 'site-action--local' : ''}" data-action="truck-garage-send" data-truck="${truck.id}" data-site="${option.site.id}">
        <span class="site-marker-inline site-marker-inline--garage">${icon('wrench', 'w-3.5 h-3.5')}</span>
        <span class="min-w-0 flex-1 text-left">
          <b class="block text-[10px] font-semibold text-slate-900 truncate">${esc(title)}</b>
          <span class="block text-[8.5px] text-slate-500">${esc(atelier)}${esc(option.site.city)} · ${detail}${index === 0 ? ' · Le plus proche' : ''}</span>
        </span>
        <span class="site-action__cta">${option.local ? 'Réviser' : 'Envoyer'}</span>
      </button>`;
  }).join('');
  openModal({
    title: 'Choisir une station',
    sub: `${truck.brand} ${truck.model}${truck.plate ? ` · ${truck.plate}` : ''} · ${truck.city} · révision ${formatMoney(revision)}`,
    body: `<div class="space-y-1.5">${rows}</div><p class="text-[9px] text-slate-500 mt-2">Le camion part seul. La révision est payée à l’arrivée, ou immédiatement s’il est déjà sur place.</p>`,
    actions: [{ label: 'Annuler', className: 'btn-light' }]
  });
}

let adTimer = 0;
let adTimeout = 0;

function adPlayerBody(rewardLabel, seconds) {
  return `
    <div class="ad-player">
      <p class="ad-player__tag">Publicité rewarded · ${AD_SECONDS} s</p>
      <p class="ad-player__title">Votre récompense arrive</p>
      <p class="ad-player__sub">Restez jusqu’à la fin pour recevoir ${rewardLabel}.</p>
      <p class="ad-player__count" id="ad-countdown">${seconds}</p>
      <div class="ad-player__bar"><span id="ad-progress" style="width:0%"></span></div>
    </div>
    <div id="ad-claim-slot"></div>
    <p class="text-[9px] text-slate-500 mt-2 text-center">Aucune publicité réelle n’est diffusée : le système est simulé pour le prototype.</p>`;
}

function playRewardedAd({ title, sub, rewardLabel, claimHtml }) {
  clearInterval(adTimer);
  clearTimeout(adTimeout);
  const total = AD_SECONDS;
  const endAt = Date.now() + total * 1000;
  let shown = total;
  openModal({
    title,
    sub,
    body: adPlayerBody(rewardLabel, total),
    actions: [{ label: 'Fermer', className: 'btn-light' }]
  });
  const stop = () => {
    clearInterval(adTimer);
    clearTimeout(adTimeout);
    adTimer = 0;
    adTimeout = 0;
  };
  const finish = () => {
    const modal = document.getElementById('modal');
    if (!modal || modal.classList.contains('hidden')) {
      stop();
      return;
    }
    const slot = document.getElementById('ad-claim-slot');
    if (slot) {
      slot.innerHTML = claimHtml;
      const bar = document.getElementById('ad-progress');
      if (bar) bar.style.width = '100%';
      const countdown = document.getElementById('ad-countdown');
      if (countdown) countdown.textContent = '0';
      if (window.lucide) window.lucide.createIcons();
    }
    stop();
  };
  adTimeout = setTimeout(finish, total * 1000);
  adTimer = setInterval(() => {
    const modal = document.getElementById('modal');
    const countdown = document.getElementById('ad-countdown');
    if (!modal || modal.classList.contains('hidden') || !countdown) {
      stop();
      return;
    }
    const remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    if (remaining !== shown) {
      shown = remaining;
      countdown.textContent = String(remaining);
      const bar = document.getElementById('ad-progress');
      if (bar) bar.style.width = `${((total - remaining) / total) * 100}%`;
    }
    if (Date.now() >= endAt) finish();
  }, 200);
}

function watchAd() {
  const progress = adProgress(S.gameMinutes, S.adDay, S.adsWatched);
  if (!progress.nextReward) {
    toast('Les récompenses pub du jour sont terminées. Revenez demain.', {
      icon: 'clock', tone: 'amber'
    });
    return;
  }
  const reward = progress.nextReward;
  playRewardedAd({
    title: 'Publicité',
    sub: `Récompense : ${formatCoins(reward)}`,
    rewardLabel: formatCoins(reward),
    claimHtml: `<button type="button" class="btn-dark w-full mt-3" data-action="ad-claim">${coinIcon(14)} Récupérer +${formatCoins(reward)}</button>`
  });
}

function watchRepairAd(truckId) {
  const vehicle = [...(S.fleet || []), ...(S.trailers || [])].find(item => item.id === truckId);
  if (!vehicle) return;
  const progress = repairAdProgress(S.gameMinutes, S.repairAdDay, S.repairAdsWatched);
  if (!progress.remaining) {
    toast('Les réparations publicitaires du jour sont épuisées.', {
      icon: 'clock', tone: 'amber'
    });
    return;
  }
  if ((Number(vehicle.wear) || 0) <= 0) {
    toast('Ce véhicule n’a aucune usure à réparer.', { icon: 'wrench', tone: 'amber' });
    return;
  }
  playRewardedAd({
    title: 'Publicité · réparation',
    sub: `${vehicle.brand} ${vehicle.model} · réparation de ${REPAIR_WEAR_PERCENT} %`,
    rewardLabel: `${REPAIR_WEAR_PERCENT} % de réparation`,
    claimHtml: `<button type="button" class="btn-dark w-full mt-3" data-action="repair-ad-claim" data-id="${vehicle.id}">${icon('wrench', 'w-4 h-4')} Récupérer la réparation</button>`
  });
}

function loyaltyVehicleById(modelId) {
  return VEHICLES.find(vehicle => vehicle.id === modelId) || null;
}

function markLoyaltyAdWatched() {
  const result = unlockLoyalty({
    progress: S.adLoyaltyProgress,
    ready: S.adLoyaltyReady,
    lastDay: S.adLoyaltyLastDay
  }, S.gameMinutes);
  if (!result.changed) return;
  S.adLoyaltyProgress = result.progress;
  S.adLoyaltyReady = result.ready;
  S.adLoyaltyLastDay = result.lastDay;
  const reward = loyaltyReward(result.day);
  const vehicle = reward.vehicle ? loyaltyVehicleById(reward.vehicle) : null;
  const label = vehicle
    ? `${vehicle.brand} ${vehicle.model}`
    : `${formatCoins(reward.coins)} + ${formatMoney(reward.money)}`;
  toast(`Jour ${result.day} débloqué · ${label}`, {
    icon: vehicle ? 'car' : 'gift', tone: 'amber', ms: 6000
  });
  if (S.view === 'recompenses') renderRewards();
  updateRewardsButton();
}

function claimLoyaltyReward() {
  const result = claimLoyalty({
    progress: S.adLoyaltyProgress,
    ready: S.adLoyaltyReady,
    lastDay: S.adLoyaltyLastDay
  });
  if (!result.claimed) {
    toast(result.reason || 'Récompense de fidélité indisponible.', {
      icon: 'clock', tone: 'amber'
    });
    return;
  }
  const reward = result.reward;
  const vehicle = reward.vehicle ? loyaltyVehicleById(reward.vehicle) : null;
  const cash = Math.max(0, Number(reward.money) || 0);
  let granted = null;
  if (vehicle) {
    const created = grantVehicles([vehicle.id], undefined, { silent: true });
    granted = created && created[0] ? created[0] : null;
  }
  const coins = Math.max(0, Number(reward.coins) || 0);
  S.adLoyaltyProgress = result.progress;
  S.adLoyaltyReady = result.ready;
  S.adLoyaltyLastDay = result.lastDay;
  if (cash > 0) grantBonusCash(cash, `Parcours fidélité · jour ${result.day}`);
  if (coins > 0) {
    S.coins = (Number(S.coins) || 0) + coins;
    S.coinsEarned = (Number(S.coinsEarned) || 0) + coins;
    S.adCoinsEarned = (Number(S.adCoinsEarned) || 0) + coins;
    recordCoinDelta(coins, `Parcours fidélité · jour ${result.day}`);
  }
  const parts = [];
  if (granted && vehicle) parts.push(`${vehicle.brand} ${vehicle.model}`);
  if (cash > 0) parts.push(formatMoney(cash));
  if (coins > 0) parts.push(formatCoins(coins));
  notify(
    'Parcours fidélité',
    `Jour ${result.day} · ${parts.join(' + ')}`,
    'finance'
  );
  toast(`Jour ${result.day} récupéré · ${parts.join(' + ')}`, {
    icon: granted ? 'truck' : 'gift', tone: 'green', ms: 6000
  });
  renderRewards();
  renderHeader();
  renderIcons();
  openModal({
    title: granted ? 'Véhicule offert' : 'Récompense fidélité',
    sub: `Jour ${result.day} sur ${LOYALTY_DAYS}`,
    body: vehicle ? `
      <div class="ad-loyalty-success">
        <img class="ad-loyalty-success__photo" src="${loyaltyPhoto(vehicle.id) || photoOf(vehicle)}" alt="${vehicle.brand} ${vehicle.model}">
        <p class="ad-loyalty-success__title">${vehicle.brand} ${vehicle.model}</p>
        <p class="ad-loyalty-success__sub">Ajouté à votre flotte à ${(S.company && S.company.homeCity) || 'votre ville d’attache'}.</p>
        <div class="ad-loyalty-success__pills">
          ${cash > 0 ? `<span>${icon('wallet', 'w-3.5 h-3.5')} ${formatMoney(cash)}</span>` : ''}
          ${coins > 0 ? `<span>${coinIcon(13)} ${formatCoins(coins)}</span>` : ''}
        </div>
      </div>` : `
      <div class="ad-success">
        <span class="ad-success__coin">${coinIcon(46)}</span>
        <p class="ad-success__amount">${formatMoney(cash)}</p>
        <p class="ad-success__sub">+ ${formatCoins(coins)}</p>
        <p class="ad-success__next">Prochain palier : jour ${Math.min(LOYALTY_DAYS, result.day + 1)}</p>
      </div>`,
    actions: [{ label: 'Fermer', className: 'btn-dark' }]
  });
}

function claimAd() {
  const result = claimAdReward(S.gameMinutes, S.adDay, S.adsWatched);
  if (!result.claimed) {
    toast('Cette récompense a déjà été récupérée.', { icon: 'clock', tone: 'amber' });
    return;
  }
  S.adDay = result.day;
  S.adsWatched = result.watched;
  S.coins = (Number(S.coins) || 0) + result.reward;
  S.coinsEarned = (Number(S.coinsEarned) || 0) + result.reward;
  S.adCoinsEarned = (Number(S.adCoinsEarned) || 0) + result.reward;
  recordCoinDelta(result.reward, 'Récompense publicitaire');
  markLoyaltyAdWatched();
  notify(
    'Récompense pub',
    `+${formatCoins(result.reward)} · ${result.watched}/${ADS_PER_DAY} publicités aujourd’hui.`,
    'finance'
  );
  toast(`+${formatCoins(result.reward)}`, { icon: 'coins', tone: 'green' });
  renderRewards();
  renderHeader();
  renderIcons();
  openModal({
    title: 'Récompense récupérée',
    sub: `+${formatCoins(result.reward)}`,
    body: `
      <div class="ad-success">
        <span class="ad-success__coin">${coinIcon(46)}</span>
        <p class="ad-success__amount">+${formatCoins(result.reward)}</p>
        <p class="ad-success__sub">${result.watched}/${ADS_PER_DAY} publicités aujourd’hui · ${formatCoins(S.adCoinsEarned)} gagnée${S.adCoinsEarned > 1 ? 's' : ''}</p>
        ${result.nextReward
          ? `<p class="ad-success__next">Prochaine récompense : ${formatCoins(result.nextReward)}</p>`
          : `<p class="ad-success__next">Revenez demain pour ${ADS_PER_DAY} nouvelles récompenses.</p>`}
      </div>`,
    actions: [{ label: 'Fermer', className: 'btn-dark' }]
  });
}

function claimRepairAdReward(truckId) {
  const vehicle = [...(S.fleet || []), ...(S.trailers || [])].find(item => item.id === truckId);
  if (!vehicle) return;
  const result = claimRepairAd(S.gameMinutes, S.repairAdDay, S.repairAdsWatched);
  if (!result.claimed) {
    toast(result.reason || 'Réparation publicitaire indisponible.', {
      icon: 'clock', tone: 'amber'
    });
    return;
  }
  S.repairAdDay = result.day;
  S.repairAdsWatched = result.watched;
  const before = Math.max(0, Math.round(Number(vehicle.wear) || 0));
  vehicle.wear = Math.max(0, before - REPAIR_WEAR_PERCENT);
  const after = Math.round(vehicle.wear);
  markLoyaltyAdWatched();
  notify(
    'Réparation publicitaire',
    `${vehicle.brand} ${vehicle.model} · usure ${before} % → ${after} % · ${result.remaining} pub(s) de réparation restante(s).`,
    'fleet'
  );
  toast(`Réparation de ${REPAIR_WEAR_PERCENT} % · ${vehicle.plate || ''}`, {
    icon: 'wrench', tone: 'green', ms: 5000
  });
  renderFleetMaintenance();
  renderIcons();
  openModal({
    title: 'Véhicule réparé',
    sub: `${vehicle.brand} ${vehicle.model}${vehicle.plate ? ` · ${vehicle.plate}` : ''}`,
    body: `
      <div class="ad-success">
        <span class="ad-success__coin">${icon('wrench', 'w-10 h-10 text-emerald-600')}</span>
        <p class="ad-success__amount">− ${REPAIR_WEAR_PERCENT} % d’usure</p>
        <p class="ad-success__sub">Usure : ${before} % → ${after} %</p>
        <p class="ad-success__next">${result.remaining} réparation${result.remaining > 1 ? 's' : ''} publicitaire${result.remaining > 1 ? 's' : ''} restante${result.remaining > 1 ? 's' : ''} aujourd’hui.</p>
      </div>`,
    actions: [{ label: 'Fermer', className: 'btn-dark' }]
  });
}

function claimAdChestReward() {
  const result = claimAdChest(
    S.gameMinutes,
    S.adDay,
    S.adsWatched,
    S.adChestDay,
    S.adStreak,
    S.adStreakLastDay
  );
  if (!result.claimed) {
    toast(result.reason || 'Le coffre publicitaire n’est pas disponible.', {
      icon: 'gift', tone: 'amber'
    });
    return;
  }
  S.adChestDay = result.day;
  S.adStreak = result.streak;
  S.adStreakLastDay = result.day;
  grantBonusCash(result.cash, 'Coffre publicitaire');
  S.coins = (Number(S.coins) || 0) + result.coins;
  S.coinsEarned = (Number(S.coinsEarned) || 0) + result.coins;
  S.adCoinsEarned = (Number(S.adCoinsEarned) || 0) + result.coins;
  recordCoinDelta(result.coins, 'Coffre publicitaire');
  notify(
    'Coffre publicitaire',
    `${formatMoney(result.cash)} + ${formatCoins(result.coins)} · série ${result.streak} jour${result.streak > 1 ? 's' : ''}.`,
    'finance'
  );
  toast(`Coffre ouvert · ${formatMoney(result.cash)} + ${formatCoins(result.coins)}`, {
    icon: 'gift', tone: 'green', ms: 5000
  });
  renderRewards();
  renderHeader();
  renderIcons();
  openModal({
    title: 'Coffre publicitaire ouvert',
    sub: `Série de ${result.streak} jour${result.streak > 1 ? 's' : ''}`,
    body: `
      <div class="ad-success">
        <span class="ad-success__coin">${icon('gift', 'w-10 h-10 text-amber-600')}</span>
        <p class="ad-success__amount">${formatMoney(result.cash)} + ${formatCoins(result.coins)}</p>
        <p class="ad-success__sub">${result.weekly ? `Bonus de série : +${formatCoins(AD_STREAK_COINS)} supplémentaires.` : `Prochain bonus de série dans ${AD_STREAK_DAYS - (result.streak % AD_STREAK_DAYS)} jour${AD_STREAK_DAYS - (result.streak % AD_STREAK_DAYS) > 1 ? 's' : ''}.`}</p>
      </div>`,
    actions: [{ label: 'Fermer', className: 'btn-dark' }]
  });
}

const ACTIONS = {
  'map-zoom-in': () => { if (S.map) S.map.zoomIn(); },
  'map-zoom-out': () => { if (S.map) S.map.zoomOut(); },
  'site-tab': (el) => {
    const root = el.closest('.site-popup');
    if (!root) return;
    const tab = el.dataset.tab;
    root.querySelectorAll('[data-action="site-tab"]').forEach(button => {
      button.classList.toggle('is-active', button.dataset.tab === tab);
    });
    root.querySelectorAll('[data-site-pane]').forEach(pane => {
      pane.classList.toggle('hidden', pane.dataset.sitePane !== tab);
    });
  },
  'truck-garage-open': (el) => {
    if (S.map) S.map.closePopup();
    openGarageChooser(el.dataset.truck);
    renderIcons();
  },
  'truck-garage-send': (el) => {
    if (sendTruckToSite(el.dataset.truck, el.dataset.site)) {
      closeModal();
      if (S.map) S.map.closePopup();
    }
    renderIcons();
  },
  'site-send': (el) => {
    if (sendTruckToSite(el.dataset.truck, el.dataset.site) && S.map) S.map.closePopup();
    renderIcons();
  },
  'site-use': (el) => {
    if (useSite(el.dataset.truck, el.dataset.site) && S.map) S.map.closePopup();
    renderIcons();
  },
  'notifications-open': () => openNotifications(),
  'map-retry': () => {
    if (!retryMap()) {
      toast('Nouvel essai de chargement de la carte…', { icon: 'map', tone: 'amber' });
      setTimeout(() => ensureMap(), 250);
    }
  },
  'reputation-info': () => {
    const value = Math.round(reputationOf(S.company));
    const tier = reputationTier(value);
    openModal({
      title: 'Réputation de l’entreprise',
      sub: `${tier.label} · ${value}/100`,
      body: `
        <div class="rounded-xl border border-slate-200 p-4">
          <div class="flex items-end justify-between gap-3">
            <p class="text-[30px] font-extrabold text-slate-900 tabular-nums leading-none">${value}<span class="text-[12px] text-slate-400">/100</span></p>
            <span class="chip chip--amber">${tier.label}</span>
          </div>
          <div class="gauge gauge--green mt-3"><span style="width:${Math.max(0, Math.min(100, value))}%"></span></div>
        </div>
        <p class="text-[11px] text-slate-700 mt-3"><b>+3 points</b> à chaque livraison terminée.</p>
        <p class="text-[10px] text-slate-500 mt-1 leading-relaxed">La réputation améliore les tarifs proposés, aide à débloquer les zones internationales et donne accès aux agences.</p>`,
      actions: [{ label: 'Fermer', className: 'btn-dark' }]
    });
  },
  'modal-close': () => closeModal(),
  'open-history': () => { S.missionTab = 'history'; showView('missions'); },
  'open-requests': () => {
    S.mailFolder = 'demandes';
    S.mailRequestId = null;
    S.mailTruckChoice = null;
    showView('mail');
  },
  'request-select': (el) => {
    const offer = (S.offers || []).find(item => item.id === el.dataset.id);
    if (!offer) return;
    S.mailRequestId = offer.id;
    S.mailTruckChoice = null;
    offer.read = true;
    S.mailSelectedId = null;
    S.mailCandidateId = null;
    S.mailDriverId = null;
    /* Précharge l'itinéraire du camion concerné. */
    const from = cityByName(offer.fromName);
    const to = cityByName(offer.toName);
    const truck = (S.fleet || []).find(item => item.id === offer.truckId);
    if (from && to) loadRoute(from, to, truck ? truck.speedKmh : 80).catch(() => {});
    renderMail();
    renderIcons();
  },
  'request-truck': (el) => {
    S.mailTruckChoice = el.dataset.truck || null;
    renderMail();
    renderIcons();
  },
  'request-refuse': (el) => {
    if (refuseRequest(el.dataset.id)) {
      S.mailRequestId = null;
      renderMail();
      renderIcons();
    }
  },
  'request-negotiate': (el) => {
    S.mailRequestId = el.dataset.id;
    showNegotiationModal(el.dataset.id);
  },
  'neg-counter': (el) => {
    const id = el.dataset.id;
    const result = acceptCounterOffer(id);
    S.mailRequestId = id;
    renderMail();
    renderIcons();
    if (result.ok) showNegotiationModal(id, result);
  },
  'neg-price-preview': (el) => {
    const offer = (S.offers || []).find(item => item.id === el.dataset.id);
    const hint = document.getElementById('neg-custom-hint');
    if (!offer || !hint) return;
    const preview = customNegotiationPreview(offer, el.value);
    hint.textContent = `${formatMoney(preview.price)} · +${Math.round(preview.percent)} % · ${preview.chance} % de réussite`;
    hint.className = `text-[9px] font-semibold mt-1.5 ${preview.chance >= 55 ? 'text-emerald-700' : preview.chance >= 35 ? 'text-amber-700' : 'text-rose-700'}`;
  },
  'neg-custom': (el) => {
    const id = el.dataset.id;
    const offer = (S.offers || []).find(item => item.id === id);
    const input = document.getElementById('neg-custom-price');
    if (!offer || !input) return;
    const current = Number(offer.price) || 0;
    const price = Number(input.value);
    if (!Number.isFinite(price) || price <= current) {
      toast('Proposez un prix supérieur au prix actuel.', { icon: 'handshake', tone: 'amber' });
      return;
    }
    const percent = ((price / current) - 1) * 100;
    if (percent > 30) {
      toast('Le client refuse d’écouter une demande au-delà de +30 %.', { icon: 'handshake', tone: 'amber' });
      return;
    }
    const result = negotiateOffer(id, percent);
    S.mailRequestId = id;
    renderMail();
    renderIcons();
    showNegotiationModal(id, result);
  },
  'request-accept': (el) => {
    const id = el.dataset.id;
    const truckId = el.dataset.truck || S.mailTruckChoice || null;
    acceptOffer(id, truckId).then(accepted => {
      if (accepted) {
        S.mailRequestId = null;
        S.mailTruckChoice = null;
        showView('missions');
        renderIcons();
      }
    });
  },
  'mail-country': (el) => {
    S.mailCountry = el.dataset.country || null;
    S.mailRequestId = null;
    S.mailTruckChoice = null;
    renderMail();
    renderIcons();
  },
  'mail-category': (el) => {
    S.mailCategory = el.dataset.category || 'all';
    S.mailRequestId = null;
    S.mailTruckChoice = null;
    renderMail();
    renderIcons();
  },
  'request-map': (el) => {
    const offer = (S.offers || []).find(item => item.id === el.dataset.id);
    if (!offer) return;
    showView('carte');
    setTimeout(() => focusCity(offer.toName, 7), 160);
  },
  'history-filter': (el) => {
    if (el.dataset.field === 'period') S.histPeriod = Number(el.value) || 0;
    else S.histStatus = el.value;
    renderMissions();
  },
  'history-reset': () => {
    S.histPeriod = 7;
    S.histStatus = '';
    renderMissions();
  },
  'mission-stop-add': (el) => {
    if (scheduleMissionStop(el.dataset.id, el.dataset.site)) {
      if (S.map) S.map.closePopup();
      renderMissions();
      renderIcons();
    }
  },
  'mission-stop-cancel': (el) => {
    if (cancelMissionStop(el.dataset.id)) {
      renderMissions();
      renderIcons();
    }
  },
  'mission-finish-instant': (el) => {
    const mission = (S.missions || []).find(item => item.id === el.dataset.id);
    if (!mission) return;
    if (S.map) S.map.closePopup();
    const cost = missionInstantFinishCost(mission);
    const costLabel = cost > 1 ? 'pièces' : 'pièce';
    const remainingKm = Math.max(1, Math.round(
      (Number(mission.route && mission.route.distanceKm) || 0) - (Number(mission.routeKm) || 0)
    ));
    confirmAction({
      title: 'Terminer le trajet ?',
      message: `Le camion arrivera immédiatement à ${mission.offer.toName}. Coût : ${cost} ${costLabel} pour ${remainingKm} km restants. La livraison rapporte 1 pièce.`,
      confirmLabel: `Terminer · ${cost} ${costLabel}`,
      onConfirm: () => {
        if (finishMissionInstantly(mission.id)) {
          renderMissions();
          renderFleet();
          renderIcons();
        }
      }
    });
  },
  'mission-select': (el) => {
    if (!(S.missions || []).some(mission => mission.id === el.dataset.id)) return;
    S.missionSelectedId = el.dataset.id;
    renderMissions();
    renderIcons();
  },
  'mission-open': (el) => {
    const mission = (S.missions || []).find(item => item.id === el.dataset.id) || selectedMission();
    if (!mission) return;
    openModal({
      title: 'Mission en cours',
      sub: `${mission.offer.fromName} → ${mission.offer.toName}`,
      body: activeMissionDetail(mission),
      actions: [
        {
          label: 'Voir sur la carte',
          className: 'btn-dark',
          onClick: () => { showView('carte'); setTimeout(() => focusMission(mission.id), 160); }
        },
        { label: 'Fermer', className: 'btn-light' }
      ]
    });
  },
  'history-open': (el) => {
    const record = (S.history || []).find(item => item.id === el.dataset.id);
    if (!record) return;
    openModal({
      title: `${record.fromName} → ${record.toName}`,
      sub: `${formatGameDate(record.arrivedAt)} · ${formatGameTime(record.arrivedAt)}`,
      body: historyDetail(record),
      actions: [{ label: 'Fermer', className: 'btn-light' }]
    });
  },
  'focus-mission': (el) => {
    showView('carte');
    setTimeout(() => focusMission(el && el.dataset ? el.dataset.id : null), 120);
  },
  'focus-truck': () => {
    showView('carte');
    setTimeout(() => {
      const mission = S.truck ? missionForTruck(S.truck.id) : null;
      const atBase = S.truck && S.company && S.truck.city === S.company.homeCity;
      if (atBase && (!mission || mission.phase === 'loading')) {
        openHangar();
        return;
      }
      if (mission) focusMission(mission.id);
      else if (S.truck) focusCity(S.truck.city, 7);
    }, 140);
  },
  'hangar-open-vehicle': (el) => {
    const id = el.dataset.id;
    const trailerIndex = (S.trailers || []).findIndex(trailer => trailer.id === id);
    if (trailerIndex >= 0) {
      S.fleetTab = 'mine';
      S.parkTab = 'trailers';
      S.trailerIndex = trailerIndex;
    } else {
      const fleetIndex = (S.fleet || []).findIndex(vehicle => vehicle.id === id);
      if (fleetIndex < 0) return;
      S.fleetTab = 'mine';
      S.parkTab = 'trucks';
      S.fleetIndex = fleetIndex;
    }
    if (S.map) S.map.closePopup();
    showView('flotte');
    renderFleet();
  },
  'hangar-buy-vehicle': () => {
    S.fleetTab = 'shop';
    S.fleetIndex = 0;
    if (S.map) S.map.closePopup();
    showView('flotte');
    renderFleet();
  },
  'fleet-prev': () => {
    const isTrailerList = S.fleetTab === 'trailers' || (S.fleetTab !== 'shop' && S.parkTab === 'trailers');
    const list = S.fleetTab === 'shop'
      ? shopList()
      : S.fleetTab === 'trailers'
        ? trailerShopList()
        : isTrailerList ? (S.trailers || []) : S.fleet;
    if (!list.length) return;
    const key = isTrailerList ? 'trailerIndex' : 'fleetIndex';
    S[key] = ((Number(S[key]) || 0) - 1 + list.length) % list.length;
    renderFleet();
  },
  'fleet-next': () => {
    const isTrailerList = S.fleetTab === 'trailers' || (S.fleetTab !== 'shop' && S.parkTab === 'trailers');
    const list = S.fleetTab === 'shop'
      ? shopList()
      : S.fleetTab === 'trailers'
        ? trailerShopList()
        : isTrailerList ? (S.trailers || []) : S.fleet;
    if (!list.length) return;
    const key = isTrailerList ? 'trailerIndex' : 'fleetIndex';
    S[key] = ((Number(S[key]) || 0) + 1) % list.length;
    renderFleet();
  },
  'fleet-open-trailers': () => {
    S.fleetTab = 'mine';
    S.parkTab = 'trailers';
    S.trailerIndex = Math.max(0, (S.trailers || []).findIndex(trailer => trailer.id === S.activeTrailerId));
    renderFleet();
  },
  'fleet-trailer-shop': () => {
    S.fleetTab = 'trailers';
    S.trailerIndex = 0;
    renderFleet();
  },
  'fleet-trailer-park': () => {
    S.fleetTab = 'mine';
    S.parkTab = 'trailers';
    S.trailerIndex = 0;
    renderFleet();
  },
  'fleet-attach': (el) => { if (attachTrailer(el.dataset.id)) renderFleet(); },
  'fleet-detach': () => { if (detachTrailer()) renderFleet(); },
  'fleet-sell-trailer': (el) => {
    const trailer = (S.trailers || []).find(item => item.id === el.dataset.id);
    if (!trailer) return;
    confirmAction({
      title: 'Vendre cette remorque ?',
      message: `${trailer.brand} ${trailer.model} sera retirée de votre parc pour ${resaleAmount(trailer)}. Cette action est définitive.`,
      confirmLabel: 'Vendre',
      danger: true,
      onConfirm: () => {
        sellTrailer(el.dataset.id);
        renderFleet();
      }
    });
  },
  'fleet-buy': (el) => { buyVehicle(el.dataset.id); },
  'fleet-select': (el) => { if (selectVehicle(el.dataset.id)) renderFleet(); },
  'fleet-service': (el) => {
    if (serviceVehicle(el.dataset.id)) renderFleetMaintenance();
  },
  'fleet-ad-repair': (el) => watchRepairAd(el.dataset.id),
  'repair-ad-claim': (el) => claimRepairAdReward(el.dataset.id),
  'fleet-sell': (el) => {
    const vehicle = S.fleet.find(item => item.id === el.dataset.id);
    if (!vehicle) return;
    confirmAction({
      title: 'Vendre ce véhicule ?',
      message: `${vehicle.brand} ${vehicle.model} sera retiré de votre flotte pour ${resaleAmount(vehicle)}. Cette action est définitive.`,
      confirmLabel: 'Vendre',
      danger: true,
      onConfirm: () => {
        sellVehicle(el.dataset.id);
        renderFleet();
      }
    });
  },
  'money-info': () => openModal({
    title: 'Trésorerie',
    sub: 'Vue rapide',
    body: `
      <div class="stat-grid">
        <div class="stat-tile !border-0"><p class="stat-label">Disponible</p><p class="stat-value text-emerald-700">${formatMoney(S.money)}</p></div>
      </div>
      <dl class="mt-2">
        <div class="kv"><dt>Revenus cumulés</dt><dd class="pos">${formatMoney(S.totals.revenue)}</dd></div>
        <div class="kv"><dt>Coûts cumulés</dt><dd class="neg">${formatMoney(S.totals.cost)}</dd></div>
        <div class="kv"><dt>Bénéfice net</dt><dd class="${S.totals.revenue - S.totals.cost >= 0 ? 'pos' : 'neg'}">${formatSignedMoney(S.totals.revenue - S.totals.cost)}</dd></div>
      </dl>
      <p class="text-[9px] text-slate-400 mt-3">Le détail des opérations est dans « Plus → Statistiques ».</p>`,
    actions: [
      { label: 'Voir les statistiques', className: 'btn-dark', onClick: () => showView('statistiques') },
      { label: 'Fermer', className: 'btn-light' }
    ]
  }),
  'save-now': () => saveNow(),
  'ranking-tab': (el) => {
    S.rankingTab = el.dataset.tab === 'local' ? 'local' : 'online';
    renderRanking();
    renderIcons();
    if (S.rankingTab === 'online') refreshRankingOnline(false);
  },
  'ranking-save-server': () => {
    const input = document.getElementById('ranking-server-url');
    const url = setServerUrl(input ? input.value : '');
    S.rankingOnlineData = null;
    S.rankingOnlineError = '';
    S.rankingOnlineFetchedAt = 0;
    toast(url ? 'Serveur de classement enregistré.' : 'Serveur de classement retiré.', {
      icon: url ? 'server' : 'trash-2', tone: url ? 'green' : 'amber'
    });
    renderRanking();
    renderIcons();
    if (url) refreshRankingOnline(true);
  },
  'ranking-join': () => {
    setOnlineEnabled(true);
    S.rankingOnlineData = null;
    S.rankingOnlineError = '';
    S.rankingOnlineFetchedAt = 0;
    toast('Participation au classement mondial activée.', { icon: 'globe-2', tone: 'green' });
    renderRanking();
    renderIcons();
    refreshRankingOnline(true);
  },
  'ranking-leave': () => {
    S.rankingOnlineData = null;
    S.rankingOnlineError = '';
    toast('Vous ne participez plus au classement mondial.', { icon: 'lock', tone: 'amber' });
    leaveOnlineRanking().then(result => {
      if (!result.ok && result.reason) {
        toast('Le serveur n’a pas pu supprimer votre entrée.', { icon: 'alert-triangle', tone: 'amber' });
      }
    });
    renderRanking();
    renderIcons();
  },
  'ranking-refresh': () => {
    refreshRankingOnline(true);
  },
  'objective-claim': (el) => {
    const result = claimObjective(el.dataset.id);
    if (!result.ok) {
      toast(result.reason || 'Récompense indisponible.', { icon: 'alert-triangle', tone: 'amber' });
      return;
    }
    if (result.vehicles && result.vehicles.length) {
      grantVehicles(result.vehicles, undefined, { silent: true });
      toast('Véhicule ajouté au dépôt · consultez Flotte.', { icon: 'truck', tone: 'green' });
    }
    renderHeader();
    renderPlus();
    renderIcons();
    saveNow();
  },
  'objective-claim-all': () => {
    const result = claimAllObjectives();
    if (!result.ok) {
      toast(result.reason || 'Aucune récompense à réclamer.', { icon: 'gift', tone: 'amber' });
      return;
    }
    if (result.vehicles && result.vehicles.length) {
      grantVehicles(result.vehicles, undefined, { silent: true });
      toast(`${result.vehicles.length} véhicule${result.vehicles.length > 1 ? 's ajoutés' : ' ajouté'} au dépôt.`, { icon: 'truck', tone: 'green' });
    }
    renderHeader();
    renderPlus();
    renderIcons();
    saveNow();
  },
  'network-unlock': (el) => {
    const zone = zoneById(el.dataset.zone);
    if (!zone) return;
    const check = canUnlockZone(S.company, zone.id, S.totals, S.money);
    if (!check.ok) {
      toast(check.reasons[0] || 'Conditions non remplies.', { icon: 'lock', tone: 'amber' });
      return;
    }
    addTransaction(`Autorisation ${zone.label}`, -zone.cost, { icon: 'globe-2' });
    S.company.zones = [...new Set([...(S.company.zones || [NATIONAL_ZONE]), zone.id])];
    notify(
      'Nouvelle autorisation',
      `${zone.label} ouverte : ${zone.countries.length} pays accessibles.`,
      'fleet'
    );
    toast(`${zone.shortLabel} ouverte · ${formatMoney(zone.cost)}`, { icon: 'globe-2', tone: 'green' });
    S.offers = [];
    generateAllOffers();
    renderPlus();
    renderIcons();
  },
  'network-open-hub': () => {
    const cityName = S.truck && S.truck.city;
    const check = canOpenHub(S.company, cityName, S.money, cityName, S.company && S.company.continent);
    if (!check.ok) {
      toast(check.reason || 'Ouverture impossible.', { icon: 'alert-triangle', tone: 'amber' });
      return;
    }
    confirmAction({
      title: 'Ouvrir une agence',
      message: `Ouvrir une agence à ${cityName} pour ${formatMoney(check.cost)} ? Elle augmentera les tarifs des contrats au départ de cette ville de 8 %.`,
      confirmLabel: 'Ouvrir l’agence',
      onConfirm: () => {
        const verify = canOpenHub(S.company, cityName, S.money, cityName, S.company && S.company.continent);
        if (!verify.ok) {
          toast(verify.reason || 'Ouverture impossible.', { icon: 'alert-triangle', tone: 'amber' });
          return;
        }
        addTransaction(`Agence de ${cityName}`, -verify.cost, { icon: 'building-2' });
        S.company.hubs = [...new Set([...(S.company.hubs || []), cityName])];
        notify('Nouvelle agence', `Votre réseau s’étend à ${cityName}.`, 'fleet');
        toast(`Agence ouverte à ${cityName}`, { icon: 'building-2', tone: 'green' });
        S.offers = [];
        generateAllOffers();
        renderSiteMarkers();
        renderPlus();
        renderIcons();
      }
    });
  },
  'mail-folder': (el) => {
    S.mailFolder = el.dataset.folder;
    S.mailSelectedId = null;
    S.mailCandidateId = null;
    S.mailDriverId = null;
    S.mailRequestId = null;
    S.mailTruckChoice = null;
    renderMail();
    renderIcons();
  },
  'mail-back': () => {
    S.mailSelectedId = null;
    S.mailCandidateId = null;
    S.mailDriverId = null;
    S.mailRequestId = null;
    S.mailTruckChoice = null;
    renderMail();
    renderIcons();
  },
  'cand-select': (el) => {
    S.mailCandidateId = el.dataset.id;
    S.mailSelectedId = null;
    S.mailDriverId = null;
    renderMail();
    renderIcons();
  },
  'cand-hire': (el) => {
    if (hireCandidate(el.dataset.id)) {
      S.mailCandidateId = null;
      renderMail();
      renderIcons();
    }
  },
  'cand-refuse': (el) => {
    if (refuseCandidate(el.dataset.id)) {
      S.mailCandidateId = null;
      renderMail();
      renderIcons();
    }
  },
  'driver-select': (el) => {
    S.mailDriverId = el.dataset.id;
    S.mailSelectedId = null;
    S.mailCandidateId = null;
    renderMail();
    renderIcons();
  },
  'driver-assign-open': (el) => {
    openEnsemblePicker(el.dataset.id);
  },
  'ensemble-pick-vehicle': (el) => {
    const driverId = el.dataset.driver || (S.driverDraft && S.driverDraft.driverId);
    const draft = ensureDriverDraft(driverId);
    draft.tractorId = el.dataset.id;
    const vehicle = (S.fleet || []).find(item => item.id === draft.tractorId);
    const trailer = (S.trailers || []).find(item => item.id === draft.trailerId);
    const driver = (S.drivers || []).find(item => item.id === driverId);
    if (!vehicle || vehicle.family !== 'tracteur' || !trailer || !driver
      || (vehicle.city && trailer.city && vehicle.city !== trailer.city)
      || !ensembleCompatible(driver, vehicle, trailer)) {
      draft.trailerId = '';
    }
    openEnsemblePicker(driverId);
  },
  'ensemble-pick-trailer': (el) => {
    const driverId = el.dataset.driver || (S.driverDraft && S.driverDraft.driverId);
    const draft = ensureDriverDraft(driverId);
    draft.trailerId = el.dataset.id;
    openEnsemblePicker(driverId);
  },
  'driver-unassign': (el) => {
    if (unassignEnsemble(el.dataset.id)) {
      S.driverDraft = null;
      renderMail();
      renderIcons();
      if (S.view === 'exploitation') renderOperations();
    }
  },
  'driver-rest': (el) => {
    if (restDriver(el.dataset.id)) {
      renderMail();
      renderIcons();
      if (S.view === 'exploitation') renderOperations();
    }
  },
  'driver-train': (el) => {
    if (trainDriver(el.dataset.id)) {
      renderMail();
      renderIcons();
      if (S.view === 'exploitation') renderOperations();
    }
  },
  'driver-renew': (el) => {
    if (renewDriverContract(el.dataset.id)) {
      renderMail();
      renderIcons();
      if (S.view === 'exploitation') renderOperations();
    }
  },
  'open-drivers': () => {
    S.mailFolder = 'drivers';
    S.mailDriverId = null;
    showView('mail');
  },
  'open-driver': (el) => {
    S.mailFolder = 'drivers';
    S.mailDriverId = el.dataset.id;
    S.mailSelectedId = null;
    showView('mail');
  },
  'fleet-attach-picker': () => {
    if (!S.truck || S.truck.family !== 'tracteur') {
      toast('Sélectionnez d’abord un tracteur routier.', { icon: 'truck', tone: 'amber' });
      return;
    }
    const available = (S.trailers || []).filter(trailer =>
      trailer.id !== S.activeTrailerId
      && !trailerInUse(trailer.id)
      && (!S.truck.city || !trailer.city || trailer.city === S.truck.city)
    );
    const body = available.length
      ? `<div class="space-y-2">${available.map(trailer => `
          <div class="vehicle-pick-card">
            <div class="vehicle-pick-photo">
              ${photoOf(trailer) ? `<img src="${photoOf(trailer)}" alt="" loading="lazy" decoding="async">` : icon('container', 'w-8 h-8 text-slate-300')}
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-[8px] font-bold uppercase tracking-wider text-slate-500">${esc(trailer.plate || '')} · catégorie ${esc(trailer.class || '-')}</p>
              <p class="text-[12px] font-bold text-slate-900 truncate">${esc(trailer.brand)} ${esc(trailer.model)}</p>
              <p class="text-[9px] text-slate-600 truncate">${esc(trailer.type || '')}</p>
              <p class="text-[9px] text-slate-500">${formatTonnes(trailer.payloadKg)} · ${esc(trailer.city || '')}</p>
            </div>
            <button type="button" class="btn-dark shrink-0" data-action="fleet-attach-pick" data-id="${trailer.id}">Atteler</button>
          </div>`).join('')}</div>`
      : `<div class="empty-state">${icon('container', 'w-5 h-5 mx-auto mb-2')}<p>Aucune remorque libre dans votre ville. Achetez-en une ou attendez son transfert.</p></div>`;
    openModal({
      title: 'Atteler une remorque',
      sub: `${S.truck.city || ''} · ${available.length} disponible(s)`,
      body,
      actions: [{ label: 'Fermer', className: 'btn-light' }]
    });
    renderIcons();
  },
  'fleet-attach-pick': (el) => {
    if (attachTrailer(el.dataset.id)) {
      closeModal();
      renderFleet();
      renderIcons();
    }
  },
  'open-applicants': () => {
    S.mailFolder = 'applicants';
    S.mailCandidateId = null;
    showView('mail');
  },
  'open-operations': () => showView('exploitation'),
  'driver-fire': (el) => {
    const driver = (S.drivers || []).find(item => item.id === el.dataset.id);
    if (!driver) return;
    confirmAction({
      title: 'Licencier ce chauffeur ?',
      message: `${driver.name} quittera l’entreprise immédiatement. Son salaire ne sera plus prélevé.`,
      confirmLabel: 'Licencier',
      danger: true,
      onConfirm: () => {
        fireDriver(el.dataset.id);
        S.mailDriverId = null;
        renderMail();
        renderIcons();
      }
    });
  },
  'bank-open': (el) => {
    const bank = BANKS.find(item => item.id === el.dataset.bank) || BANKS[0];
    const status = bankStatus(bank);
    if (!status.eligible) {
      toast(status.reason || 'Ce prêt n’est pas disponible.', { icon: 'alert-triangle', tone: 'amber' });
      return;
    }
    const capacity = status.capacity;
    const defaultAmount = Math.min(capacity, Math.max(bank.min, 50000));
    openModal({
      title: `Demande de prêt · ${bank.name}`,
      sub: `${(bank.rate * 100).toFixed(1)} % par mois · ${bank.description}`,
      body: `
        <div class="space-y-3">
          <div class="rounded-xl bg-slate-50 px-3 py-2.5 text-[10px] text-slate-600">
            Disponible : <b class="text-slate-900">${formatMoney(capacity)}</b> ·
            apport demandé : <b class="text-slate-900">${Math.round((bank.apportRatio || 0) * 100)} %</b> ·
            trésorerie : <b class="text-slate-900">${formatMoney(S.money)}</b>
          </div>
          <div class="rounded-xl border border-slate-200 px-3 py-2.5">
            <p class="text-[8px] font-bold uppercase tracking-wider text-slate-500">Conditions</p>
            <div class="mt-1.5 space-y-1">
              ${status.requirements.filter(requirement => requirement.targetLabel !== '0' && requirement.targetLabel !== '0 €').map(requirement => `
                <p class="flex items-center justify-between gap-2 text-[9px] ${requirement.ok ? 'text-emerald-700' : 'text-rose-600'}">
                  <span class="inline-flex items-center gap-1">${icon(requirement.ok ? 'check' : 'x', 'w-3 h-3')} ${requirement.label}</span>
                  <b>${requirement.currentLabel} / ${requirement.targetLabel}</b>
                </p>`).join('')}
            </div>
          </div>
          <div>
            <label class="text-[9px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">Montant souhaité</label>
            <input id="loan-amount" type="number" min="${bank.min}" max="${capacity}" step="500" value="${defaultAmount}" data-action="loan-preview" data-action-on="input" class="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-[12px] outline-none focus:border-slate-400">
            <p class="text-[9px] text-slate-500 mt-1">De ${formatMoney(bank.min)} à ${formatMoney(capacity)}</p>
          </div>
          <div>
            <label class="text-[9px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">Durée de remboursement</label>
            <select id="loan-term" data-action="loan-preview" data-action-on="change" class="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-[12px] outline-none focus:border-slate-400">
              ${bank.terms.map(days => `<option value="${days}">${days} jours</option>`).join('')}
            </select>
          </div>
          <div id="loan-preview" data-bank="${bank.id}" class="rounded-xl bg-slate-50 px-3 py-2.5 text-[10px] text-slate-600"></div>
        </div>`,
      actions: [
        { label: 'Annuler', className: 'btn-light' },
        {
          label: 'Valider l’emprunt',
          className: 'btn-dark',
          onClick: () => {
            const amountEl = document.getElementById('loan-amount');
            const termEl = document.getElementById('loan-term');
            if (!amountEl || !termEl) return;
            if (takeLoan(bank.id, Number(amountEl.value), Number(termEl.value))) renderPlus();
          }
        }
      ]
    });
    previewLoan();
  },
  'loan-preview': () => previewLoan(),
  'bank-sim': () => renderBankSimulator(),
  'ad-watch': () => watchAd(),
  'ad-claim': () => claimAd(),
  'ad-chest': () => claimAdChestReward(),
  'ad-loyalty-claim': () => claimLoyaltyReward(),
  'ad-loyalty-scroll': (el) => {
    const track = document.getElementById('ad-loyalty-track');
    if (!track) return;
    const direction = Number(el.dataset.dir) || 1;
    track.scrollBy({ left: direction * Math.max(180, track.clientWidth * 0.7), behavior: 'smooth' });
  },
  'bank-repay': () => confirmAction({
    title: 'Solder votre prêt ?',
    message: 'Le montant restant sera débité de votre trésorerie immédiatement.',
    confirmLabel: 'Rembourser',
    danger: true,
    onConfirm: () => {
      if (repayLoan()) renderPlus();
    }
  }),
  'autosave-toggle': () => {
    setSetting('autosave', !settings.autosave);
    const element = document.getElementById('autosave-switch');
    if (element) {
      element.classList.toggle('on', !!settings.autosave);
      element.setAttribute('aria-checked', String(!!settings.autosave));
    }
    toast(settings.autosave ? 'Sauvegarde automatique activée.' : 'Sauvegarde automatique désactivée.', { icon: 'save', tone: settings.autosave ? 'green' : 'amber' });
  },
  'notif-toggle': (el) => {
    const key = el.dataset.key;
    if (!key) return;
    setSetting(key, !settings[key]);
    el.classList.toggle('on', !!settings[key]);
    el.setAttribute('aria-checked', String(!!settings[key]));
  },
  'settings-quality': (el) => {
    setSetting('quality', el.value);
    toast('Qualité graphique mise à jour.', { icon: 'monitor', tone: 'green' });
  },
  'settings-reset': () => {
    resetSettings();
    renderSettingsPage();
    renderIcons();
    toast('Réglages réinitialisés.', { icon: 'rotate-ccw', tone: 'green' });
  },
  'game-load': () => {
    if (loadGame(S.activeSaveSlot)) {
      resetMap();
      invalidateMap();
      renderAll();
      renderIcons();
      toast('Sauvegarde chargée.', { icon: 'rotate-ccw', tone: 'green' });
    } else {
      toast('Aucune sauvegarde à charger.', { icon: 'alert-triangle', tone: 'red' });
    }
  },
  'reset-game': () => confirmAction({
    title: 'Réinitialiser la partie ?',
    message: 'Toute la progression (entreprise, trésorerie, missions, historique) sera effacée. Cette action est définitive.',
    confirmLabel: 'Tout effacer',
    danger: true,
    onConfirm: () => resetGame()
  })
};

export function initUI() {
  S.onChange = () => renderAll();
  S.onRequests = () => {
    if (S.view === 'mail' && S.mailFolder === 'demandes') renderMail();
  };
  S.onNotify = () => {
    if (!document.getElementById('modal') || document.getElementById('modal').classList.contains('hidden')) return;
    if (document.getElementById('modal-title').textContent === 'Notifications') openNotifications();
  };
  window.addEventListener('resize', () => requestAnimationFrame(fitFleetToViewport));

  document.addEventListener('click', event => {
    const viewButton = event.target.closest('[data-view]');
    if (viewButton && viewButton.dataset.view) {
      event.preventDefault();
      showView(viewButton.dataset.view);
      return;
    }

    const tab = event.target.closest('[data-mtab]');
    if (tab) {
      event.preventDefault();
      S.missionTab = tab.dataset.mtab;
      renderMissions();
      return;
    }

    const fleetTab = event.target.closest('[data-fleet-tab]');
    if (fleetTab) {
      event.preventDefault();
      S.fleetTab = fleetTab.dataset.fleetTab;
      if (S.fleetTab === 'trailers') S.trailerIndex = 0;
      else if (S.fleetTab === 'shop') S.fleetIndex = 0;
      renderFleet();
      return;
    }

    /* Interrupteur Camions / Remorques dans « Mes véhicules ». */
    const parkTab = event.target.closest('[data-park-tab]');
    if (parkTab) {
      event.preventDefault();
      S.fleetTab = 'mine';
      S.parkTab = parkTab.dataset.parkTab === 'trailers' ? 'trailers' : 'trucks';
      if (S.parkTab === 'trailers') S.trailerIndex = 0;
      else S.fleetIndex = 0;
      renderFleet();
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action.startsWith('start-')) return; // géré par start.js
    const handler = ACTIONS[action];
    if (handler) {
      event.preventDefault();
      handler(actionEl);
    }
  });

  /* Champs et sélecteurs : même table d'actions, uniquement sur l'événement prévu. */
  const runFieldAction = (target, type) => {
    if (!target || !target.closest) return;
    const actionEl = target.closest(`[data-action][data-action-on="${type}"]`);
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action.startsWith('start-')) return;
    const handler = ACTIONS[action];
    if (handler) handler(actionEl);
  };
  document.addEventListener('input', event => runFieldAction(event.target, 'input'));
  document.addEventListener('change', event => runFieldAction(event.target, 'change'));
}
