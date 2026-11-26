/* ============================================================
   Pages du menu « Plus » : Mail, Banque, Statistiques, Objectifs,
   Compte, Classement, Réseau, Guide et Paramètres.
   Même disposition que dans Euro Coach Manager, contenu adapté
   au transport de marchandises.
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { ECONOMY, CARGO_TYPES, photoOf, countryName } from './data.js';
import {
  formatGameDate, formatGameDateCompact, formatGameDateTime, formatGameTime, MINUTES_PER_DAY
} from './clock.js';
import {
  formatDuration, formatKm, formatMoney, formatSignedMoney, formatTonnes, formatCoins, formatNumber,
  escapeHtml as esc, clamp
} from './utils.js';
import { BANKS, bankStatus, currentLoan, loanProgress, quote } from './bank.js';
import { objectives, objectivesSummary } from './objectives.js';
import { settings } from './settings.js';
import { countryFlagSVG, countryCodeFromName } from './country-flags.js';
import {
  MAX_NEGOTIATION_ROUNDS, canAcceptOffer, compatibleTrucksForOffer, missionNetEstimate, negotiationChance
} from './missions.js';
import { productImage, preloadProductImages } from './product-images.js';
import {
  NATIONAL_ZONE, ZONES, availableCountries, canOpenHub, canUnlockZone, hubBonus, hubCost,
  hubCountOutsideHome, reputationOf, reputationTier, zoneCountries
} from './network.js';
import {
  PERMIT_LABELS, allowedCategories, driverCondition, driverEnsemble, driverPermit,
  restQuote, trainingQuote, DRIVER_CONTRACT_DAYS
} from './drivers.js';
import { incomeTaxSummary } from './tax.js';
import { ADS_PER_DAY, AD_SECONDS, adProgress } from './ad-rewards.js';
import {
  onlineEnabled, rankingPoints, refreshOnlineRanking, serverUrl, setOnlineEnabled, setServerUrl
} from './online-ranking.js';

const icon = (name, cls = 'w-4 h-4') => `<i data-lucide="${name}" class="${cls}"></i>`;

function flagOf(country, height = 12) {
  const code = countryCodeFromName(country || '');
  return code ? countryFlagSVG(code, height) : '';
}

/* Drapeau d'une ville, pour les trajets des contrats. */
function cityFlag(name, height = 11) {
  const continent = S.company && S.company.continent;
  const city = continent ? citiesOf(continent).find(item => item.name === name) : null;
  return city ? flagOf(city.country, height) : '';
}

function emptyState(iconName, text) {
  return `<div class="empty-state">${icon(iconName, 'w-5 h-5 mx-auto mb-2')}<p>${text}</p></div>`;
}

function company() {
  return S.company || {};
}

function dayLabel(minutes) {
  return formatGameDateCompact(minutes).split(' ')[0].replace('.', '');
}

/* ────────────────────────── Mail ────────────────────────── */

/* La messagerie ne contient que les vrais échanges de l'entreprise :
   contrats de fret, candidatures et chauffeurs. Les événements de partie
   restent dans la cloche de notifications, pas ici. */
const MAIL_FOLDERS = [
  { id: 'demandes', label: 'Marché du fret', icon: 'store', group: 'Clients' },
  { id: 'applicants', label: 'Candidatures', icon: 'user-plus', group: 'Équipe' },
  { id: 'drivers', label: 'Chauffeurs', icon: 'users', group: 'Équipe' }
];

function normalizeMailFolder(value) {
  return MAIL_FOLDERS.some(folder => folder.id === value) ? value : 'demandes';
}

export function renderMail() {
  const folder = normalizeMailFolder(S.mailFolder);
  S.mailFolder = folder;

  const folders = document.getElementById('mail-folders');
  if (folders) {
    const counts = {
      demandes: (S.offers || []).length,
      applicants: (S.candidates || []).length,
      drivers: (S.drivers || []).length
    };
    const groups = [...new Set(MAIL_FOLDERS.map(item => item.group))];
    folders.innerHTML = groups.map(group => `
      <div class="mail-nav-group">
        <p class="mail-nav-label">${group}</p>
        ${MAIL_FOLDERS.filter(item => item.group === group).map(item => {
          const active = folder === item.id;
          const count = counts[item.id] || 0;
          return `
            <button type="button" class="mail-folder ${active ? 'active' : ''}" data-action="mail-folder" data-folder="${item.id}">
              <i data-lucide="${item.icon}" class="mail-folder-icon"></i>
              <span class="truncate">${item.label}</span>
              <span class="mail-folder-count">${count}</span>
            </button>`;
        }).join('')}
      </div>`).join('');
  }

  if (folder === 'applicants') { renderApplicantsPane(); return; }
  if (folder === 'demandes') { renderRequestsPane(); return; }
  if (folder === 'drivers') { renderDriversPane(); return; }
}

function mailAvatar(person, size = 34) {
  const style = `width:${size}px;height:${size}px;border-radius:12px;background:${person.color || '#0f172a'};color:#fff;font-size:${Math.round(size / 3.4)}px;font-weight:700;display:grid;place-items:center;flex:none`;
  return `<span class="mail-row-icon" style="${style};border-radius:${size > 36 ? 14 : 10}px">${esc(person.initials || '')}</span>`;
}

function mailBackBar(label) {
  return `<div class="mail-back-bar sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-200 p-2.5">
    <button type="button" data-action="mail-back" class="text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition">← ${label}</button>
  </div>`;
}

function setMailPaneHeading(title, count, suffix) {
  const titleEl = document.getElementById('mail-category-title');
  if (titleEl) titleEl.textContent = title;
  const countEl = document.getElementById('mail-list-count');
  if (countEl) countEl.textContent = `${count} ${suffix}${count > 1 ? 's' : ''}`;
}

function candidateRow(candidate) {
  const active = S.mailCandidateId === candidate.id;
  const permit = driverPermit(candidate);
  const permitTone = { A: 'chip--green', B: 'chip--blue', C: 'chip--amber', D: 'chip--slate' }[permit] || 'chip--slate';
  return `
    <button type="button" class="mail-row ${active ? 'active' : ''} unread" data-action="cand-select" data-id="${candidate.id}">
      <span class="flex items-start gap-2.5">
        ${mailAvatar(candidate)}
        <span class="min-w-0 flex-1">
          <span class="flex items-center justify-between gap-2">
            <span class="mail-row-title text-[11px] font-semibold text-slate-800 truncate">${esc(candidate.name)}</span>
            <span class="text-[8px] text-slate-500 shrink-0">${candidate.salary} €/j</span>
          </span>
          <span class="block text-[10px] text-slate-600 truncate mt-0.5">${esc(candidate.message || '')}</span>
          <span class="flex items-center gap-1.5 mt-1 min-w-0">
            <span class="mail-unread-dot"></span>
            <span class="chip ${permitTone} chip--date shrink-0">Permis ${permit}</span>
            <span class="text-[8px] text-slate-500 truncate">${candidate.experience} ans · ${candidate.rating}/5 · ${candidate.skill}/100</span>
          </span>
        </span>
      </span>
    </button>`;
}

function driverRow(driver) {
  const active = S.mailDriverId === driver.id;
  const { tractor, trailer, complete, solo } = driverEnsemble(driver);
  const mission = (S.missions || []).find(item => item.driverId === driver.id) || null;
  const contractRemaining = Math.max(0, Number(driver.contractEnd) - S.gameMinutes);
  const contractDaysLeft = Math.max(0, Math.ceil(contractRemaining / MINUTES_PER_DAY));
  const label = complete
    ? solo
      ? `${tractor.brand} ${tractor.model} · véhicule seul`
      : `${tractor.brand} ${tractor.model} + ${trailer.brand} ${trailer.model}`
    : tractor ? 'Tracteur sans remorque' : 'Sans véhicule';
  const condition = driverCondition(driver);
  const chip = mission ? 'chip--blue' : condition !== 'ready' ? 'chip--amber' : complete ? 'chip--green' : 'chip--amber';
  const statusLabel = mission
    ? `En mission · ${esc(mission.offer.toName)}`
    : condition === 'resting'
      ? `En repos · ${formatDuration(Math.max(0, Number(driver.restUntil) - S.gameMinutes))}`
      : condition === 'training'
        ? `En formation · ${formatDuration(Math.max(0, Number(driver.trainingUntil) - S.gameMinutes))}`
        : complete ? 'Prêt à conduire' : 'Ensemble incomplet';
  return `
    <button type="button" class="mail-row ${active ? 'active' : ''}" data-action="driver-select" data-id="${driver.id}">
      <span class="flex items-start gap-2.5">
        ${mailAvatar(driver)}
        <span class="min-w-0 flex-1">
          <span class="flex items-center justify-between gap-2">
            <span class="mail-row-title text-[11px] font-semibold text-slate-800 truncate">${esc(driver.name)}</span>
            <span class="text-[8px] text-slate-500 shrink-0">${driver.salary} €/j · ${contractDaysLeft} j</span>
          </span>
          <span class="block text-[10px] text-slate-600 truncate mt-0.5">${esc(label)}</span>
          <span class="flex items-center gap-1.5 mt-1 min-w-0">
            <span class="chip ${chip} chip--date">${statusLabel}</span>
            <span class="text-[8px] text-slate-500 truncate">${driver.experience} ans · permis ${driverPermit(driver)} · fatigue ${Math.round(driver.fatigue || 0)} %</span>
          </span>
        </span>
      </span>
    </button>`;
}

function offerProductIcon(offer, size = 34, radius = 10) {
  const src = productImage(offer && offer.productName);
  if (src) {
    return `<span class="mail-row-icon mail-product-icon" style="width:${size}px;height:${size}px;border-radius:${radius}px"><img src="${src}" alt="" width="160" height="160" loading="eager" decoding="async"></span>`;
  }
  return `<span class="mail-row-icon" style="background:#eef2ff;color:#4338ca;width:${size}px;height:${size}px;border-radius:${radius}px">${icon('package', 'w-4 h-4')}</span>`;
}

function offerTruckInfo(offer, selectedTruck = null) {
  const truck = selectedTruck || (S.fleet || []).find(item => item.id === offer.truckId) || null;
  const driver = truck
    ? (S.drivers || []).find(item => item.tractorId === truck.id) || null
    : null;
  return {
    truck,
    driver,
    label: truck ? `${truck.brand} ${truck.model}` : (offer.truckLabel || 'Camion'),
    driverName: driver ? driver.name : 'Sans chauffeur'
  };
}

function requestRow(offer) {
  const unread = offer.read !== true;
  const active = S.mailRequestId === offer.id;
  const minutes = Math.max(1, Math.round((Number(offer.expiresAt) || S.gameMinutes) - S.gameMinutes));
  return `
    <button type="button" class="mail-row ${active ? 'active' : ''} ${unread ? 'unread' : ''}" data-action="request-select" data-id="${offer.id}">
      <span class="flex items-start gap-2.5">
        ${offerProductIcon(offer, 34, 10)}
        <span class="min-w-0 flex-1">
          <span class="flex items-center justify-between gap-2">
            <span class="mail-row-title text-[11px] font-semibold text-slate-800 truncate">${esc(offer.shipper || 'Client')}</span>
            <span class="text-[8px] text-slate-500 shrink-0">${formatGameTime(offer.receivedAt || S.gameMinutes)}</span>
          </span>
          <span class="block text-[10px] text-slate-600 truncate mt-0.5 inline-flex items-center gap-1">${cityFlag(offer.fromName)}<span class="truncate">${esc(offer.fromName)}</span><span class="text-slate-400">→</span>${cityFlag(offer.toName)}<span class="truncate">${esc(offer.toName)}</span></span>
          <span class="block text-[8px] text-sky-700 font-semibold truncate mt-0.5">${icon('truck', 'w-3 h-3 inline-block mr-0.5')} Requis : ${esc(offer.vehicleNeeds || offer.cargoNeeds || 'Véhicule adapté')} · ${formatTonnes(offer.weightKg)} · ${Number(offer.volumeM3) || 0} m³</span>
          <span class="flex items-center gap-1.5 mt-1 min-w-0">
            ${unread ? '<span class="mail-unread-dot"></span>' : ''}
            ${offer.returnLoad ? '<span class="chip chip--blue chip--date shrink-0">Retour dépôt</span>' : ''}
            ${offer.ferry ? '<span class="chip chip--blue chip--date shrink-0">Ferry</span>' : ''}
            <span class="text-[8px] font-semibold text-slate-600 truncate">${esc(offer.productName || offer.cargoLabel)}</span>
            <span class="text-[8px] font-semibold text-emerald-700">${formatMoney(offer.price)}</span>
            <span class="text-[8px] text-slate-500">· ${formatKm(offer.distanceKm)}</span>
            <span class="text-[8px] ${minutes <= 3 ? 'text-rose-600 font-semibold' : 'text-slate-400'}">· expire dans ${minutes} min</span>
          </span>
        </span>
      </span>
    </button>`;
}

function offerCountryCode(offer) {
  const continent = S.company && S.company.continent || 'europe';
  const city = citiesOf(continent).find(item => item.name === offer.fromName);
  return city ? (city.country || 'FR') : null;
}

function requestCountries(requests) {
  const groups = new Map();
  const continent = S.company && S.company.continent || 'europe';
  /* Tous les camions comptent, même ceux en mission ou sans offre. */
  for (const truck of S.fleet || []) {
    const city = citiesOf(continent).find(item => item.name === truck.city);
    const code = city ? (city.country || 'FR') : null;
    if (!code) continue;
    const entry = groups.get(code) || { code, offers: 0, trucks: new Set() };
    entry.trucks.add(truck.id);
    groups.set(code, entry);
  }
  for (const offer of requests || []) {
    const code = offerCountryCode(offer);
    if (!code) continue;
    const entry = groups.get(code) || { code, offers: 0, trucks: new Set() };
    entry.offers += 1;
    if (offer.truckId) entry.trucks.add(offer.truckId);
    groups.set(code, entry);
  }
  return [...groups.values()].sort((a, b) => b.offers - a.offers
    || networkCountryName(a.code).localeCompare(networkCountryName(b.code), 'fr'));
}

function renderRequestCountries(requests) {
  const host = document.getElementById('mail-country-filter');
  if (!host) return;
  const groups = requestCountries(requests);
  if (!groups.length) {
    host.innerHTML = '';
    S.mailCountry = null;
    return;
  }
  if (S.mailCountry && !groups.some(group => group.code === S.mailCountry)) {
    S.mailCountry = null;
  }
  host.innerHTML = `<div class="mail-country-list">
    <button type="button" class="mail-country ${!S.mailCountry ? 'is-active' : ''}" data-action="mail-country" data-country="">
      ${icon('globe-2', 'w-3 h-3')}
      <span class="truncate">Tous les pays</span>
      <b>${requests.length}</b>
    </button>
    ${groups.map(group => `
      <button type="button" class="mail-country ${S.mailCountry === group.code ? 'is-active' : ''}" data-action="mail-country" data-country="${group.code}">
        ${countryFlagSVG(group.code, 11)}
        <span class="truncate">${esc(countryName({ country: group.code }) || group.code)}</span>
        <b>${group.offers}</b>
        <small>${group.trucks.size} camion${group.trucks.size > 1 ? 's' : ''}</small>
      </button>`).join('')}
  </div>
  <div class="mail-country-list mail-category-list">
    ${categoryFilters(requests)}
  </div>`;
}

