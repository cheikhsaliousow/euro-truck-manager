/* ============================================================
   Accueil et création de l'entreprise.
   Même fonctionnement qu'Euro Coach Manager :
   - trois emplacements de sauvegarde ;
   - assistant en 3 étapes : pays, entreprise + ville, récapitulatif.
   Aucun véhicule offert : le premier camion s'achète dans Flotte.
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { BASE_MONEY } from './data.js';
import { initMap, drawMissionRoute, renderSiteMarkers } from './map.js';
import { renderAll, showView } from './ui.js';
import {
  saveGame, listSaveSlots, loadGame, deleteSavedGame, normalizeSaveSlot
} from './persistence.js';
import { notify, toast, openModal, closeModal } from './feedback.js';
import { formatMoney } from './utils.js';
import { formatGameDate } from './clock.js';
import { countryFlagSVG } from './country-flags.js';
import { ensureCandidateFlow } from './drivers.js';
import { ensureRequests } from './missions.js';
import { NATIONAL_ZONE, normalizeCompanyNetwork } from './network.js';
import { createMarket } from './market.js';
import { normalizeClients } from './clients.js';
import { applyShipperRoster, generateShipperRoster } from './shippers.js';
import { ensureSites } from './sites.js';

const form = {
  firstName: '',
  lastName: '',
  companyName: '',
  country: '',
  homeCity: '',
  saveSlot: 1
};

let step = 1;
let citySearch = '';
let cityFilter = 'all';

/* Potentiel fret : même principe que la demande voyageurs d'Euro Coach.
   Les villes françaises n'ont pas de tier, on leur donne un indice propre ;
   les autres utilisent leur niveau de bassin. */
const FRENCH_FREIGHT_DEMAND = {
  Paris: 98, Lyon: 91, Marseille: 88, Lille: 84, Toulouse: 83, Bordeaux: 82,
  Nice: 76, Nantes: 75, Strasbourg: 73, Montpellier: 71, Rennes: 67, Grenoble: 65
};

function cityDemand(city) {
  if (!city) return 60;
  if (FRENCH_FREIGHT_DEMAND[city.name]) return FRENCH_FREIGHT_DEMAND[city.name];
  if (city.tier === 1) return 95;
  if (city.tier === 2) return 82;
  if (city.tier === 3) return 68;
  if (city.tier === 4) return 54;
  return city.capital ? 92 : 60;
}

function demandTone(demand) {
  if (demand <= 44) return { dot: '#e11d48', bg: 'rgba(225,29,72,.12)', text: '#be123c' };
  if (demand <= 69) return { dot: '#d97706', bg: 'rgba(217,119,6,.14)', text: '#b45309' };
  return { dot: '#059669', bg: 'rgba(5,150,105,.12)', text: '#047857' };
}

const icon = (name, cls = 'w-4 h-4') => `<i data-lucide="${name}" class="${cls}"></i>`;

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

const REGION_NAMES = new Intl.DisplayNames(['fr'], { type: 'region' });

function countryName(code) {
  try { return REGION_NAMES.of(code) || code; } catch (error) { return code; }
}