function categoryFilters(requests) {
  const category = S.mailCategory && CARGO_TYPES.some(type => type.id === S.mailCategory)
    ? S.mailCategory
    : 'all';
  S.mailCategory = category;
  const countFor = id => (requests || []).filter(offer => id === 'all' || offer.cargoId === id).length;
  return [
    { id: 'all', label: 'Tous produits', count: requests.length },
    ...CARGO_TYPES.map(type => ({
      id: type.id,
      label: type.label,
      count: countFor(type.id)
    }))
  ].map(item => `
    <button type="button" class="mail-country mail-category ${category === item.id ? 'is-active' : ''}" data-action="mail-category" data-category="${item.id}">
      <span class="truncate">${esc(item.label)}</span>
      <b>${item.count}</b>
    </button>`).join('');
}

function renderRequestsPane() {
  const list = document.getElementById('mail-list');
  const all = (S.offers || []).slice().sort((a, b) => (Number(b.receivedAt) || 0) - (Number(a.receivedAt) || 0));
  renderRequestCountries(all);
  const category = S.mailCategory && CARGO_TYPES.some(type => type.id === S.mailCategory)
    ? S.mailCategory
    : 'all';
  S.mailCategory = category;
  const requests = all.filter(offer =>
    (!S.mailCountry || offerCountryCode(offer) === S.mailCountry)
    && (category === 'all' || offer.cargoId === category)
  );
  if (!requests.some(offer => offer.id === S.mailRequestId)) S.mailRequestId = null;
  preloadProductImages(requests.slice(0, 20).map(offer => offer.productName));
  setMailPaneHeading('Marché du fret', requests.length, 'offre');
  if (list) {
    list.innerHTML = requests.length
      ? requests.map(requestRow).join('')
      : `<div class="mail-empty">${icon('store', 'w-6 h-6 mx-auto mb-2')}Aucune offre ne correspond à ces filtres.<br>Les clients publient régulièrement de nouveaux contrats.</div>`;
  }
  renderRequestDetail();
  if (window.lucide) window.lucide.createIcons();
}

function renderRequestDetail() {
  const detail = document.getElementById('mail-detail');
  if (!detail) return;
  const app = document.getElementById('mail-app');
  const offer = (S.offers || []).find(item => item.id === S.mailRequestId);
  if (!offer) {
    if (app) app.classList.remove('mail-reading');
    detail.innerHTML = `<div class="mail-empty">${icon('store', 'w-6 h-6 mx-auto mb-2')}Sélectionnez une offre pour lire le message du client.</div>`;
    return;
  }
  if (app) app.classList.add('mail-reading');
  preloadProductImages([offer.productName]);
  const options = compatibleTrucksForOffer(offer);
  const availableOptions = options.filter(item => item.check.ok);
  let selectedOption = options.find(item => item.truck.id === S.mailTruckChoice) || null;
  if (!selectedOption || !selectedOption.check.ok) {
    selectedOption = availableOptions[0] || options[0] || null;
  }
  S.mailTruckChoice = selectedOption ? selectedOption.truck.id : null;
  const chosenTruck = selectedOption ? selectedOption.truck : null;
  const truckInfo = offerTruckInfo(offer, chosenTruck);
  const net = missionNetEstimate(offer, chosenTruck);
  const margin = offer.price > 0 ? Math.round((net.net / offer.price) * 100) : 0;
  const minutes = Math.max(1, Math.round((Number(offer.expiresAt) || S.gameMinutes) - S.gameMinutes));
  const acceptCheck = canAcceptOffer(offer, chosenTruck ? chosenTruck.id : null);
  const canAccept = acceptCheck.ok;
  const shownOptions = options.slice(0, 24);
  const truckPicker = options.length
    ? `<div class="offer-truck-picker">
        <p class="offer-truck-picker__title">${icon('truck', 'w-3.5 h-3.5')} Véhicule affecté au contrat</p>
        <p class="offer-truck-picker__hint">Le client demande ${formatTonnes(offer.weightKg)} et ${Number(offer.volumeM3) || 0} m³. Choisissez n’importe quel véhicule compatible, même plus grand.</p>
        <div class="offer-truck-options">
          ${shownOptions.map(item => {
            const vehicle = item.truck;
            const isActive = !!(chosenTruck && vehicle.id === chosenTruck.id);
            const enabled = item.check.ok;
            const capacity = `${formatTonnes(item.capacity.spec.payloadKg)} · ${Number(item.capacity.spec.volumeM3) || 0} m³`;
            return `<button type="button" class="offer-truck-option ${isActive ? 'is-active' : ''} ${enabled ? '' : 'is-blocked'}" data-action="request-truck" data-id="${offer.id}" data-truck="${vehicle.id}" ${enabled ? '' : 'disabled'} title="${esc(item.check.reason || '')}">
              <span class="offer-truck-option__name">${esc(vehicle.brand)} ${esc(vehicle.model)}</span>
              <span class="offer-truck-option__meta">${esc(vehicle.plate || '')} · ${capacity}</span>
              <span class="offer-truck-option__state">${enabled ? `${icon('check', 'w-3 h-3')} Disponible` : esc(item.check.reason || 'Indisponible')}</span>
            </button>`;
          }).join('')}
        </div>
        ${options.length > shownOptions.length ? `<p class="offer-truck-picker__more">+ ${options.length - shownOptions.length} autre${options.length - shownOptions.length > 1 ? 's' : ''} véhicule${options.length - shownOptions.length > 1 ? 's' : ''} compatible${options.length - shownOptions.length > 1 ? 's' : ''}</p>` : ''}
      </div>`
    : `<div class="offer-truck-empty">${icon('truck', 'w-4 h-4')} Aucun véhicule de votre flotte ne peut transporter ${formatTonnes(offer.weightKg)} (${Number(offer.volumeM3) || 0} m³) de ${esc(String(offer.productName || 'cette marchandise').toLowerCase())}.</div>`;
  const roundsLeft = Math.max(0, MAX_NEGOTIATION_ROUNDS - (Number(offer.negotiationRounds) || 0));
  const chance = Math.round(negotiationChance(offer, 4) * 100);
  detail.innerHTML = `
    ${mailBackBar('Marché')}
    <div class="p-4 sm:p-6">
      <div class="flex items-start gap-3">
        ${offerProductIcon(offer, 46, 13)}
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 leading-snug">${esc(offer.shipper || 'Client')}</p>
          ${offer.shipperSector ? `<p class="text-[9px] font-semibold uppercase tracking-wider text-indigo-600 mt-0.5">${esc(offer.shipperSector)}</p>` : ''}
          <p class="text-[10px] text-slate-500 mt-0.5">${esc(offer.subject || '')}</p>
          ${offer.zoneLabel ? `<p class="inline-flex items-center gap-1 mt-1 text-[9px] font-semibold text-sky-700">${icon('globe-2', 'w-3 h-3')} ${esc(offer.zoneLabel)}${offer.international ? ' · international' : ''}</p>` : ''}
          ${offer.ferry ? `<p class="inline-flex items-center gap-1 mt-1 text-[9px] font-semibold text-sky-700">${icon('ship', 'w-3 h-3')} ${esc(offer.ferry.label || 'Ferry Manche')} · ${formatMoney(offer.ferry.cost)} · ${formatDuration(offer.ferry.minutes)}</p>` : ''}
          ${offer.returnLoad ? `<p class="inline-flex items-center gap-1 mt-1 text-[9px] font-semibold text-blue-700">${icon('undo-2', 'w-3 h-3')} Retour vers un dépôt · +8 %</p>` : ''}
          ${offer.vehicleNeeds ? `<p class="inline-flex items-center gap-1 mt-1 text-[9px] font-semibold text-slate-600">${icon('truck', 'w-3 h-3')} Transport : ${esc(offer.vehicleNeeds)}</p>` : ''}
          ${offer.demandMultiplier && Math.abs(offer.demandMultiplier - 1) > 0.03 ? `<p class="text-[9px] font-semibold ${offer.demandMultiplier > 1 ? 'text-emerald-700' : 'text-amber-700'} mt-0.5">Demande du marché ${offer.demandMultiplier > 1 ? '+' : ''}${Math.round((offer.demandMultiplier - 1) * 100)} %</p>` : ''}
          ${offer.clientFidelity > 0 ? `<p class="text-[9px] font-semibold text-emerald-700 mt-0.5">Client fidèle · +${Math.round(offer.clientFidelity * 100)} %</p>` : ''}
          ${offer.counterPrice ? `<p class="text-[9px] font-semibold text-amber-700 mt-0.5">Contre-proposition : ${formatMoney(offer.counterPrice)} · +${offer.counterPercent} %</p>` : ''}
          <p class="inline-flex items-center gap-1 mt-1 text-[9px] font-semibold text-slate-600">${icon('truck', 'w-3 h-3')} ${chosenTruck ? `${esc(truckInfo.label)} · ${esc(truckInfo.driverName)}` : 'Aucun véhicule compatible'}</p>
          <p class="text-[9px] text-slate-400 mt-1">Reçu à ${formatGameTime(offer.receivedAt || S.gameMinutes)} · expire dans ${minutes} min</p>
        </div>
        <span class="chip chip--green shrink-0">${formatMoney(offer.price)}</span>
      </div>

      <p class="mail-message-label">${icon('message-square', 'w-3 h-3')} Message du client</p>
      <p class="mail-email-body">${esc(offer.message || '')}</p>

      <div class="offer-product-strip">
        ${productImage(offer.productName)
          ? `<img class="offer-product-strip__img" src="${productImage(offer.productName)}" alt="" width="160" height="160" loading="eager" decoding="async">`
          : `<span class="offer-product-strip__img offer-product-strip__fallback">${icon('package', 'w-5 h-5')}</span>`}
        <div class="min-w-0 flex-1">
          <p class="text-[8px] font-bold uppercase tracking-wider text-slate-500">Marchandise</p>
          <p class="text-[12px] font-semibold text-slate-900 truncate">${esc(offer.productName || offer.cargoLabel || 'Fret')}</p>
          <p class="text-[9px] text-slate-500">${esc(offer.cargoLabel || '')} · ${formatTonnes(offer.weightKg)}</p>
        </div>
        <span class="chip chip--slate shrink-0">${esc(offer.cargoLabel || 'Fret')}</span>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Trajet</p>
          <p class="text-[12px] font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1 flex-wrap">${cityFlag(offer.fromName, 12)}<span>${esc(offer.fromName)}</span><span class="text-slate-400">→</span>${cityFlag(offer.toName, 12)}<span>${esc(offer.toName)}</span></p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Charge</p>
          <p class="text-[12px] font-semibold text-slate-900 mt-0.5">${formatTonnes(offer.weightKg)}</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Distance</p>
          <p class="text-[12px] font-semibold text-slate-900 mt-0.5">${formatKm(offer.distanceKm)}</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Livraison avant</p>
          <p class="text-[12px] font-semibold text-slate-900 mt-0.5">${formatGameDateCompact(offer.deadlineAt)} ${formatGameTime(offer.deadlineAt)}</p>
        </div>
      </div>

      <div class="net-line ${net.net >= 0 ? '' : 'is-loss'}" title="Carburant ${formatMoney(net.fuel)} · Péages ${formatMoney(net.tolls)}${net.ferry ? ` · Ferry ${formatMoney(net.ferry)}` : ''} · Chauffeur ${formatMoney(net.driver)}">
        <span class="net-line__label">Revenu net estimé</span>
        <span class="net-line__value">${formatSignedMoney(net.net)}</span>
        <span class="net-line__margin">${net.net >= 0 ? `marge ${margin} %` : 'non rentable'}</span>
      </div>

      ${truckPicker}

      <div class="flex flex-wrap gap-2 mt-4">
        <button type="button" class="btn-dark flex-1" data-action="request-accept" data-id="${offer.id}" data-truck="${chosenTruck ? chosenTruck.id : ''}" ${canAccept ? '' : 'disabled'}>
          ${icon('check', 'w-4 h-4')} Accepter la mission
        </button>
        <button type="button" class="btn-light" data-action="request-negotiate" data-id="${offer.id}" ${roundsLeft <= 0 || offer.negotiated ? 'disabled' : ''}>
          ${icon('handshake', 'w-4 h-4')} ${offer.negotiated ? 'Prix négocié' : roundsLeft <= 0 ? 'Négociation terminée' : `Négocier · ${roundsLeft} round${roundsLeft > 1 ? 's' : ''} · ${chance} %`}
        </button>
        <button type="button" class="btn-danger" data-action="request-refuse" data-id="${offer.id}">Refuser</button>
        <button type="button" class="btn-light" data-action="request-map" data-id="${offer.id}">${icon('map', 'w-4 h-4')} Carte</button>
      </div>
      <p class="text-[9px] ${canAccept ? 'text-slate-400' : 'text-amber-700 font-semibold'} mt-2">
        ${canAccept ? 'Chargement 30 min, puis trajet calculé sur le réseau routier.' : esc(acceptCheck.reason || 'Mission indisponible.')}
      </p>
    </div>`;
}

function renderApplicantsPane() {
  const list = document.getElementById('mail-list');
  const candidates = S.candidates || [];
  if (!candidates.some(candidate => candidate.id === S.mailCandidateId)) S.mailCandidateId = null;
  setMailPaneHeading('Candidatures', candidates.length, 'candidature');
  if (list) {
    list.innerHTML = candidates.length
      ? candidates.map(candidateRow).join('')
      : `<div class="mail-empty">${icon('user-plus', 'w-6 h-6 mx-auto mb-2')}Aucune candidature pour le moment.<br>De nouveaux profils arrivent régulièrement.</div>`;
  }
  renderApplicantDetail();
  if (window.lucide) window.lucide.createIcons();
}

function renderApplicantDetail() {
  const detail = document.getElementById('mail-detail');
  if (!detail) return;
  const app = document.getElementById('mail-app');
  const candidate = (S.candidates || []).find(item => item.id === S.mailCandidateId);
  if (!candidate) {
    if (app) app.classList.remove('mail-reading');
    detail.innerHTML = `<div class="mail-empty">${icon('user-plus', 'w-6 h-6 mx-auto mb-2')}Sélectionnez une candidature pour voir le profil.</div>`;
    return;
  }
  if (app) app.classList.add('mail-reading');
  const permit = driverPermit(candidate);
  detail.innerHTML = `
    ${mailBackBar('Candidatures')}
    <div class="p-4 sm:p-6">
      <div class="flex items-start gap-3">
        ${mailAvatar(candidate, 46)}
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 leading-snug">${esc(candidate.name)}</p>
          <p class="text-[10px] text-slate-500 mt-0.5">Candidature spontanée · permis ${permit} · chauffeur poids lourd</p>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2 mt-4">
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Expérience</p>
          <p class="text-[14px] font-semibold text-slate-900 mt-0.5">${candidate.experience} ans</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Note</p>
          <p class="text-[14px] font-semibold text-slate-900 mt-0.5">${candidate.rating}/5</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Salaire</p>
          <p class="text-[14px] font-semibold text-slate-900 mt-0.5">${candidate.salary} €<span class="text-[9px] text-slate-500"> /jour</span></p>
        </div>
      </div>

      <div class="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Compétence</p>
        <div class="flex items-center justify-between text-[10px] text-slate-600 mt-1">
          <span>Conduite</span><b class="text-slate-900">${candidate.skill}/100</b>
        </div>
        <div class="gauge mt-1.5"><span style="width:${candidate.skill}%"></span></div>
        <p class="text-[10px] text-slate-600 leading-relaxed mt-3">« ${esc(candidate.message || '')} »</p>
      </div>

      <div class="flex flex-wrap gap-2 mt-4">
        <button type="button" class="btn-dark flex-1" data-action="cand-hire" data-id="${candidate.id}">${icon('user-check', 'w-4 h-4')} Recruter</button>
        <button type="button" class="btn-danger" data-action="cand-refuse" data-id="${candidate.id}">Refuser</button>
      </div>
      <p class="text-[9px] text-slate-400 mt-2">Le salaire est versé chaque jour de jeu. Contrat de ${DRIVER_CONTRACT_DAYS} jours maximum, renouvelable. La candidature expire si vous ne répondez pas.</p>
    </div>`;
}

function renderDriversPane() {
  const list = document.getElementById('mail-list');
  const drivers = S.drivers || [];
  if (!drivers.some(driver => driver.id === S.mailDriverId)) S.mailDriverId = null;
  setMailPaneHeading('Chauffeurs', drivers.length, 'chauffeur');
  if (list) {
    list.innerHTML = drivers.length
      ? drivers.map(driverRow).join('')
      : `<div class="mail-empty">${icon('users', 'w-6 h-6 mx-auto mb-2')}Aucun chauffeur embauché.<br>Recrutez depuis le dossier Candidatures.</div>`;
  }
  renderDriverDetail();
  if (window.lucide) window.lucide.createIcons();
}

function renderDriverDetail() {
  const detail = document.getElementById('mail-detail');
  if (!detail) return;
  const app = document.getElementById('mail-app');
  const driver = (S.drivers || []).find(item => item.id === S.mailDriverId);
  if (!driver) {
    if (app) app.classList.remove('mail-reading');
    detail.innerHTML = `<div class="mail-empty">${icon('users', 'w-6 h-6 mx-auto mb-2')}Sélectionnez un chauffeur pour voir sa fiche.</div>`;
    return;
  }
  if (app) app.classList.add('mail-reading');

  const permit = driverPermit(driver);
  const current = driverEnsemble(driver);
  const driverMission = (S.missions || []).find(mission => mission.driverId === driver.id) || null;
  const condition = driverCondition(driver);
  const conditionUntil = condition === 'resting' ? Number(driver.restUntil) : Number(driver.trainingUntil);
  const fatigue = Math.round(clamp(Number(driver.fatigue) || 0, 0, 100));
  const mood = Math.round(clamp(Number(driver.mood) || 70, 0, 100));
  const skill = Math.round(clamp(Number(driver.skill) || 50, 0, 100));
  const speedFactor = clamp((0.88 + skill / 450) * (1 - fatigue / 300), 0.65, 1.15);
  const busy = condition !== 'ready' || !!driverMission;
  const training = trainingQuote(driver);
  const rest = restQuote(driver);
  const allowed = allowedCategories(permit).map(code => PERMIT_LABELS[code]).join(' · ');
  const statusLabel = driverMission
    ? 'En mission'
    : condition === 'resting' ? 'En repos'
      : condition === 'training' ? 'En formation'
        : current.complete ? 'Prêt à conduire' : 'Sans véhicule';
  const statusTone = driverMission ? 'chip--blue' : condition !== 'ready' ? 'chip--amber' : current.complete ? 'chip--green' : 'chip--amber';
  const conditionLine = driverMission
    ? `Mission ${driverMission.offer.fromName} → ${driverMission.offer.toName} · arrivée ${formatGameDateTime(driverMission.arriveAt)}.`
    : condition === 'ready'
      ? 'Disponible pour un contrat. Le repos récupère selon la fatigue ; la formation fait monter d’un grade de permis.'
      : `${statusLabel} jusqu’à ${formatGameDateTime(conditionUntil)} · encore ${formatDuration(Math.max(0, conditionUntil - S.gameMinutes))}.`;
  const contractEnd = Number(driver.contractEnd) || 0;
  const contractRemaining = Math.max(0, contractEnd - S.gameMinutes);
  const contractDaysLeft = Math.max(0, Math.ceil(contractRemaining / MINUTES_PER_DAY));
  const contractUrgent = contractRemaining <= 3 * MINUTES_PER_DAY;

  const stats = driver.stats || {};
  const history = S.history || [];
  const deliveries = Number(stats.deliveries) || history.filter(item => item.driverId === driver.id).length;
  const km = Number(stats.km) || history.filter(item => item.driverId === driver.id)
    .reduce((sum, item) => sum + (Number(item.distanceKm) || 0), 0);
  const net = Number(stats.net) || history.filter(item => item.driverId === driver.id)
    .reduce((sum, item) => sum + (Number(item.net) || 0), 0);
  const late = Number(stats.late) || history.filter(item => item.driverId === driver.id && item.lateMinutes > 0).length;
  const incidents = Number(stats.incidents) || history.filter(item => item.driverId === driver.id && item.incidentDelay > 0).length;
  const salaryHistory = Array.isArray(driver.salaryHistory) ? driver.salaryHistory : [];
  const paidTotal = Number(driver.salaryPaidTotal) || salaryHistory.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const recentIncidents = history
    .filter(item => item.driverId === driver.id && (item.lateMinutes > 0 || item.incidentDelay > 0))
    .slice(0, 5);

  const paymentsHtml = salaryHistory.length
    ? `<div class="divide-y divide-slate-100">${salaryHistory.slice(-8).reverse().map(item => `
        <div class="flex items-center justify-between py-2 text-[11px]">
          <span class="text-slate-500">${formatGameDate(Number(item.day) * 1440)}</span>
          <span class="font-semibold text-slate-800">${formatMoney(item.amount)}</span>
        </div>`).join('')}</div>`
    : `<p class="text-[11px] text-slate-400 py-2">Aucun salaire versé pour le moment.</p>`;

  const incidentsHtml = recentIncidents.length
    ? `<div class="mt-4 rounded-xl border border-rose-100 bg-rose-50/60 p-3">
        <h4 class="text-[10px] font-semibold uppercase tracking-wider text-rose-700 mb-2">Retards et incidents</h4>
        ${recentIncidents.map(item => `
          <div class="flex items-start justify-between gap-2 py-1 text-[10px]">
            <span class="text-slate-600">${formatGameDate(item.arrivedAt)} · ${esc(item.fromName)} → ${esc(item.toName)}</span>
            <span class="font-semibold text-rose-700">${item.lateMinutes > 0 ? `retard ${formatDuration(item.lateMinutes)}` : `incident +${formatDuration(item.incidentDelay)}`}</span>
          </div>`).join('')}
      </div>`
    : '';

  detail.innerHTML = `
    ${mailBackBar('Chauffeurs')}
    <div class="p-4 sm:p-6">
      <div class="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div class="flex items-center gap-3 min-w-0">
          ${mailAvatar(driver, 48)}
          <div class="min-w-0">
            <p class="text-[16px] font-semibold text-slate-900 truncate">${esc(driver.name)}</p>
            <p class="text-[11px] text-slate-500 mt-0.5">Permis ${permit} · ${driver.experience} ans · ${driver.rating}/5</p>
            <div class="flex flex-wrap gap-1.5 mt-1.5">
              <span class="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-slate-900 text-white">Permis ${permit}</span>
              <span class="chip ${statusTone} chip--date">${statusLabel}</span>
              <span class="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${driver.salary} €/jour</span>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[9px] uppercase tracking-wider text-slate-400">Expérience</p>
          <p class="text-[15px] font-semibold text-slate-900 mt-0.5">${driver.experience} ans</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[9px] uppercase tracking-wider text-slate-400">Compétence</p>
          <p class="text-[15px] font-semibold text-slate-900 mt-0.5">${skill}/100</p>
          <p class="text-[9px] text-slate-400">${skill >= 80 ? 'Expert' : skill >= 60 ? 'Confirmé' : 'Débutant'}</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[9px] uppercase tracking-wider text-slate-400">Salaire</p>
          <p class="text-[15px] font-semibold text-slate-900 mt-0.5">${formatMoney(driver.salary)}</p>
          <p class="text-[9px] text-slate-400">par jour</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[9px] uppercase tracking-wider text-slate-400">Embauché</p>
          <p class="text-[15px] font-semibold text-slate-900 mt-0.5">${formatGameDate(driver.hiredAt || 0)}</p>
        </div>
      </div>

      <div class="mt-4 rounded-xl border ${contractUrgent ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200'} p-3">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-[10px] font-semibold uppercase tracking-wider ${contractUrgent ? 'text-rose-700' : 'text-slate-400'}">Contrat</h4>
          <span class="chip ${contractUrgent ? 'chip--rose' : 'chip--green'} chip--date">${contractDaysLeft} j restants</span>
        </div>
        <p class="text-[10px] text-slate-600 mt-1.5">Fin le ${formatGameDateTime(contractEnd)} · maximum ${DRIVER_CONTRACT_DAYS} jours par contrat.</p>
        <button type="button" class="btn-light w-full mt-2" data-action="driver-renew" data-id="${driver.id}">
          ${icon('file-signature', 'w-3.5 h-3.5')} Renouveler ${DRIVER_CONTRACT_DAYS} jours
        </button>
      </div>

      <div class="mt-4 rounded-xl border border-slate-200 p-3">
        <h4 class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">Permis et compatibilité</h4>
        <div class="flex flex-wrap items-center gap-2 text-[11px]">
          <span class="font-semibold text-slate-900">Permis ${permit}</span>
          <span class="text-slate-400">autorise</span>
          <span class="font-semibold text-slate-700">${esc(allowed)}</span>
        </div>
        <p class="text-[10px] text-slate-500 mt-2">
          ${training.next
            ? `Prochain grade : <b class="text-slate-800">${training.next} · ${esc(training.nextLabel)}</b> via la formation.`
            : 'Permis maximal atteint. La formation reste disponible pour perfectionner la conduite.'}
        </p>
      </div>

      <div class="mt-4 rounded-xl border border-slate-200 p-3">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">État et forme</h4>
          <span class="chip ${statusTone} chip--date">${statusLabel}</span>
        </div>
        <div class="mt-3 text-[10px] text-slate-600 flex items-center justify-between"><span>Fatigue</span><b>${fatigue} %</b></div>
        <div class="gauge mt-1"><span style="width:${fatigue}%"></span></div>
        <div class="mt-2 text-[10px] text-slate-600 flex items-center justify-between"><span>Moral</span><b>${mood} %</b></div>
        <div class="gauge gauge--green mt-1"><span style="width:${mood}%"></span></div>
        <div class="mt-2 text-[10px] text-slate-600 flex items-center justify-between"><span>Conduite</span><b>${skill}/100</b></div>
        <div class="gauge gauge--amber mt-1"><span style="width:${skill}%"></span></div>
        <p class="text-[9px] text-slate-500 mt-2">${incidents} incident${incidents > 1 ? 's' : ''} · ${late} retard${late > 1 ? 's' : ''} · vitesse estimée ${Math.round(78 * speedFactor)} km/h</p>
        <p class="text-[9px] ${condition === 'ready' ? 'text-slate-500' : 'text-amber-700 font-semibold'} mt-1.5">${conditionLine}</p>
        <div class="flex flex-wrap gap-2 mt-2.5">
          <button type="button" class="btn-light flex-1" data-action="driver-rest" data-id="${driver.id}" ${busy ? 'disabled' : ''}>
            ${icon('bed-double', 'w-3.5 h-3.5')} Repos · ${formatDuration(rest.minutes)}
          </button>
          <button type="button" class="btn-light flex-1" data-action="driver-train" data-id="${driver.id}" ${busy || S.money < training.cost ? 'disabled' : ''}>
            ${icon('graduation-cap', 'w-3.5 h-3.5')} Former · ${formatMoney(training.cost)}
          </button>
        </div>
        <p class="text-[9px] text-slate-400 mt-1.5">
          ${training.next ? `Formation : ${formatDuration(training.minutes)} puis permis ${training.permit} → ${training.next} et +5 de conduite.` : `Formation : ${formatDuration(training.minutes)} puis +5 de conduite.`}
        </p>
      </div>

      <div class="mt-4 rounded-xl border border-slate-200 p-3">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Véhicule confié</h4>
          <span class="chip ${current.complete ? 'chip--green' : 'chip--amber'} chip--date">${current.complete ? (current.solo ? 'Véhicule seul' : 'Ensemble') : 'Aucun véhicule'}</span>
        </div>

        ${current.complete ? `
          <div class="vehicle-pick-card mt-2">
            <span class="vehicle-pick-photo">
              ${photoOf(current.tractor) ? `<img src="${photoOf(current.tractor)}" alt="" loading="lazy" decoding="async">` : icon('truck', 'w-7 h-7 text-slate-300')}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[8px] font-bold uppercase tracking-wider text-slate-500">${esc(current.tractor.plate || '')}${current.solo ? '' : ` + ${esc(current.trailer.plate || '')}`}</span>
              <span class="block text-[12px] font-bold text-slate-900 truncate">${esc(current.tractor.brand)} ${esc(current.tractor.model)}${current.solo ? ' · seul' : ` + ${esc(current.trailer.brand)} ${esc(current.trailer.model)}`}</span>
              <span class="block text-[9px] text-slate-600 truncate">${current.solo
                ? `${esc(current.tractor.type || '')} · ${formatTonnes(current.tractor.payloadKg)}`
                : `${formatTonnes(current.trailer.payloadKg)} · ${esc(current.trailer.type)}`} · ${esc(current.tractor.city || '')}</span>
              <span class="block text-[9px] font-semibold ${driverMission ? 'text-sky-700' : 'text-slate-500'}">${driverMission ? `En mission · ${esc(driverMission.offer.fromName)} → ${esc(driverMission.offer.toName)}` : 'Prêt à conduire · choisissez son contrat'}</span>
            </span>
          </div>
        ` : `
          <p class="text-[10px] text-slate-600 mt-1.5">Le chauffeur est disponible. Assignez-lui un véhicule compatible avec son permis.</p>
        `}

        <div class="flex flex-wrap gap-2 mt-2.5">
          <button type="button" class="btn-dark flex-1" data-action="driver-assign-open" data-id="${driver.id}">
            ${current.complete ? 'Changer de véhicule' : 'Assigner un véhicule'}
          </button>
          ${current.complete ? `<button type="button" class="btn-light" data-action="driver-unassign" data-id="${driver.id}">Retirer</button>` : ''}
        </div>
      </div>

      <div class="mt-4 rounded-xl border border-slate-200 p-3">
        <h4 class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">Performances</h4>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div><p class="text-[13px] font-semibold text-slate-900">${deliveries}</p><p class="text-[9px] text-slate-400">Livraisons</p></div>
          <div><p class="text-[13px] font-semibold text-slate-900">${formatKm(km)}</p><p class="text-[9px] text-slate-400">Distance</p></div>
          <div><p class="text-[13px] font-semibold ${net >= 0 ? 'text-emerald-700' : 'text-rose-700'}">${formatSignedMoney(net)}</p><p class="text-[9px] text-slate-400">Revenu net</p></div>
          <div><p class="text-[13px] font-semibold text-slate-900">${late}</p><p class="text-[9px] text-slate-400">Retards</p></div>
        </div>
      </div>

      <div class="mt-4 rounded-xl border border-slate-200 p-3">
        <div class="flex items-center justify-between mb-2">
          <h4 class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Salaires versés</h4>
          <span class="text-[10px] font-semibold text-slate-500">Total · ${formatMoney(paidTotal)}</span>
        </div>
        ${paymentsHtml}
      </div>

      ${incidentsHtml}

      <button type="button" class="btn-danger w-full mt-4" data-action="driver-fire" data-id="${driver.id}">Licencier ce chauffeur</button>
      <p class="text-[9px] text-slate-400 mt-2">Aucun chauffeur ne part tout seul : vous choisissez le contrat de chaque camion. Le salaire est prélevé chaque jour.</p>
    </div>`;
}