/* Tous les pays réellement présents dans les villes d'Europe. */
function countryPool() {
  const map = new Map();
  citiesOf('europe').forEach(city => {
    const code = city.country || 'FR';
    const entry = map.get(code) || { code, cities: 0 };
    entry.cities += 1;
    map.set(code, entry);
  });
  return Array.from(map.values())
    .map(entry => ({ ...entry, name: countryName(entry.code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

function selectedCountry() {
  return form.country ? countryPool().find(country => country.code === form.country) || null : null;
}

function companyTitle() {
  return form.companyName.trim() || 'Nouvelle compagnie';
}

function ownerName() {
  const name = `${form.firstName} ${form.lastName}`.trim();
  return name || 'Vous';
}

function cityPool() {
  if (!form.country) return [];
  let list = citiesOf('europe').filter(city => (city.country || 'FR') === form.country);
  const search = citySearch.trim().toLowerCase();
  if (search) {
    list = list.filter(city =>
      city.name.toLowerCase().includes(search) ||
      String(city.region || '').toLowerCase().includes(search)
    );
  }
  if (cityFilter === 'demand') list = list.filter(city => cityDemand(city) >= 78);
  if (cityFilter === 'regional') list = list.filter(city => cityDemand(city) < 78);
  return list.sort((a, b) => {
    if (cityFilter === 'regional') {
      return cityDemand(a) - cityDemand(b) || a.name.localeCompare(b.name, 'fr');
    }
    return (b.capital ? 1 : 0) - (a.capital ? 1 : 0)
      || cityDemand(b) - cityDemand(a)
      || a.name.localeCompare(b.name, 'fr');
  });
}

/* ─────────────── Emplacements de sauvegarde ─────────────── */

export function renderStartSlots() {
  const container = document.getElementById('start-slots');
  if (!container) return;
  const slots = listSaveSlots();
  container.innerHTML = slots.map(({ slot, data, empty }) => {
    if (empty) {
      return `
        <div class="start-subpanel rounded-2xl p-4 flex flex-col shrink-0 w-[240px] aspect-square sm:w-auto">
          <div class="flex items-start justify-between gap-2">
            <p class="text-[9px] font-bold uppercase tracking-[.12em] text-slate-900 whitespace-nowrap">Partie ${slot}</p>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Vide</span>
          </div>
          <div class="flex-1 flex items-center">
            <p class="text-[12px] text-slate-600 leading-relaxed">Aucune partie enregistrée ici.</p>
          </div>
          <button type="button" data-action="start-new-slot" data-slot="${slot}" class="start-primary w-full rounded-lg px-3 py-2.5 text-[11px] font-semibold">Créer une entreprise</button>
        </div>`;
    }
    const company = data.company || {};
    const player = String(company.owner || '').trim();
    const savedAt = data.savedAt || data.lastRealMs;
    const savedDate = savedAt ? new Date(Number(savedAt)).toLocaleString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }) : '';
    const gameDate = Number.isFinite(Number(data.gameMinutes)) ? formatGameDate(Number(data.gameMinutes)) : '';
    return `
      <div class="start-subpanel rounded-2xl p-4 flex flex-col shrink-0 w-[240px] aspect-square sm:w-auto">
        <div class="flex items-start justify-between gap-2">
          <p class="text-[9px] font-bold uppercase tracking-[.12em] text-slate-900 whitespace-nowrap">Partie ${slot}</p>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Partie enregistrée</span>
            <button type="button" data-action="start-delete-slot" data-slot="${slot}" class="w-6 h-6 rounded-md border border-rose-100 bg-white text-rose-500 hover:bg-rose-50 transition grid place-items-center" aria-label="Supprimer la partie ${slot}">
              <i data-lucide="trash-2" class="w-3 h-3"></i>
            </button>
          </div>
        </div>
        <p class="text-[15px] font-semibold text-slate-900 mt-3 truncate">${escapeHtml(company.name || 'Entreprise')}</p>
        <p class="text-[11px] text-slate-600 mt-0.5 truncate">${player ? escapeHtml(player) + ' · ' : ''}Réaliste</p>
        <p class="text-[10px] text-slate-700 mt-1 truncate">${gameDate ? escapeHtml(gameDate) + ' · ' : ''}${escapeHtml(savedDate)}</p>
        <div class="mt-auto space-y-2">
          <button type="button" data-action="start-load-slot" data-slot="${slot}" class="start-primary w-full rounded-lg px-3 py-2.5 text-[11px] font-semibold">Charger</button>
          <button type="button" data-action="start-new-slot" data-slot="${slot}" class="start-secondary w-full rounded-lg px-3 py-2 text-[10px] font-semibold">Nouvelle partie</button>
        </div>
      </div>`;
  }).join('');
  renderIcons();
}

export function startNewGameInSlot(slot) {
  const target = normalizeSaveSlot(slot);
  form.firstName = '';
  form.lastName = '';
  form.companyName = '';
  form.country = '';
  form.homeCity = '';
  form.saveSlot = target;
  step = 1;
  citySearch = '';
  cityFilter = 'all';
  const first = document.getElementById('start-first');
  const last = document.getElementById('start-last');
  const company = document.getElementById('start-company');
  if (first) first.value = '';
  if (last) last.value = '';
  if (company) company.value = '';
  const search = document.getElementById('start-city-search');
  if (search) search.value = '';
  document.getElementById('start-resume-panel')?.classList.add('hidden');
  document.getElementById('start-flow')?.classList.remove('hidden');
  renderStart();
}

export function loadGameFromSlot(slot) {
  const target = normalizeSaveSlot(slot);
  if (loadGame(target)) {
    enterGame();
    return true;
  }
  toast('Cette partie n’a pas pu être chargée.', { icon: 'alert-triangle', tone: 'red' });
  return false;
}

function deleteSlot(slot) {
  const target = normalizeSaveSlot(slot);
  const saved = listSaveSlots().find(item => item.slot === target);
  const name = saved && saved.data && saved.data.company ? saved.data.company.name : '';
  openModal({
    title: `Supprimer la partie ${target} ?`,
    sub: 'Cette action est définitive.',
    body: name ? `La partie « ${escapeHtml(name)} » sera effacée de cet appareil.` : 'La partie sera effacée de cet appareil.',
    actions: [
      { label: 'Annuler', className: 'btn-light', onClick: () => closeModal() },
      {
        label: 'Supprimer',
        className: 'btn-danger',
        onClick: () => {
          deleteSavedGame(target);
          renderStartSlots();
          toast(`Partie ${target} supprimée.`, { icon: 'trash-2', tone: 'red' });
        }
      }
    ]
  });
}

/* ─────────────── Assistant de création ─────────────── */

function renderStart() {
  [1, 2, 3].forEach(index => {
    document.getElementById(`start-step-${index}`)?.classList.toggle('hidden', step !== index);
  });

  const label = document.getElementById('start-step-label');
  if (label) label.textContent = `Étape ${step} sur 3`;

  const progress = document.getElementById('start-progress');
  if (progress) {
    progress.innerHTML = [1, 2, 3].map(index =>
      `<span class="w-7 h-1.5 rounded-full ${index <= step ? 'start-progress-on' : 'start-progress-off'}"></span>`
    ).join('');
  }

  const mobileStep = document.getElementById('start-mobile-step');
  if (mobileStep) mobileStep.textContent = `${step} / 3`;

  const back = document.getElementById('start-back');
  if (back) back.disabled = step === 1;

  const next = document.getElementById('start-next');
  if (next) next.textContent = step === 3 ? 'Créer mon entreprise' : 'Continuer';

  if (step === 1) renderCountries();
  if (step === 2) renderCities();
  if (step === 3) renderSummary();

  renderIcons();
}

function renderCountries() {
  const list = document.getElementById('start-country-list');
  if (!list) return;
  const countries = countryPool();
  list.innerHTML = countries.map(country => {
    const on = form.country === country.code;
    return `
      <button type="button" data-action="start-country" data-code="${country.code}"
        class="country-choice ${on ? 'is-on' : ''}" title="${escapeHtml(country.name)}">
        ${countryFlagSVG(country.code, 24)}
        <span class="country-choice-name">${escapeHtml(country.name)}</span>
        <span class="country-choice-count">${country.cities}</span>
      </button>`;
  }).join('');
  renderIcons();
}

function renderCities() {
  const list = document.getElementById('start-city-list');
  if (!list) return;
  const country = selectedCountry();
  if (!country) {
    list.innerHTML = '<p class="text-[10px] text-slate-500 col-span-3 py-3">Choisissez d’abord un pays.</p>';
    return;
  }
  const cities = cityPool();
  const countryCities = citiesOf('europe').filter(city => (city.country || 'FR') === form.country);
  list.innerHTML = cities.map(city => {
    const selected = form.homeCity === city.name;
    const demand = cityDemand(city);
    const tone = demandTone(demand);
    return `
      <button type="button" data-action="start-city" data-name="${escapeHtml(city.name)}"
        class="start-choice ${selected ? 'start-choice--active' : ''} min-w-0 rounded-lg px-2.5 py-2.5 text-left transition">
        <span class="flex items-center justify-between gap-1.5 min-w-0">
          <span class="flex items-center gap-1 min-w-0">
            ${city.capital ? '<i data-lucide="star" class="w-3 h-3 shrink-0"></i>' : ''}
            <span class="block truncate text-[11px] font-semibold">${escapeHtml(city.name)}</span>
          </span>
          <span class="shrink-0 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8px] font-bold" style="background:${selected ? 'rgba(255,255,255,.14)' : tone.bg};color:${selected ? '#ffffff' : tone.text}">
            <i style="width:5px;height:5px;border-radius:50%;background:${tone.dot};display:inline-block"></i>${demand}
          </span>
        </span>
        <span class="mt-0.5 block truncate text-[8px] ${selected ? 'text-slate-300' : 'text-slate-600'}">${escapeHtml(city.region || '')}</span>
        <span class="mt-1 flex items-center justify-between gap-1 text-[8px]">
          <span class="${selected ? 'text-slate-300' : 'text-slate-500'}">Demandes / jour</span>
          <span class="font-semibold ${selected ? 'text-white' : 'text-slate-900'}">${Math.round(6 + demand * 0.2)}</span>
        </span>
      </button>`;
  }).join('') || `<p class="text-[10px] text-slate-500 col-span-3 py-3">Aucune ville ne correspond.</p>`;

  const filters = document.getElementById('start-city-filters');
  if (filters) {
    const options = [['all', 'Toutes'], ['demand', 'Forte demande'], ['regional', 'Demande modérée']];
    filters.innerHTML = options.map(([id, label]) => `
      <button type="button" data-action="start-city-filter" data-id="${id}"
        class="rounded-full px-2.5 py-1 text-[9px] font-semibold transition ${cityFilter === id ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white/70 text-slate-600 hover:bg-white'}">${label}</button>`).join('')
      + `<span class="ml-auto inline-flex items-center gap-1.5 text-[9px] font-semibold text-slate-500">${countryFlagSVG(country.code, 12)} ${escapeHtml(country.name)} · ${countryCities.length} ville${countryCities.length > 1 ? 's' : ''}</span>`;
  }
  renderIcons();
}

function renderSummary() {
  const summary = document.getElementById('start-summary');
  if (!summary) return;
  const country = selectedCountry();
  const city = country ? citiesOf('europe').find(item => item.name === form.homeCity) : null;
  summary.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Partie</span>
      <span class="text-[11px] font-bold text-slate-900">${form.saveSlot}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Entreprise</span>
      <span class="text-[11px] font-bold text-slate-900">${escapeHtml(companyTitle())}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Dirigeant</span>
      <span class="text-[11px] font-semibold text-slate-700">${escapeHtml(ownerName())}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Pays</span>
      <span class="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5">${country ? countryFlagSVG(country.code, 12) : ''}${country ? escapeHtml(country.name) : '—'}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Dépôt</span>
      <span class="text-[11px] font-semibold text-slate-700">${escapeHtml(form.homeCity || '—')}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Véhicule</span>
      <span class="text-[11px] font-semibold text-slate-500">Aucun — à acheter dans Flotte</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Trésorerie</span>
      <span class="text-[11px] font-bold text-emerald-700">${formatMoney(BASE_MONEY)}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Pièces</span>
      <span class="text-[11px] font-semibold text-slate-700">10</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Temps</span>
      <span class="text-[11px] font-semibold text-slate-700">Réaliste · 1 h = 1 h</span>
    </div>`;
}

function showError(message) {
  const error = document.getElementById('start-error');
  if (!error) return;
  error.textContent = message;
  error.classList.toggle('hidden', !message);
}

function goNext() {
  showError('');
  if (step === 1) {
    if (!form.country) {
      showError('Choisissez un pays.');
      return;
    }
    step = 2;
    renderStart();
    return;
  }
  if (step === 2) {
    if (!form.firstName.trim()) { showError('Indiquez votre prénom.'); return; }
    if (!form.lastName.trim()) { showError('Indiquez votre nom.'); return; }
    if (!form.companyName.trim()) { showError('Donnez un nom à votre compagnie.'); return; }
    if (!form.homeCity) { showError('Choisissez la ville de votre dépôt.'); return; }
    step = 3;
    renderStart();
    return;
  }
  createCompany();
}

function goBack() {
  showError('');
  if (step === 1) return;
  step -= 1;
  renderStart();
}

function createCompany() {
  if (!form.companyName.trim() || !form.country || !form.homeCity) {
    showError('Complétez les informations de l’entreprise.');
    return;
  }
  const target = normalizeSaveSlot(form.saveSlot);

  S.company = {
    name: form.companyName.trim(),
    owner: ownerName(),
    homeCity: form.homeCity,
    country: form.country,
    continent: 'europe',
    foundedAt: 0,
    reputation: 50,
    zones: [NATIONAL_ZONE],
    hubs: [form.homeCity],
    clients: {}
  };
  normalizeCompanyNetwork(S.company);
  normalizeClients(S.company);
  generateShipperRoster(S.company);
  applyShipperRoster(S.company);
  S.money = BASE_MONEY;
  S.gameMinutes = 0;
  S.transactions = [];
  S.totals = { revenue: 0, cost: 0, missions: 0, km: 0 };
  S.tax = {
    periodStart: 0,
    revenueStart: 0,
    costStart: 0,
    paidTotal: 0,
    lastBillAt: 0,
    lastBillAmount: 0,
    lastProfit: 0
  };
  S.offers = [];
  S.history = [];
  S.notifications = [];
  S.unread = 0;
  S.missions = [];
  S.missionSelectedId = null;
  S.truck = null;
  S.fleet = [];
  S.activeVehicleId = null;
  S.trailers = [];
  S.activeTrailerId = null;
  S.trailerIndex = 0;
  S.started = true;
  S.activeSaveSlot = target;
  S.selectedOfferId = null;
  S.missionTab = 'active';
  S.shopTab = 'packs';
  S.loan = null;
  S.market = createMarket();
  S.sites = [];
  S.sitesContinent = null;
  S.sitesVersion = 0;
  ensureSites(true);
  S.coins = 10;
  S.coinsEarned = 0;
  S.adDay = 0;
  S.adsWatched = 0;
  S.adCoinsEarned = 0;
  S.premiumPackPurchased = false;
  S.premiumPackPurchasedAt = 0;
  S.essentialPackPurchased = false;
  S.essentialPackPurchasedAt = 0;
  S.heavyPackPurchased = false;
  S.heavyPackPurchasedAt = 0;
  S.urbanPackPurchased = false;
  S.urbanPackPurchasedAt = 0;
  S.drivers = [];
  S.candidates = [];
  S.driverPayrollAt = 0;
  ensureCandidateFlow(true);
  ensureRequests();
  S.mailFolder = 'demandes';
  S.mailCountry = null;
  S.mailSelectedId = null;

  saveGame(target);
  enterGame();

  toast(`${S.company.name} est créée.`, { icon: 'building-2', tone: 'green' });
  notify(
    'Bienvenue',
    `Votre dépôt est à ${form.homeCity}. Achetez votre premier véhicule dans Flotte pour commencer les livraisons.`,
    'mission'
  );
}

export function enterGame() {
  document.getElementById('start-screen')?.classList.add('hidden');
  initMap();
  renderSiteMarkers();
  if (S.missions.length) drawMissionRoute();
  renderAll();
  if (!S.truck) {
    S.fleetTab = 'shop';
    showView('flotte');
  } else {
    showView('carte');
  }
}

export function initStart() {
  form.country = '';
  step = 1;
  citySearch = '';
  cityFilter = 'all';
  const first = document.getElementById('start-first');
  const last = document.getElementById('start-last');
  const company = document.getElementById('start-company');
  if (first) first.value = form.firstName;
  if (last) last.value = form.lastName;
  if (company) company.value = form.companyName;

  document.getElementById('start-resume-panel')?.classList.remove('hidden');
  document.getElementById('start-flow')?.classList.add('hidden');
  renderStartSlots();

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (!action.startsWith('start-')) return;
    event.preventDefault();

    if (action === 'start-next') goNext();
    if (action === 'start-back') goBack();
    if (action === 'start-create') createCompany();
    if (action === 'start-new-slot') startNewGameInSlot(Number(button.dataset.slot));
    if (action === 'start-load-slot') loadGameFromSlot(Number(button.dataset.slot));
    if (action === 'start-delete-slot') deleteSlot(Number(button.dataset.slot));
    if (action === 'start-country') {
      form.country = button.dataset.code || '';
      form.homeCity = '';
      citySearch = '';
      cityFilter = 'all';
      const search = document.getElementById('start-city-search');
      if (search) search.value = '';
      renderCountries();
    }
    if (action === 'start-city-filter') {
      cityFilter = ['all', 'demand', 'regional'].includes(button.dataset.id) ? button.dataset.id : 'all';
      renderCities();
    }
    if (action === 'start-city') {
      form.homeCity = button.dataset.name;
      renderCities();
    }
  });

  document.addEventListener('input', event => {
    const target = event.target;
    if (!target || !target.dataset) return;
    if (target.dataset.action === 'start-city-search') {
      citySearch = target.value;
      renderCities();
    }
    if (target.dataset.action === 'start-field') {
      const field = target.dataset.field;
      if (field) form[field] = target.value;
    }
  });
}