/* ────────────────────────── Banque ────────────────────────── */

function loanPanel() {
  const loan = currentLoan();
  if (!loan) {
    return `
      <div class="panel p-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-[13px] font-semibold text-slate-900">Votre prêt</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">Aucun crédit en cours</p>
          </div>
          <span class="chip chip--green">Sain</span>
        </div>
        <div class="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center">
          <p class="text-[11px] text-slate-600">Vous n’avez aucune dette.</p>
          <p class="text-[10px] text-slate-400 mt-1">Un prêt peut financer un nouveau camion ou de l’entretien.</p>
        </div>
      </div>`;
  }
  const progress = loanProgress(loan);
  return `
    <div class="panel p-5">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-[13px] font-semibold text-slate-900">Votre prêt</h3>
          <p class="text-[11px] text-slate-500 mt-0.5">${esc(loan.bankName)}</p>
        </div>
        <span class="chip chip--amber">En cours</span>
      </div>
      <div class="grid grid-cols-2 gap-3 mt-4">
        <div class="rounded-xl bg-slate-50 px-3 py-2.5">
          <p class="stat-label">Restant à payer</p>
          <p class="text-[15px] font-semibold text-slate-900 tabular-nums mt-0.5">${formatMoney(loan.remaining)}</p>
        </div>
        <div class="rounded-xl bg-slate-50 px-3 py-2.5">
          <p class="stat-label">Échéance</p>
          <p class="text-[15px] font-semibold text-slate-900 tabular-nums mt-0.5">${formatMoney(loan.daily)}<span class="text-[9px] text-slate-500"> /jour</span></p>
        </div>
      </div>
      <div class="mt-4">
        <div class="flex items-center justify-between text-[10px] text-slate-600">
          <span>Remboursé</span>
          <b>${Math.round(progress)} %</b>
        </div>
        <div class="gauge gauge--green mt-1.5"><span style="width:${progress}%"></span></div>
      </div>
      <dl class="mt-3">
        <div class="kv"><dt>Montant emprunté</dt><dd>${formatMoney(loan.principal)}</dd></div>
        <div class="kv"><dt>Coût total du crédit</dt><dd>${formatMoney(loan.total)}</dd></div>
        <div class="kv"><dt>Durée</dt><dd>${loan.termDays} jours</dd></div>
        <div class="kv"><dt>Taux mensuel</dt><dd>${(loan.rate * 100).toFixed(1)} % / mois</dd></div>
      </dl>
      <button type="button" data-action="bank-repay" class="btn-dark w-full mt-4">Rembourser par anticipation</button>
    </div>`;
}

function bankRequirementLabel(requirement) {
  if (requirement.targetLabel === '0' || requirement.targetLabel === '0 €') return '';
  if (requirement.id === 'deliveries') return `${requirement.targetLabel} livraisons`;
  if (requirement.id === 'fleet') return `Flotte ${requirement.targetLabel}`;
  if (requirement.id === 'revenue') return `CA ${requirement.targetLabel}`;
  if (requirement.id === 'reputation') return `Rép. ${requirement.targetLabel}`;
  if (requirement.id === 'loans') return `${requirement.targetLabel} prêt${Number(requirement.targetLabel) > 1 ? 's' : ''} soldé${Number(requirement.targetLabel) > 1 ? 's' : ''}`;
  return `${requirement.targetLabel}`;
}

function bankCards() {
  return BANKS.map(bank => {
    const status = bankStatus(bank);
    const sample = status.eligible
      ? quote(bank.id, status.capacity, bank.terms[bank.terms.length - 1])
      : null;
    const requirements = status.requirements
      .map(requirement => ({ ...requirement, shortLabel: bankRequirementLabel(requirement) }))
      .filter(requirement => requirement.shortLabel);
    return `
      <div class="bank-card ${status.eligible ? '' : 'is-locked'}">
        <div class="bank-card__media" style="--bank-color:${bank.color};--bank-accent:${bank.accent}">
          <img src="${bank.image}" alt="${esc(bank.name)}" loading="lazy" decoding="async">
          <span class="bank-card__badge">${(bank.rate * 100).toFixed(1)} % / mois</span>
        </div>
        <div class="bank-card__body">
          <p class="text-[13px] font-semibold text-slate-900">${bank.name}</p>
          <p class="text-[10px] text-slate-600 mt-1 leading-relaxed">${bank.description}</p>
          <dl class="mt-2">
            <div class="kv"><dt>Disponible</dt><dd>${status.eligible ? formatMoney(status.capacity) : '—'}</dd></div>
            <div class="kv"><dt>Plafond</dt><dd>${formatMoney(bank.max)}</dd></div>
            <div class="kv"><dt>Durées</dt><dd>${bank.terms.join(' / ')} jours</dd></div>
            <div class="kv"><dt>Apport</dt><dd>${Math.round((bank.apportRatio || 0) * 100)} %</dd></div>
            ${sample ? `<div class="kv"><dt>Mensualité max.</dt><dd>${formatMoney(sample.daily)} /jour</dd></div>` : ''}
          </dl>
          <div class="bank-card__reqs">
            ${requirements.map(requirement => `<span class="bank-req ${requirement.ok ? 'is-ok' : 'is-missing'}">${icon(requirement.ok ? 'check' : 'x', 'w-2.5 h-2.5')} ${requirement.shortLabel}</span>`).join('')}
          </div>
          ${!status.eligible ? `<p class="bank-card__reason">${esc(status.reason)}</p>` : ''}
          <button type="button" data-action="bank-open" data-bank="${bank.id}" class="btn-light w-full mt-3" ${status.eligible ? '' : 'disabled'}>
            ${status.eligible ? 'Demander ce prêt' : 'Conditions non remplies'}
          </button>
        </div>
      </div>`;
  }).join('');
}

export function renderBank() {
  const current = document.getElementById('bank-current');
  if (current) current.innerHTML = loanPanel();
  const list = document.getElementById('bank-list');
  if (list) list.innerHTML = bankCards();
  renderBankSimulator();
}

export function renderBankSimulator() {
  const label = document.getElementById('bank-sim-amount-label');
  const out = document.getElementById('bank-sim-out');
  const amountEl = document.getElementById('bank-sim-amount');
  const termEl = document.getElementById('bank-sim-term');
  if (!out || !amountEl || !termEl) return;
  const firstStatus = bankStatus(BANKS[0]);
  const fallbackAmount = Math.min(firstStatus.capacity, 50000);
  const amount = Number(amountEl.value) || fallbackAmount;
  const term = Number(termEl.value) || 90;
  const offer = quote(BANKS[0].id, amount, term);
  if (label) label.textContent = formatMoney(offer.principal);
  out.innerHTML = `
    <div class="grid grid-cols-2 gap-2 mt-3">
      <div class="rounded-xl bg-slate-50 px-3 py-2">
        <p class="stat-label">Mensualité</p>
        <p class="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">${formatMoney(offer.daily)}<span class="text-[9px]"> /jour</span></p>
      </div>
      <div class="rounded-xl bg-slate-50 px-3 py-2">
        <p class="stat-label">Coût total</p>
        <p class="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">${formatMoney(offer.total)}</p>
      </div>
    </div>`;
}

/* ────────────────────────── Statistiques ────────────────────────── */

function dailySeries(days = 7) {
  const today = Math.floor(S.gameMinutes / 1440);
  const series = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = today - offset;
    const from = day * 1440;
    const to = from + 1440;
    let revenue = 0;
    let cost = 0;
    (S.transactions || []).forEach(tx => {
      /* Les crédits boutique et les bonus d'objectifs ne sont pas du fret. */
      if (tx.kind === 'shop' || tx.kind === 'bonus') return;
      if (tx.at >= from && tx.at < to) {
        if (tx.amount > 0) revenue += tx.amount;
        else cost -= tx.amount;
      }
    });
    series.push({ day, label: dayLabel(from), revenue, cost });
  }
  return series;
}

function topProducts() {
  const map = new Map();
  (S.history || []).forEach(entry => {
    const key = entry.productName || entry.cargoLabel || 'Fret';
    const row = map.get(key) || { name: key, count: 0, net: 0 };
    row.count += 1;
    row.net += Number(entry.net) || 0;
    map.set(key, row);
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 6);
}

function topRoutes() {
  const map = new Map();
  (S.history || []).forEach(entry => {
    const key = `${entry.fromName} → ${entry.toName}`;
    const row = map.get(key) || { name: key, count: 0 };
    row.count += 1;
    map.set(key, row);
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 5);
}

export function renderStats() {
  const kpis = document.getElementById('stats-kpis');
  const totals = S.totals || {};
  const balance = (totals.revenue || 0) - (totals.cost || 0);
  const deliveries = totals.missions || 0;
  const tax = incomeTaxSummary();
  if (kpis) {
    kpis.innerHTML = [
      ['Trésorerie', formatMoney(S.money), 'text-slate-900'],
      ['Revenus', formatMoney(totals.revenue), 'text-emerald-700'],
      ['Coûts', formatMoney(totals.cost), 'text-rose-700'],
      ['Bénéfice net', formatSignedMoney(balance), balance >= 0 ? 'text-emerald-700' : 'text-rose-700'],
      ['Livraisons', String(deliveries), 'text-slate-900'],
      ['Distance', formatKm(totals.km), 'text-slate-900'],
      ['Gain moyen', deliveries ? formatMoney(Math.round((totals.revenue || 0) / deliveries)) : '—', 'text-slate-900'],
      ['Distance moyenne', deliveries ? formatKm(Math.round((totals.km || 0) / deliveries)) : '—', 'text-slate-900'],
      ['Impôt payé', formatMoney(tax.paidTotal), 'text-rose-700'],
      ['Impôt estimé', formatMoney(tax.estimated), 'text-amber-700']
    ].map(([label, value, tone]) => `
      <div class="stat-tile">
        <p class="stat-label">${label}</p>
        <p class="stat-value ${tone}">${value}</p>
      </div>`).join('');
  }

  const chart = document.getElementById('stats-days');
  if (chart) {
    const series = dailySeries(7);
    const max = Math.max(1, ...series.flatMap(day => [day.revenue, day.cost]));
    chart.innerHTML = series.map(day => `
      <div class="day-col" title="${formatGameDate(day.day * 1440)}">
        <div class="day-bars">
          <span class="day-bar day-bar--in" style="height:${Math.max(2, Math.round((day.revenue / max) * 100))}%"></span>
          <span class="day-bar day-bar--out" style="height:${Math.max(2, Math.round((day.cost / max) * 100))}%"></span>
        </div>
        <span class="day-label">${day.label}</span>
      </div>`).join('');
  }

  const products = document.getElementById('stats-products');
  if (products) {
    const rows = topProducts();
    products.innerHTML = rows.length ? rows.map(row => `
      <div class="tx-row">
        <div class="tx-ico pos">${icon('package', 'w-3.5 h-3.5')}</div>
        <div class="tx-main">
          <p class="tx-label">${esc(row.name)}</p>
          <p class="tx-date">${row.count} livraison${row.count > 1 ? 's' : ''}</p>
        </div>
        <p class="tx-amount ${row.net >= 0 ? 'pos' : 'neg'}">${formatSignedMoney(row.net)}</p>
      </div>`).join('') : emptyState('package', 'Aucune livraison terminée pour le moment.');
  }

  const routes = document.getElementById('stats-routes');
  if (routes) {
    const rows = topRoutes();
    routes.innerHTML = rows.length ? rows.map(row => `
      <div class="tx-row">
        <div class="tx-ico pos">${icon('route', 'w-3.5 h-3.5')}</div>
        <div class="tx-main"><p class="tx-label">${esc(row.name)}</p><p class="tx-date">${row.count} trajet${row.count > 1 ? 's' : ''}</p></div>
      </div>`).join('') : emptyState('route', 'Vos trajets apparaîtront ici.');
  }
}

/* ────────────────────────── Objectifs ────────────────────────── */

export function renderObjectivesPage() {
  const summary = objectivesSummary();
  const head = document.getElementById('objectives-summary');
  if (head) {
    const rewardLine = summary.claimable
      ? `${summary.claimable} récompense${summary.claimable > 1 ? 's' : ''} à réclamer · ${formatMoney(summary.moneyAvailable)}${summary.coinsAvailable > 0 ? ` + ${formatCoins(summary.coinsAvailable)}` : ''}`
      : summary.next
        ? `Prochain : ${esc(summary.next.label)}`
        : 'Tous les objectifs sont atteints.';
    head.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-[13px] font-semibold text-slate-900">${summary.done} objectif${summary.done > 1 ? 's' : ''} atteint${summary.done > 1 ? 's' : ''} sur ${summary.total}</p>
          <p class="text-[11px] ${summary.claimable ? 'text-emerald-700 font-semibold' : 'text-slate-500'} mt-0.5">${rewardLine}</p>
        </div>
        <div class="flex items-center gap-2">
          ${summary.claimable > 1 ? `<button type="button" class="objective-claim objective-claim--all" data-action="objective-claim-all">${icon('gift', 'w-3 h-3')} Tout réclamer</button>` : ''}
          <span class="chip chip--green">${summary.percent} %</span>
        </div>
      </div>
      <div class="gauge gauge--green mt-3"><span style="width:${summary.percent}%"></span></div>`;
  }

  const list = document.getElementById('objectives-list');
  if (!list) return;
  const groups = new Map();
  objectives().forEach(item => {
    if (!groups.has(item.section)) groups.set(item.section, []);
    groups.get(item.section).push(item);
  });
  list.innerHTML = Array.from(groups.entries()).map(([section, items]) => `
    <div class="panel mb-4">
      <div class="panel-head"><p class="panel-title">${section}</p><p class="panel-sub">${items.filter(i => i.done).length}/${items.length}</p></div>
      <div class="p-4 space-y-2">
        ${items.map(item => `
          <div class="objective-row ${item.done ? 'is-done' : ''} ${item.claimed ? 'is-claimed' : ''}">
            <span class="objective-ico tone-${item.tone}">${icon(item.claimed ? 'check' : item.icon, 'w-4 h-4')}</span>
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline justify-between gap-2">
                <p class="text-[11.5px] font-semibold text-slate-900 truncate">${esc(item.label)}</p>
                <p class="text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">${item.valueLabel} / ${item.goalLabel}</p>
              </div>
              <p class="text-[10px] text-slate-500">${esc(item.desc)}</p>
              <div class="gauge mt-1.5"><span style="width:${item.percent}%"></span></div>
              <div class="objective-rewards">
                ${item.reward.money > 0 ? `<span class="objective-reward">${formatMoney(item.reward.money)}</span>` : ''}
                ${item.reward.coins > 0 ? `<span class="objective-reward objective-reward--coins">${formatCoins(item.reward.coins)}</span>` : ''}
                ${(item.rewardVehicles || []).map(vehicle => `
                  <span class="objective-vehicle">
                    ${photoOf({ modelId: vehicle.id })
                      ? `<img src="${photoOf({ modelId: vehicle.id })}" alt="" width="52" height="34" loading="lazy" decoding="async">`
                      : icon('truck', 'w-4 h-4')}
                    <span class="objective-vehicle__text"><b>${esc(vehicle.label)}</b><small>${vehicle.kind === 'trailer' ? 'Remorque gagnée' : 'Camion gagné'}</small></span>
                  </span>`).join('')}
                ${item.claimable
                  ? `<button type="button" class="objective-claim" data-action="objective-claim" data-id="${item.id}">${icon('gift', 'w-3 h-3')} Réclamer</button>`
                  : item.claimed
                    ? `<span class="objective-claimed">${icon('check', 'w-3 h-3')} Réclamé</span>`
                    : ''}
              </div>
            </div>
          </div>`).join('')}
      </div>
    </div>`).join('');
}

/* ────────────────────────── Compte ────────────────────────── */

export function renderAccount() {
  const profile = document.getElementById('account-profile');
  const info = company();
  const homeCity = info.continent && info.homeCity
    ? citiesOf(info.continent).find(city => city.name === info.homeCity)
    : null;
  const initials = String(info.owner || 'Vous').split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase();
  if (profile) {
    profile.innerHTML = `
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-full bg-slate-900 text-white grid place-items-center text-[14px] font-semibold">${initials}</div>
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 truncate">${esc(info.owner || 'Vous')}</p>
          <p class="text-[11px] text-slate-500 truncate">${esc(info.name || 'Entreprise')}</p>
        </div>
        <span class="chip chip--blue">Invité</span>
      </div>
      <dl class="mt-4">
        <div class="kv"><dt>Dépôt</dt><dd class="inline-flex items-center gap-1.5">${homeCity ? flagOf(homeCity.country) : ''}${esc(info.homeCity || '—')}</dd></div>
        <div class="kv"><dt>Emplacement</dt><dd>Partie ${S.activeSaveSlot || 1}</dd></div>
        <div class="kv"><dt>Mode</dt><dd>Réaliste · 1 h = 1 h</dd></div>
        <div class="kv"><dt>Entreprise fondée le</dt><dd>${formatGameDate(info.foundedAt || 0)}</dd></div>
      </dl>
      <p class="text-[9px] text-slate-400 mt-3 leading-relaxed">Le classement mondial se trouve dans « Plus → Classement ». Votre progression reste enregistrée sur cet appareil.</p>`;
  }

  const stats = document.getElementById('account-stats');
  if (stats) {
    stats.innerHTML = [
      ['Véhicules', String((S.fleet || []).length)],
      ['Livraisons', String(S.totals.missions || 0)],
      ['Distance', formatKm(S.totals.km || 0)],
      ['Revenus', formatMoney(S.totals.revenue || 0)]
    ].map(([label, value]) => `
      <div class="stat-tile"><p class="stat-label">${label}</p><p class="stat-value text-slate-900">${value}</p></div>`).join('');
  }

  const purchases = document.getElementById('account-purchases');
  if (purchases) {
    const rows = (S.transactions || []).filter(tx => tx.amount < 0).slice(0, 8);
    purchases.innerHTML = rows.length ? rows.map(tx => `
      <div class="tx-row">
        <div class="tx-ico neg">${icon(tx.icon || 'arrow-up-right', 'w-3.5 h-3.5')}</div>
        <div class="tx-main">
          <p class="tx-label">${esc(tx.label)}</p>
          <p class="tx-date">${formatGameDateCompact(tx.at)} · ${formatGameTime(tx.at)}</p>
        </div>
        <p class="tx-amount neg">${formatSignedMoney(tx.amount)}</p>
      </div>`).join('') : emptyState('receipt', 'Aucun achat pour le moment.');
  }
}

/* ────────────────────────── Classement ────────────────────────── */

const RIVALS = [
  { name: 'Transports Marne', country: 'France', base: 4500 },
  { name: 'Rhein Cargo', country: 'Allemagne', base: 3200 },
  { name: 'Iberia Logística', country: 'Espagne', base: 2400 },
  { name: 'NordFret', country: 'Belgique', base: 1800 },
  { name: 'Alpen Transport', country: 'Autriche', base: 1300 },
  { name: 'Adriatic Haul', country: 'Italie', base: 900 },
  { name: 'Baltic Road', country: 'Pologne', base: 650 },
  { name: 'Atlântico Cargas', country: 'Portugal', base: 450 },
  { name: 'Delta Trans', country: 'Pays-Bas', base: 250 },
  { name: 'Carpathia Freight', country: 'Roumanie', base: 120 }
];

export function companyScore() {
  return rankingPoints(S);
}

function seasonRemaining(ms) {
  const minutes = Math.max(0, Math.ceil(Number(ms) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days} j ${hours} h`;
  if (hours > 0) return `${hours} h`;
  return `${Math.max(1, minutes)} min`;
}

function seasonEndLabel(endsAt) {
  const value = Number(endsAt);
  if (!Number.isFinite(value)) return '—';
  return new Date(value).toLocaleString('fr-FR', {
    weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

function rankingCountryFlag(country, height = 10) {
  const value = String(country || '').trim();
  const code = /^[a-z]{2}$/i.test(value) ? value.toUpperCase() : countryCodeFromName(value);
  return code ? countryFlagSVG(code, height) : '';
}

function rankingTabs(active) {
  return `<div class="ranking-tabs">
    <button type="button" class="ranking-tab ${active === 'online' ? 'is-active' : ''}" data-action="ranking-tab" data-tab="online">${icon('globe-2', 'w-3.5 h-3.5')} Mondial</button>
    <button type="button" class="ranking-tab ${active === 'local' ? 'is-active' : ''}" data-action="ranking-tab" data-tab="local">${icon('building-2', 'w-3.5 h-3.5')} Local</button>
  </div>`;
}

function onlineSetup(url, enabled) {
  return `<div class="ranking-setup">
    <p class="ranking-setup__title">${icon('server', 'w-3.5 h-3.5')} Serveur du classement</p>
    <p class="ranking-setup__hint">Collez l’adresse du serveur pour voir les autres joueurs. Sans serveur, le classement local reste disponible.</p>
    <div class="ranking-setup__row">
      <input id="ranking-server-url" class="ranking-input" type="url" inputmode="url" value="${esc(url)}" placeholder="https://mon-serveur/api/leaderboard" autocomplete="off" spellcheck="false">
      <button type="button" class="ranking-save" data-action="ranking-save-server">Enregistrer</button>
    </div>
    ${url ? (enabled
      ? `<div class="ranking-setup__row ranking-setup__row--status">
          <p class="ranking-status">${icon('wifi', 'w-3.5 h-3.5')} En ligne · vos points sont publiés</p>
          <button type="button" class="ranking-leave" data-action="ranking-leave">Ne plus participer</button>
        </div>`
      : `<div class="ranking-setup__row ranking-setup__row--status">
          <p class="ranking-status">${icon('lock', 'w-3.5 h-3.5')} Participation désactivée</p>
          <button type="button" class="ranking-join" data-action="ranking-join">Participer</button>
        </div>`) : ''}
    <p class="ranking-privacy">En participant, votre nom de joueur, votre entreprise, votre pays et vos points sont visibles par les autres joueurs.</p>
  </div>`;
}

function podiumCard(row, online, meId) {
  const rank = Math.max(1, Math.min(3, Number(row.rank) || 1));
  const meta = {
    1: { tone: 'gold', icon: 'crown', label: '1er' },
    2: { tone: 'silver', icon: 'medal', label: '2e' },
    3: { tone: 'bronze', icon: 'medal', label: '3e' }
  }[rank];
  const isMe = online
    ? row.playerId && row.playerId === meId
    : row.mine === true;
  const name = online ? (row.company || row.name || 'Entreprise') : (row.name || 'Entreprise');
  const player = online ? (row.name || 'Joueur') : (row.country || 'Classement local');
  const flag = online ? rankingCountryFlag(row.country, 10) : flagOf(row.country, 10);
  const points = online ? row.points : row.score;
  const detail = online
    ? `${formatNumber(row.deliveries)} livraisons · ${formatKm(row.km)}`
    : 'Podium local';
  return `<div class="podium-card podium-card--${meta.tone} ${isMe ? 'is-me' : ''}">
    <span class="podium-medal">${icon(meta.icon, 'w-4 h-4')}</span>
    <p class="podium-rank">${meta.label}</p>
    <p class="podium-company" title="${esc(name)}">${esc(name)}</p>
    <p class="podium-player">${flag}<span class="truncate">${esc(player)}</span></p>
    <p class="podium-points">${formatNumber(points)} pts</p>
    <span class="podium-prize">${online ? 'Camion' : detail}</span>
  </div>`;
}

function rankingPodium(rows, online, meId) {
  const top = (rows || []).slice(0, 3);
  if (!top.length) return '';
  const order = top.length >= 3
    ? [top[1], top[0], top[2]]
    : top.length === 2 ? [top[1], top[0]] : [top[0]];
  return `<div class="ranking-podium">${order.map(row => podiumCard(row, online, meId)).join('')}</div>`;
}

function rankingRow(row, online, meId, myRank = 0) {
  const isMe = online
    ? row.playerId && row.playerId === meId
    : row.mine === true;
  const name = online ? (row.company || row.name || 'Entreprise') : (row.name || 'Entreprise');
  const player = online ? (row.name || 'Joueur') : (row.country || 'Classement local');
  const flag = online ? rankingCountryFlag(row.country, 10) : flagOf(row.country, 10);
  const points = online ? row.points : row.score;
  return `<div class="rank-row ${isMe ? 'is-mine' : ''}">
    <span class="rank-pos">${row.rank}</span>
    <div class="min-w-0 flex-1">
      <p class="text-[11.5px] font-semibold text-slate-900 truncate">${esc(name)}</p>
      <p class="text-[9.5px] text-slate-500 inline-flex items-center gap-1.5">${flag}<span>${esc(player)}</span>${online ? `<span>·</span><span>${formatNumber(row.deliveries)} livraisons</span><span>·</span><span>${formatKm(row.km)}</span>` : ''}</p>
    </div>
    <div class="text-right shrink-0">
      <p class="text-[11px] font-semibold text-slate-700 tabular-nums">${formatNumber(points)} pts</p>
      <p class="text-[8px] text-slate-400">${online ? (row.rank <= 10 ? 'pièces' : row.rank <= 20 ? 'argent' : 'classé') : (row.rank === myRank ? 'votre rang' : 'classement local')}</p>
    </div>
  </div>`;
}

function renderLocalRanking(rows, myRank) {
  const list = document.getElementById('ranking-list');
  if (!list) return;
  const ranked = rows.map((row, index) => ({ ...row, rank: index + 1 }));
  const podium = rankingPodium(ranked, false, '');
  const rest = ranked.slice(3).map(row => rankingRow(row, false, '', myRank)).join('');
  list.innerHTML = podium + rest;
}

function renderOnlineRanking(data) {
  const list = document.getElementById('ranking-list');
  if (!list) return;
  const entries = Array.isArray(data.entries) ? data.entries : [];
  if (!entries.length) {
    list.innerHTML = `<div class="empty-state">${icon('trophy', 'w-6 h-6 mx-auto mb-2')}Aucun joueur classé pour cette saison.<br>Soyez le premier à publier vos points.</div>`;
    return;
  }
  const meId = data.me && data.me.playerId ? data.me.playerId : '';
  const podium = rankingPodium(entries, true, meId);
  const rest = entries.slice(3).map(row => rankingRow(row, true, meId)).join('');
  list.innerHTML = podium + rest;
}

export function renderRanking() {
  const list = document.getElementById('ranking-list');
  if (!list) return;
  const tab = S.rankingTab === 'local' ? 'local' : 'online';
  S.rankingTab = tab;
  const points = rankingPoints(S);
  const url = serverUrl();
  const enabled = onlineEnabled();
  const data = S.rankingOnlineData || null;
  const loading = S.rankingOnlineLoading === true;
  const error = S.rankingOnlineError || '';
  const online = tab === 'online';

  const localRows = RIVALS.map(rival => ({ ...rival, mine: false, score: rival.base }))
    .concat([{ name: S.company ? S.company.name : 'Votre entreprise', country: 'Votre compagnie', mine: true, score: points }])
    .sort((a, b) => b.score - a.score);
  const myLocalRank = localRows.findIndex(row => row.mine) + 1;
  const me = data && data.me ? data.me : null;
  const season = data && data.season ? data.season : null;
  const displayPoints = online && me ? Number(me.points) || 0 : points;

  const head = document.getElementById('ranking-summary');
  if (head) {
    const title = online
      ? (me ? `Vous êtes ${me.rank}<sup>e</sup> sur ${data.total}` : loading ? 'Connexion au classement…' : 'Classement mondial')
      : `Vous êtes ${myLocalRank}<sup>e</sup> sur ${localRows.length}`;
    const subtitle = online
      ? (season ? `Saison ${season.id} · ${formatSeasonRemaining(season)}` : 'Points gagnés en accumulant les trajets')
      : 'Classement local · points de carrière';
    head.innerHTML = `
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-[13px] font-semibold text-slate-900">${title}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">${subtitle}</p>
        </div>
        <span class="chip chip--amber">${formatNumber(displayPoints)} pts</span>
      </div>
      <div class="ranking-points-note">${icon('route', 'w-3.5 h-3.5')} 3 points par livraison terminée</div>
      ${rankingTabs(tab)}
      ${online ? onlineSetup(url, enabled) : ''}
      ${online && season ? `<div class="ranking-season">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="ranking-season__title">${icon('trophy', 'w-3.5 h-3.5')} Saison ${season.id} · ${season.days} jours</p>
          <p class="ranking-season__time">${icon('clock', 'w-3 h-3')} fin le ${seasonEndLabel(season.endsAt)} · ${seasonRemaining(season.endsInMs)} · ${formatNumber(season.participants)} participants</p>
        </div>
        <p class="ranking-season__rewards">Top 1–3 : <b>camion</b> · Top 4–10 : <b>pièces</b> · Top 11–20 : <b>argent</b></p>
        <p class="ranking-season__rewards">Les points de saison repartent à zéro à chaque nouvelle saison.</p>
        <p class="ranking-season__rewards">1er : Stetson King · 2e : Stetson Titan · 3e : Stetson Ranger · 4e–10e : 32 à 14 pièces · 11e–20e : 20 000 à 2 000 €</p>
        ${data.lastSeason ? `<p class="ranking-season__last">Dernière saison : ${esc(data.lastSeason.top && data.lastSeason.top[0] ? (data.lastSeason.top[0].company || data.lastSeason.top[0].name) : '—')} champion${data.lastSeason.top && data.lastSeason.top[0] && data.lastSeason.top[0].points ? ` · ${formatNumber(data.lastSeason.top[0].points)} pts` : ''}</p>` : ''}
      </div>` : ''}`;
  }

  if (!online) {
    renderLocalRanking(localRows, myLocalRank);
    return;
  }
  if (!url) {
    list.innerHTML = `<div class="empty-state">${icon('server', 'w-6 h-6 mx-auto mb-2')}Configurez un serveur pour afficher le classement mondial.<br>Le classement local reste disponible dans l’onglet Local.</div>`;
    return;
  }
  if (!enabled) {
    list.innerHTML = `<div class="empty-state">${icon('lock', 'w-6 h-6 mx-auto mb-2')}Activez « Participer » pour voir et publier votre classement mondial.</div>`;
    return;
  }
  if (loading) {
    list.innerHTML = `<div class="empty-state">${icon('refresh-cw', 'w-5 h-5 mx-auto mb-2 animate-spin')}Connexion au classement mondial…</div>`;
    return;
  }
  if (error) {
    list.innerHTML = `<div class="empty-state">${icon('wifi-off', 'w-6 h-6 mx-auto mb-2')}${esc(error)}<br><button type="button" class="ranking-retry" data-action="ranking-refresh">Réessayer</button></div>`;
    return;
  }
  if (data) {
    renderOnlineRanking(data);
    if (!S.rankingOnlineFetchedAt || Date.now() - S.rankingOnlineFetchedAt > 60000) {
      refreshRankingOnline(false);
    }
    return;
  }
  list.innerHTML = `<div class="empty-state">${icon('refresh-cw', 'w-5 h-5 mx-auto mb-2 animate-spin')}Préparation du classement…</div>`;
  if (!S.rankingOnlineLoading) refreshRankingOnline(false);
}

/* Rafraîchit le classement sans bloquer l'interface. */
export function refreshRankingOnline(force = false) {
  if (!serverUrl() || !onlineEnabled()) return Promise.resolve({ ok: false });
  if (S.rankingOnlineLoading) return Promise.resolve({ ok: false });
  const identity = S.playerId || '';
  S.rankingOnlineLoading = true;
  S.rankingOnlineError = '';
  renderRanking();
  return refreshOnlineRanking(force).then(result => {
    S.rankingOnlineLoading = false;
    if ((S.playerId || '') !== identity) {
      /* La partie a changé pendant la requête : on ignore cette réponse. */
      S.rankingOnlineFetchedAt = 0;
      renderRanking();
      return result;
    }
    if (result.ok) {
      S.rankingOnlineData = result.data;
      S.rankingOnlineFetchedAt = Date.now();
    } else {
      S.rankingOnlineError = result.reason || 'Classement indisponible.';
    }
    renderRanking();
    return result;
  }).catch(() => {
    S.rankingOnlineLoading = false;
    S.rankingOnlineError = 'Classement indisponible.';
    renderRanking();
    return { ok: false };
  });
}

function formatSeasonRemaining(season) {
  return seasonRemaining(season && season.endsInMs);
}

/* ────────────────────────── Boutique ────────────────────────── */

/* Boutique : offres premium. */

/* Deux packs premium. Les modèles correspondent aux visuels fournis par
   le propriétaire du projet. */
export const URBAN_PACK = {
  id: 'fleet-urban',
  label: 'Pack Flotte Urbaine',
  kicker: 'Pack d’entrée',
  subtitle: '9 utilitaires pour les tournées et la livraison urbaine.',
  price: 5.99,
  priceLabel: '5,99 €',
  flag: 'urbanPackPurchased',
  flagAt: 'urbanPackPurchasedAt',
  vehicles: [
    { modelId: 'auvray-c35', name: 'Auvray C35', label: 'Camionnette', price: 42000, image: 'assets/packs/auvray-c35.png' },
    { modelId: 'steinbach-sbase', name: 'Steinbach S-Base', label: 'Fourgon', price: 36000, image: 'assets/packs/steinbach-sbase.png' },
    { modelId: 'steinbach-svolt', name: 'Steinbach S-Volt', label: 'Fourgon électrique', price: 68000, image: 'assets/packs/steinbach-svolt.png' },
    { modelId: 'colossus-c250', name: 'Colossus C-250', label: 'Fourgon', price: 40000, image: 'assets/packs/colossus-c250.png' },
    { modelId: 'baxter-volt', name: 'Baxter Volt', label: 'Camionnette électrique', price: 55000, image: 'assets/packs/baxter-volt.png' },
    { modelId: 'colossus-c400', name: 'Colossus C-400', label: 'Fourgon', price: 60000, image: 'assets/packs/colossus-c400.png' },
    { modelId: 'auvray-e10', name: 'Auvray E-10', label: 'Camionnette électrique', price: 45000, image: 'assets/packs/auvray-e10.png' },
    { modelId: 'lyonel-l3', name: 'Lyonel L3', label: 'Fourgon', price: 46000, image: 'assets/packs/lyonel-l3.png' },
    { modelId: 'steinbach-spro', name: 'Steinbach S-Pro', label: 'Fourgon', price: 54000, image: 'assets/packs/steinbach-spro.png' }
  ]
};

export const ESSENTIAL_PACK = {
  id: 'fleet-essential',
  label: 'Pack Flotte Essentiel',
  kicker: 'Nouveau pack',
  subtitle: '8 véhicules modernes pour lancer votre flotte.',
  price: 11.99,
  priceLabel: '11,99 €',
  flag: 'essentialPackPurchased',
  flagAt: 'essentialPackPurchasedAt',
  vehicles: [
    { modelId: 'baxter-volt', name: 'Baxter Volt', label: 'Camionnette électrique', price: 55000, image: 'assets/packs/baxter-volt.png' },
    { modelId: 'colossus-c400', name: 'Colossus C-400', label: 'Fourgon', price: 60000, image: 'assets/packs/colossus-c400.png' },
    { modelId: 'nordvik-emax', name: 'Nordvik E-Max', label: 'Tracteur routier électrique', price: 180000, image: 'assets/packs/nordvik-emax.png' },
    { modelId: 'berg-glacier', name: 'Berg Glacier', label: 'Benne', price: 168000, image: 'assets/packs/berg-glacier.png' },
    { modelId: 'pampa-b30', name: 'Pampa B-30', label: 'Bétaillère', price: 145000, image: 'assets/packs/pampa-b30.png' },
    { modelId: 'pampa-c25', name: 'Pampa C-25', label: 'Citerne', price: 135000, image: 'assets/packs/pampa-c25.png' },
    { modelId: 'aerotrail-aev', name: 'AeroTrail A-EV', label: 'Remorque frigorifique électrique', price: 35000, image: 'assets/packs/aerotrail-aev.png' },
    { modelId: 'tropic-t18', name: 'Tropic T-18', label: 'Camion frigorifique', price: 125000, image: 'assets/packs/tropic-t18.png' }
  ]
};

export const HEAVY_PACK = {
  id: 'fleet-heavy',
  label: 'Pack Flotte Chantier & Froid',
  kicker: 'Nouveau pack',
  subtitle: '3 bennes et 4 frigorifiques pour les chantiers et la chaîne du froid.',
  price: 12.99,
  priceLabel: '12,99 €',
  flag: 'heavyPackPurchased',
  flagAt: 'heavyPackPurchasedAt',
  vehicles: [
    { modelId: 'kruger-k35', name: 'Kruger K35', label: 'Benne', price: 118000, image: 'assets/packs/kruger-k35.png' },
    { modelId: 'titano-t30', name: 'Titano T30', label: 'Benne', price: 155000, image: 'assets/packs/titano-t30.png' },
    { modelId: 'andes-a20', name: 'Andes A-20', label: 'Camion frigorifique', price: 140000, image: 'assets/packs/andes-a20.png' },
    { modelId: 'frigor-f25', name: 'Frigor F-25', label: 'Camion frigorifique', price: 130000, image: 'assets/packs/frigor-f25.png' },
    { modelId: 'nordfrost-nfvolt', name: 'Nordfrost NF-Volt', label: 'Camion frigorifique électrique', price: 250000, image: 'assets/packs/nordfrost-nfvolt.png' },
    { modelId: 'berg-glacier', name: 'Berg Glacier', label: 'Benne', price: 168000, image: 'assets/packs/berg-glacier.png' },
    { modelId: 'tropic-t18', name: 'Tropic T-18', label: 'Camion frigorifique', price: 125000, image: 'assets/packs/tropic-t18.png' }
  ]
};

export const PREMIUM_PACK = {
  id: 'fleet-premium',
  label: 'Pack Flotte Premium',
  kicker: 'Meilleur rapport',
  subtitle: '10 véhicules pour lancer ou compléter votre flotte.',
  price: 13.49,
  priceLabel: '13,49 €',
  flag: 'premiumPackPurchased',
  flagAt: 'premiumPackPurchasedAt',
  vehicles: [
    { modelId: 'meseta-b20', name: 'Meseta B-20', label: 'Bétaillère', price: 110000, image: 'assets/packs/meseta-b20.png' },
    { modelId: 'berg-glacier', name: 'Berg Glacier', label: 'Benne', price: 168000, image: 'assets/packs/berg-glacier.png' },
    { modelId: 'ironhaul-i30', name: 'IronHaul I-30', label: 'Remorque frigorifique', price: 28000, image: 'assets/packs/ironhaul-i30.png' },
    { modelId: 'kruger-k50', name: 'Kruger K50', label: 'Benne', price: 175000, image: 'assets/packs/kruger-k50.png' },
    { modelId: 'auvray-e10', name: 'Auvray E-10', label: 'Camionnette électrique', price: 45000, image: 'assets/packs/auvray-e10.png' },
    { modelId: 'lyonel-l3', name: 'Lyonel L3', label: 'Fourgon', price: 46000, image: 'assets/packs/lyonel-l3.png' },
    { modelId: 'stetson-king', name: 'Stetson King', label: 'Tracteur routier', price: 175000, image: 'assets/packs/stetson-king.png' },
    { modelId: 'steinbach-spro', name: 'Steinbach S-Pro', label: 'Fourgon', price: 54000, image: 'assets/packs/steinbach-spro.png' },
    { modelId: 'stetson-ranger', name: 'Stetson Ranger', label: 'Tracteur routier', price: 120000, image: 'assets/packs/stetson-ranger.png' },
    { modelId: 'tropic-tev', name: 'Tropic T-EV', label: 'Camion frigorifique électrique', price: 220000, image: 'assets/packs/tropic-tev.png' }
  ]
};

for (const pack of [URBAN_PACK, ESSENTIAL_PACK, HEAVY_PACK, PREMIUM_PACK]) {
  pack.totalValue = pack.vehicles.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
  for (const vehicle of pack.vehicles) {
    vehicle.thumb = vehicle.image.replace('assets/packs/', 'assets/packs/thumbs/');
  }
}

export const SHOP_PACKS = [URBAN_PACK, ESSENTIAL_PACK, HEAVY_PACK, PREMIUM_PACK];

export const SHOP_TABS = [
  { id: 'packs', label: 'Packs Flotte' },
  { id: 'cash', label: 'Trésorerie' },
  { id: 'coins', label: 'Pièces' },
  { id: 'bundles', label: 'Bundles' },
  { id: 'ultimate', label: 'Ultimes' }
];

/* 1 € réel = 50 000 € de base. Les offres plus grosses ont un bonus
   de volume, mais restent sous la valeur des packs Flotte. */
export const CASH_OFFERS = [
  { id: 'cash-1', price: 0.99, cash: 50000, label: 'Caisse de dépannage', bonus: '' },
  { id: 'cash-2', price: 1.99, cash: 105000, label: 'Coup de pouce', bonus: '+5 %' },
  { id: 'cash-3', price: 2.99, cash: 160000, label: 'Trésorerie solide', bonus: '+6 %' },
  { id: 'cash-4', price: 4.99, cash: 275000, label: 'Budget de flotte', bonus: '+9 %' },
  { id: 'cash-5', price: 9.99, cash: 575000, label: 'Capital de croissance', bonus: '+14 %' },
  { id: 'cash-6', price: 19.99, cash: 1200000, label: 'Trésorerie d’entreprise', bonus: '+19 %' },
  { id: 'cash-7', price: 49.99, cash: 3250000, label: 'Méga trésorerie', bonus: '+29 %' }
];

/* Les pièces servent à terminer un trajet instantanément :
   1 pièce par tranche de 25 km restants, maximum 100 par trajet. */
export const COIN_OFFERS = [
  { id: 'coin-1', price: 0.99, coins: 25, label: 'Poignée de pièces', bonus: '' },
  { id: 'coin-2', price: 1.99, coins: 52, label: 'Petit sac de pièces', bonus: '+5 %' },
  { id: 'coin-3', price: 2.99, coins: 80, label: 'Sac de pièces', bonus: '+6 %' },
  { id: 'coin-4', price: 4.99, coins: 137, label: 'Coffre de pièces', bonus: '+9 %' },
  { id: 'coin-5', price: 6.99, coins: 196, label: 'Réserve de pièces', bonus: '+11 %' },
  { id: 'coin-6', price: 9.99, coins: 285, label: 'Banque de pièces', bonus: '+13 %' },
  { id: 'coin-7', price: 14.99, coins: 435, label: 'Grande réserve', bonus: '+15 %' },
  { id: 'coin-8', price: 19.99, coins: 590, label: 'Coffre-fort', bonus: '+17 %' },
  { id: 'coin-9', price: 29.99, coins: 900, label: 'Trésor de flotte', bonus: '+19 %' },
  { id: 'coin-10', price: 49.99, coins: 1530, label: 'Trésor impérial', bonus: '+21 %' }
];

/* Bundles trésorerie + pièces : environ 55 à 72 k€ de valeur par euro. */
export const COMBO_OFFERS = [
  { id: 'bundle-1', price: 1.99, cash: 85000, coins: 15, label: 'Duo découverte', bonus: '' },
  { id: 'bundle-2', price: 2.99, cash: 120000, coins: 25, label: 'Duo starter', bonus: '+5 %' },
  { id: 'bundle-3', price: 4.99, cash: 220000, coins: 45, label: 'Duo équilibre', bonus: '+10 %' },
  { id: 'bundle-4', price: 6.99, cash: 320000, coins: 70, label: 'Duo croissance', bonus: '+15 %' },
  { id: 'bundle-5', price: 9.99, cash: 480000, coins: 105, label: 'Duo flotte', bonus: '+20 %' },
  { id: 'bundle-6', price: 14.99, cash: 800000, coins: 125, label: 'Duo entreprise', bonus: '+22 %' },
  { id: 'bundle-7', price: 19.99, cash: 1120000, coins: 150, label: 'Duo expansion', bonus: '+24 %' },
  { id: 'bundle-8', price: 29.99, cash: 1750000, coins: 200, label: 'Duo réseau', bonus: '+26 %' },
  { id: 'bundle-9', price: 49.99, cash: 3000000, coins: 300, label: 'Duo industriel', bonus: '+28 %' },
  { id: 'bundle-10', price: 99.99, cash: 6000000, coins: 600, label: 'Duo empire', bonus: '+30 %' }
];

/* Offres répétables : pack Flotte + trésorerie + pièces. */
export const ULTIMATE_OFFERS = [
  { id: 'ultimate-urban', price: 7.99, packIds: ['fleet-urban'], cash: 150000, coins: 30, label: 'Urbaine Ultime' },
  { id: 'ultimate-essential', price: 14.99, packIds: ['fleet-essential'], cash: 300000, coins: 60, label: 'Essentiel Ultime' },
  { id: 'ultimate-heavy', price: 16.99, packIds: ['fleet-heavy'], cash: 350000, coins: 80, label: 'Chantier Ultime' },
  { id: 'ultimate-premium', price: 18.99, packIds: ['fleet-premium'], cash: 500000, coins: 100, label: 'Premium Ultime' },
  { id: 'ultimate-mega', price: 49.99, packIds: ['fleet-urban', 'fleet-essential', 'fleet-heavy', 'fleet-premium'], cash: 1000000, coins: 250, label: 'Méga Flotte Ultime' }
];

function shopPrice(value) {
  return `${(Number(value) || 0).toFixed(2).replace('.', ',')} €`;
}

export function findShopOffer(kind, id) {
  const lists = {
    cash: CASH_OFFERS,
    coins: COIN_OFFERS,
    bundles: COMBO_OFFERS,
    ultimate: ULTIMATE_OFFERS
  };
  return (lists[kind] || []).find(offer => offer.id === id) || null;
}

function packHero(pack) {
  return `
    <div class="shop-premium-hero">
      <div class="shop-premium-copy">
        <span class="shop-premium-kicker">${esc(pack.kicker)}</span>
        <h2 class="shop-premium-title">${esc(pack.label)}</h2>
        <p class="shop-premium-sub">${esc(pack.subtitle)}</p>
        <div class="shop-premium-badges">
          <span class="shop-premium-badge">${pack.vehicles.length} véhicules</span>
          <span class="shop-premium-badge">Valeur ${formatMoney(pack.totalValue)}</span>
          <span class="shop-premium-badge">Achat répétable</span>
        </div>
        <div class="shop-premium-price-row">
          <div>
            <p class="shop-premium-price">${pack.priceLabel}</p>
          </div>
          <button type="button" class="shop-premium-cta" data-action="shop-pack-open" data-pack="${pack.id}">Voir le pack</button>
        </div>
      </div>
      <div class="shop-premium-gallery shop-premium-gallery--${pack.vehicles.length}">
        ${pack.vehicles.map(vehicle => `
          <div class="shop-premium-thumb" title="${esc(vehicle.name)} · ${esc(vehicle.label)}">
            <img src="${vehicle.thumb}" alt="" decoding="async">
            <span>${esc(vehicle.name)}</span>
          </div>`).join('')}
      </div>
    </div>`;
}

export function packModalBody(pack) {
  const city = (S.company && S.company.homeCity) || 'votre dépôt';
  const count = pack.vehicles.length;
  return `
    <div class="premium-pack-summary">
      <div class="min-w-0">
        <p class="premium-pack-kicker">${esc(pack.label)}</p>
        <p class="premium-pack-lead">${count} véhicules · valeur en jeu ${formatMoney(pack.totalValue)}</p>
      </div>
      <p class="premium-pack-price">${pack.priceLabel}</p>
    </div>
    <div class="premium-pack-grid">
      ${pack.vehicles.map(vehicle => `
        <div class="premium-pack-item">
          <span class="premium-pack-thumb"><img src="${vehicle.image}" alt="" decoding="async"></span>
          <span class="premium-pack-info">
            <b>${esc(vehicle.name)}</b>
            <span>${esc(vehicle.label)}</span>
            <em>${formatMoney(vehicle.price)}</em>
          </span>
        </div>`).join('')}
    </div>
    <p class="premium-pack-note">Les ${count} véhicules sont ajoutés à <b>${esc(city)}</b>. Les chauffeurs ne sont pas inclus : recrutez-les dans <b>Mail → Candidatures</b>.</p>
    <p class="premium-pack-note">Achat répétable · aucun abonnement.</p>
    <p class="premium-pack-note">Les modèles Premium en pièces du concessionnaire sont vendus séparément.</p>
  `;
}

function coinIcon(size = 12) {
  return `<svg class="b-coin-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><use href="#b-coin-symbol"></use></svg>`;
}

function renderShopTabs() {
  const active = SHOP_TABS.some(tab => tab.id === S.shopTab) ? S.shopTab : 'packs';
  return SHOP_TABS.map(tab => `
    <button type="button" class="shop-tab-btn ${tab.id === active ? 'is-active' : ''}" data-action="shop-tab" data-tab="${tab.id}">${tab.label}</button>`).join('');
}

function cashOfferCard(offer) {
  return `
    <div class="shop-offer-card">
      <div class="shop-offer-top">
        <span class="shop-offer-icon shop-offer-icon--cash">${icon('wallet', 'w-4 h-4')}</span>
        <span class="shop-offer-price">${shopPrice(offer.price)}</span>
      </div>
      <p class="shop-offer-title">${esc(offer.label)}</p>
      <p class="shop-offer-amount shop-offer-amount--cash">${formatMoney(offer.cash)}</p>
      <div class="shop-offer-foot">
        <span class="shop-offer-bonus">${offer.bonus ? esc(offer.bonus) : '&nbsp;'}</span>
        <button type="button" class="shop-offer-buy" data-action="shop-buy-offer" data-kind="cash" data-id="${offer.id}">Acheter</button>
      </div>
    </div>`;
}

function coinOfferCard(offer) {
  return `
    <div class="shop-offer-card">
      <div class="shop-offer-top">
        <span class="shop-offer-icon shop-offer-icon--coin">${coinIcon(16)}</span>
        <span class="shop-offer-price">${shopPrice(offer.price)}</span>
      </div>
      <p class="shop-offer-title">${esc(offer.label)}</p>
      <p class="shop-offer-amount shop-offer-amount--coin">${offer.coins.toLocaleString('fr-FR')} pièces</p>
      <div class="shop-offer-foot">
        <span class="shop-offer-bonus">${offer.bonus ? esc(offer.bonus) : '&nbsp;'}</span>
        <button type="button" class="shop-offer-buy" data-action="shop-buy-offer" data-kind="coins" data-id="${offer.id}">Acheter</button>
      </div>
    </div>`;
}

function comboOfferCard(offer) {
  return `
    <div class="shop-offer-card">
      <div class="shop-offer-top">
        <span class="shop-offer-icon shop-offer-icon--combo">${icon('layers', 'w-4 h-4')}</span>
        <span class="shop-offer-price">${shopPrice(offer.price)}</span>
      </div>
      <p class="shop-offer-title">${esc(offer.label)}</p>
      <div class="shop-offer-duo">
        <span>${icon('wallet', 'w-3.5 h-3.5')} ${formatMoney(offer.cash)}</span>
        <span>${coinIcon(14)} ${offer.coins.toLocaleString('fr-FR')} pièces</span>
      </div>
      <div class="shop-offer-foot">
        <span class="shop-offer-bonus">${offer.bonus ? esc(offer.bonus) : '&nbsp;'}</span>
        <button type="button" class="shop-offer-buy" data-action="shop-buy-offer" data-kind="bundles" data-id="${offer.id}">Acheter</button>
      </div>
    </div>`;
}

function ultimateOfferCard(offer) {
  const packs = (offer.packIds || [])
    .map(packId => SHOP_PACKS.find(pack => pack.id === packId))
    .filter(Boolean);
  const thumb = packs[0] && packs[0].vehicles[0] ? packs[0].vehicles[0].thumb : '';
  const vehicleCount = packs.reduce((sum, pack) => sum + pack.vehicles.length, 0);
  const packNames = packs.length > 1
    ? `${packs.length} packs Flotte`
    : (packs[0] ? packs[0].label : 'Pack Flotte');
  return `
    <div class="shop-offer-card shop-offer-card--ultimate">
      <div class="shop-offer-top">
        <span class="shop-offer-icon shop-offer-icon--ultimate">${icon('sparkles', 'w-4 h-4')}</span>
        <span class="shop-offer-price">${shopPrice(offer.price)}</span>
      </div>
      <div class="shop-offer-ultimate-head">
        <span class="shop-offer-ultimate-thumb"><img src="${thumb}" alt="" decoding="async"></span>
        <div class="min-w-0">
          <p class="shop-offer-title">${esc(offer.label)}</p>
          <p class="shop-offer-sub">${esc(packNames)}</p>
        </div>
      </div>
      <p class="shop-offer-fleet">
        ${icon('truck', 'w-3.5 h-3.5')}
        <b>${vehicleCount} véhicules</b>
        <span>ajoutés à votre flotte</span>
      </p>
      <div class="shop-offer-duo">
        <span>${icon('wallet', 'w-3.5 h-3.5')} ${formatMoney(offer.cash)}</span>
        <span>${coinIcon(14)} ${offer.coins.toLocaleString('fr-FR')} pièces</span>
      </div>
      <div class="shop-offer-foot">
        <span class="shop-offer-bonus">Achat répétable</span>
        <button type="button" class="shop-offer-buy" data-action="shop-buy-offer" data-kind="ultimate" data-id="${offer.id}">Acheter</button>
      </div>
    </div>`;
}

function offerGrid(kind, offers) {
  const renderer = kind === 'cash' ? cashOfferCard
    : kind === 'coins' ? coinOfferCard
      : kind === 'bundles' ? comboOfferCard : ultimateOfferCard;
  return `<div class="shop-offer-grid">${offers.map(renderer).join('')}</div>`;
}

function shopSectionHead(title, subtitle, note) {
  return `
    <div class="shop-section-head">
      <div>
        <p class="shop-section-title">${esc(title)}</p>
        <p class="shop-section-sub">${esc(subtitle)}</p>
      </div>
      <span class="shop-section-note">${esc(note)}</span>
    </div>`;
}

function adRewardsCard() {
  const progress = adProgress(S.gameMinutes, S.adDay, S.adsWatched);
  const earned = Number(S.adCoinsEarned) || 0;
  return `
    <div class="ad-reward-card">
      <div class="ad-reward-head">
        <span class="ad-reward-icon">${icon('clapperboard', 'w-4 h-4')}</span>
        <div class="min-w-0 flex-1">
          <p class="ad-reward-title">Récompenses pub</p>
          <p class="ad-reward-sub">${progress.watched}/${ADS_PER_DAY} aujourd’hui · ${formatCoins(earned)} gagnée${earned > 1 ? 's' : ''} · ${AD_SECONDS} s/pub</p>
        </div>
        <span class="ad-reward-badge">${progress.nextReward ? `${progress.remaining} restante${progress.remaining > 1 ? 's' : ''}` : 'Terminé'}</span>
      </div>
      <div class="ad-reward-steps">
        ${progress.rewards.map((reward, index) => `
          <div class="ad-reward-step ${index < progress.watched ? 'is-done' : index === progress.watched ? 'is-next' : ''}">
            <b>${reward}</b>
            <span>pièce${reward > 1 ? 's' : ''}</span>
          </div>`).join('')}
      </div>
      <div class="ad-reward-foot">
        <p>${progress.nextReward
          ? `Prochaine : ${coinIcon(12)} ${formatCoins(progress.nextReward)}`
          : 'Toutes les récompenses du jour sont récupérées.'}</p>
        <button type="button" class="ad-reward-btn" data-action="ad-watch" ${progress.nextReward ? '' : 'disabled'}>
          ${progress.nextReward ? `${icon('play', 'w-3.5 h-3.5')} Regarder une pub` : 'Revenez demain'}
        </button>
      </div>
    </div>`;
}

export function renderShop() {
  const tabs = document.getElementById('shop-tabs');
  if (tabs) tabs.innerHTML = renderShopTabs();
  const list = document.getElementById('shop-list');
  if (!list) return;
  const tab = SHOP_TABS.some(item => item.id === S.shopTab) ? S.shopTab : 'packs';
  S.shopTab = tab;
  if (tab === 'packs') {
    list.innerHTML = SHOP_PACKS.map(packHero).join('');
    return;
  }
  let body = '';
  if (tab === 'cash') {
    body = shopSectionHead('Trésorerie', 'Crédits immédiats sur le compte de l’entreprise.', 'Base : 50 000 € pour 1 €')
      + offerGrid('cash', CASH_OFFERS);
  } else if (tab === 'coins') {
    body = shopSectionHead('Pièces', 'Terminez un trajet instantanément ou achetez un véhicule Premium au concessionnaire.', '1 pièce = 25 km · max 100 / trajet')
      + adRewardsCard()
      + offerGrid('coins', COIN_OFFERS);
  } else if (tab === 'bundles') {
    body = shopSectionHead('Bundles Trésorerie + Pièces', 'Deux ressources dans une seule offre, avec bonus de volume.', 'Trésorerie + pièces')
      + offerGrid('bundles', COMBO_OFFERS);
  } else {
    body = shopSectionHead('Offres ultimes', 'Un pack Flotte, de la trésorerie et des pièces. Achat répétable.', 'Meilleure valeur')
      + offerGrid('ultimate', ULTIMATE_OFFERS);
  }
  list.innerHTML = `<div class="shop-tab-panel">${body}</div>`;
}

/* ────────────────────────── Exploitation ────────────────────────── */

export function renderOperations() {
  const host = document.getElementById('operations-list');
  const summary = document.getElementById('operations-summary');
  if (!host) return;
  const drivers = S.drivers || [];
  const assigned = drivers.filter(driver => driverEnsemble(driver).complete).length;
  const onMission = drivers.filter(driver => (S.missions || []).some(mission => mission.driverId === driver.id)).length;

  if (summary) {
    summary.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p class="text-[13px] font-semibold text-slate-900">${drivers.length} chauffeur${drivers.length > 1 ? 's' : ''}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">${assigned} ensemble${assigned > 1 ? 's' : ''} prêt${assigned > 1 ? 's' : ''} · ${onMission} en mission · salaires ${formatMoney(drivers.reduce((sum, d) => sum + (Number(d.salary) || 0), 0))} / jour</p>
        </div>
        <span class="chip ${onMission ? 'chip--blue' : 'chip--green'}">${onMission ? `${onMission} en mission` : `${assigned}/${drivers.length || 0} prêts`}</span>
      </div>`;
  }

  if (!drivers.length) {
    host.innerHTML = `${emptyState('users', 'Aucun chauffeur embauché. Recrutez dans le Mail.')}
      <div class="p-4 pt-0 text-center">
        <button type="button" data-action="open-drivers" class="btn-dark">Ouvrir les chauffeurs</button>
      </div>`;
    return;
  }

  host.innerHTML = drivers.map(driver => {
    const { tractor, trailer, complete, solo } = driverEnsemble(driver);
    const permit = driverPermit(driver);
    const mission = (S.missions || []).find(item => item.driverId === driver.id) || null;
    return `
      <div class="fleet-maintenance-row">
        <div class="mail-row-icon" style="background:${driver.color || '#0f172a'};color:#fff;font-size:10px;font-weight:700">${esc(driver.initials || '')}</div>
        <div class="min-w-0 flex-1">
          <p class="text-[12px] font-bold text-slate-900 truncate">${esc(driver.name)}
            <span class="ml-1 text-[9px] font-semibold text-slate-500">permis ${permit}</span>
          </p>
          <p class="text-[10px] text-slate-600 truncate mt-0.5">${complete
            ? solo
              ? `${esc(tractor.brand)} ${esc(tractor.model)} · véhicule seul`
              : `${esc(tractor.brand)} ${esc(tractor.model)} + ${esc(trailer.brand)} ${esc(trailer.model)}`
            : tractor ? 'Tracteur sans remorque' : 'Sans véhicule'}</p>
          <span class="chip ${mission ? 'chip--blue' : complete ? 'chip--green' : 'chip--amber'} chip--date mt-1">${mission ? `En mission · ${esc(mission.offer.toName)}` : complete ? 'Prêt à conduire' : 'Incomplet'}</span>
        </div>
        <div class="text-right shrink-0">
          <p class="text-[9px] text-slate-500">Salaire</p>
          <p class="text-[11px] font-semibold text-rose-700 tabular-nums">−${formatMoney(driver.salary)}</p>
          <p class="text-[9px] text-slate-500 mt-1">Statut</p>
          <p class="text-[11px] font-semibold ${mission ? 'text-sky-700' : 'text-slate-500'}">${mission ? 'En route' : 'Disponible'}</p>
        </div>
        <div class="flex flex-col gap-1 shrink-0">
          <button type="button" class="btn-light" data-action="open-driver" data-id="${driver.id}">Gérer</button>
          ${complete ? `<button type="button" class="text-[9px] font-semibold text-rose-600 hover:text-rose-700" data-action="driver-unassign" data-id="${driver.id}">Retirer</button>` : ''}
        </div>
      </div>`;
  }).join('');
}

/* ────────────────────────── Réseau ────────────────────────── */

function networkCountryName(code) {
  return countryName({ country: code }) || code;
}

function networkFlag(code, height = 11) {
  return `<span class="network-flag" title="${esc(networkCountryName(code))}">${countryFlagSVG(code, height)}<span>${esc(code)}</span></span>`;
}

function networkRequirementRows(requirements) {
  return requirements.map(req => `
    <span class="${req.done ? 'is-done' : 'is-missing'}">
      ${icon(req.done ? 'check' : 'circle', 'w-3 h-3')}
      <span>${esc(req.text)}</span>
    </span>`).join('');
}

function networkZoneCard(zone) {
  const info = company();
  const unlocked = (info.zones || [NATIONAL_ZONE]).includes(zone.id);
  const national = zone.id === NATIONAL_ZONE;
  const check = national ? null : canUnlockZone(info, zone.id, S.totals, S.money);
  const countries = zoneCountries(zone, info);

  return `
    <div class="network-zone ${unlocked ? 'is-open' : ''}">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="network-zone__eyebrow">Zone ${zone.order} · ${zone.shortLabel}</p>
          <h3 class="network-zone__title">${esc(zone.label)}</h3>
          <p class="network-zone__desc">${esc(zone.description)}</p>
        </div>
        <span class="chip ${unlocked ? 'chip--green' : 'chip--slate'} shrink-0">${unlocked ? 'Ouverte' : 'Verrouillée'}</span>
      </div>
      <div class="network-zone__flags mt-2">${countries.map(code => networkFlag(code, 10)).join('')}</div>
      <div class="network-zone__bonus">${zone.rateBonus
        ? `+${Math.round(zone.rateBonus * 100)} % sur les contrats${zone.borderMinutes ? ` · ${zone.borderMinutes} min de formalités` : ''}`
        : 'Contrats locaux, sans formalités'}</div>
      ${unlocked
        ? ''
        : `<div class="network-req">${networkRequirementRows(check.requirements)}</div>
           <button type="button" class="btn-dark w-full mt-3" data-action="network-unlock" data-zone="${zone.id}" ${check.ok ? '' : 'disabled'}>
             ${icon('key-round', 'w-4 h-4')} Débloquer · ${formatMoney(zone.cost)}
           </button>`}
    </div>`;
}

function networkHubPanel() {
  const info = company();
  const continent = info.continent || 'europe';
  const hubs = info.hubs || [];
  const current = (S.truck && S.truck.city) || info.homeCity;
  const city = citiesOf(continent).find(item => item.name === current);
  const currentIsHub = hubs.includes(current);
  const check = canOpenHub(info, current, S.money, S.truck ? current : null, continent);
  const cost = city ? hubCost(city) : 0;

  return `
    <div class="network-hub-panel">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-[13px] font-semibold text-slate-900">Agences & dépôts</h3>
          <p class="text-[10px] text-slate-500 mt-0.5">Une agence augmente les tarifs au départ de sa ville et donne accès à un atelier pour l’entretien.</p>
        </div>
        <span class="chip chip--blue shrink-0">${hubs.length} site${hubs.length > 1 ? 's' : ''}</span>
      </div>

      <div class="network-hub-current">
        <div class="min-w-0">
          <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Camion à ${esc(current || '—')}</p>
          <p class="text-[11px] font-semibold text-slate-900 mt-0.5">${currentIsHub ? 'Agence déjà ouverte' : 'Aucune agence ici'}</p>
          <p class="text-[9px] text-slate-500 mt-0.5">${currentIsHub ? `Bonus contrat +${Math.round(hubBonus(info, current) * 100)} %` : `Ouverture : ${formatMoney(cost)}`}</p>
        </div>
        ${currentIsHub
          ? `<span class="chip chip--green shrink-0">${icon('check', 'w-3 h-3')} Sur place</span>`
          : `<button type="button" class="btn-light shrink-0" data-action="network-open-hub" ${check.ok ? '' : 'disabled'} title="${esc(check.reason || '')}">Ouvrir ici</button>`}
      </div>
      ${!currentIsHub && !check.ok ? `<p class="text-[9px] text-amber-700 mt-2">${esc(check.reason || '')}</p>` : ''}

      <div class="network-hub-list mt-3">
        ${hubs.map(name => {
          const hubCity = citiesOf(continent).find(item => item.name === name);
          const code = hubCity ? (hubCity.country || 'FR') : 'FR';
          const base = name === info.homeCity;
          return `<div class="network-hub-row">
            ${networkFlag(code, 11)}
            <span class="min-w-0 flex-1 truncate text-[10px] font-semibold text-slate-800">${esc(name)}</span>
            <span class="text-[8px] font-semibold ${base ? 'text-slate-500' : 'text-emerald-700'}">${base ? 'Dépôt principal' : `+${Math.round(hubBonus(info, name) * 100)} %`}</span>
          </div>`;
        }).join('')}
      </div>
    </div>`;
}

export function renderNetwork() {
  const host = document.getElementById('network-content');
  if (!host) return;
  const info = company();
  const reputation = reputationOf(info);
  const tier = reputationTier(reputation);
  const zones = info.zones || [NATIONAL_ZONE];
  const hubs = info.hubs || [];
  const countries = availableCountries(info);
  const nextZone = ZONES
    .filter(zone => zone.id !== NATIONAL_ZONE && !zones.includes(zone.id))
    .sort((a, b) => a.order - b.order)[0];
  const nextCheck = nextZone ? canUnlockZone(info, nextZone.id, S.totals, S.money) : null;

  host.innerHTML = `
    <div class="network-stats grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="stat-tile">
        <p class="stat-label">Réputation</p>
        <p class="stat-value text-emerald-700">${Math.round(reputation)}<span class="text-[10px] text-slate-400">/100</span></p>
        <div class="gauge gauge--green mt-1.5"><span style="width:${Math.max(0, Math.min(100, reputation))}%"></span></div>
        <p class="stat-sub">${tier.label}</p>
      </div>
      <div class="stat-tile">
        <p class="stat-label">Livraisons</p>
        <p class="stat-value">${Number(S.totals && S.totals.missions) || 0}</p>
        <p class="stat-sub">Total de l’entreprise</p>
      </div>
      <div class="stat-tile">
        <p class="stat-label">Sites du réseau</p>
        <p class="stat-value">${hubs.length}</p>
        <p class="stat-sub">${hubCountOutsideHome(info)} hors dépôt</p>
      </div>
      <div class="stat-tile">
        <p class="stat-label">Pays accessibles</p>
        <p class="stat-value">${countries.size}</p>
        <p class="stat-sub">Sur ${ZONES.reduce((sum, zone) => sum + zone.countries.length, 0)} en Europe</p>
      </div>
    </div>

    ${nextZone ? `
      <div class="network-next">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[8px] font-bold uppercase tracking-[.14em] text-sky-700">Prochaine autorisation</p>
            <h3 class="text-[15px] font-bold text-slate-900 mt-1">${esc(nextZone.label)}</h3>
            <p class="text-[10px] text-slate-600 mt-0.5">${esc(nextZone.description)}</p>
          </div>
          <span class="chip ${nextCheck.ok ? 'chip--green' : 'chip--slate'} shrink-0">${nextCheck.ok ? 'Prête' : 'En attente'}</span>
        </div>
        <div class="network-req mt-2">${networkRequirementRows(nextCheck.requirements)}</div>
        <button type="button" class="btn-dark w-full mt-3" data-action="network-unlock" data-zone="${nextZone.id}" ${nextCheck.ok ? '' : 'disabled'}>
          ${icon('key-round', 'w-4 h-4')} Débloquer · ${formatMoney(nextZone.cost)}
        </button>
      </div>` : `<div class="network-next is-complete"><p class="text-[11px] font-semibold text-emerald-800">Toutes les autorisations sont ouvertes. Cap sur les contrats premium.</p></div>`}

    <div class="network-zones-grid">
      ${ZONES.map(zone => networkZoneCard(zone)).join('')}
    </div>

    ${networkHubPanel()}
  `;
}

const GUIDE_STEPS = [
  ['Choisir une offre', 'Onglet Missions : comparez la distance, le tonnage, le prix et l’heure limite.'],
  ['Charger', 'Le chargement dure 30 minutes de jeu ; le véhicule reste à quai.'],
  ['Rouler', 'Le trajet suit le réseau routier réel. La position se déduit de l’heure de jeu.'],
  ['Livrer', 'Le fret est payé à l’arrivée. De nouvelles offres apparaissent sur place.']
];

export function renderSettingsPage() {
  const info = company();
  const nameEl = document.getElementById('settings-company');
  if (nameEl) nameEl.textContent = info.name || 'Votre entreprise';

  const autosave = document.getElementById('autosave-switch');
  if (autosave) autosave.classList.toggle('on', !!settings.autosave);

  const quality = document.getElementById('settings-quality');
  if (quality) quality.value = settings.quality;

  const switches = {
    'notif-mail': 'mailNotif',
    'notif-finance': 'notifFinance',
    'notif-fleet': 'notifFleet',
    'notif-transport': 'notifTransport',
    'notif-alerts': 'notifAlerts'
  };
  Object.entries(switches).forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('on', !!settings[key]);
  });

  const saveState = document.getElementById('save-status');
  if (saveState) saveState.textContent = S.lastSaveMs ? 'Sauvegardée' : 'Aucune sauvegarde';
  const saveLast = document.getElementById('save-last');
  if (saveLast) {
    const security = S.security || {};
    const protection = Number(security.anomalies) > 0
      ? `Protection : ${security.anomalies} anomalie${security.anomalies > 1 ? 's' : ''} annulée${security.anomalies > 1 ? 's' : ''}`
      : 'Protection anti-triche active';
    saveLast.textContent = S.lastSaveMs
      ? `Dernière sauvegarde : ${new Date(S.lastSaveMs).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${protection}`
      : `Aucune sauvegarde pour le moment · ${protection}`;
  }
  const saveSlot = document.getElementById('save-slot');
  if (saveSlot) saveSlot.textContent = `Emplacement : Partie ${S.activeSaveSlot || 1}`;

  const guide = document.getElementById('game-guide');
  if (guide) {
    guide.innerHTML = GUIDE_STEPS.map(([title, text], index) => `
      <div class="guide-step">
        <span class="guide-num">${index + 1}</span>
        <div>
          <p class="guide-title">${title}</p>
          <p class="guide-text">${text}</p>
        </div>
      </div>`).join('');
  }
}
