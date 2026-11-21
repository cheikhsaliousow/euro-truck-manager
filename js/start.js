/* ============================================================
   Accueil et création de l'entreprise.
   Même fonctionnement qu'Euro Coach Manager :
   - trois emplacements de sauvegarde ;
   - assistant en 3 étapes : continent, entreprise + ville,
     récapitulatif. Aucun véhicule offert : le premier camion
     s'achète dans Flotte.
   ============================================================ */

import { S } from './store.js';
import { CONTINENTS, citiesOf, continentById } from './continents.js';
import { BASE_MONEY, START_MODES } from './data.js';
import { initMap, drawMissionRoute } from './map.js';
import { renderAll, showView } from './ui.js';
import {
  saveGame, listSaveSlots, loadGame, deleteSavedGame, normalizeSaveSlot
} from './persistence.js';
import { notify, toast, openModal, closeModal } from './feedback.js';
import { formatMoney } from './utils.js';
import { formatGameDate } from './clock.js';
import { countryFlagSVG, countryCodeFromName } from './country-flags.js';

const form = {
  firstName: '',
  lastName: '',
  companyName: '',
  continent: 'europe',
  homeCity: '',
  modeId: 'realiste',
  saveSlot: 1
};

let step = 1;
let citySearch = '';

const icon = (name, cls = 'w-4 h-4') => `<i data-lucide="${name}" class="${cls}"></i>`;

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function realMode() {
  return START_MODES.find(mode => mode.id === 'realiste') || START_MODES[1] || START_MODES[0];
}

function selectedContinent() {
  return form.continent ? continentById(form.continent) : null;
}

/* Drapeau du pays d'une ville (SVG, identique sur tous les systèmes). */
function cityFlag(city) {
  const code = countryCodeFromName(city.country || '');
  return code ? countryFlagSVG(code, 12) : '';
}

function companyTitle() {
  return form.companyName.trim() || 'Nouvelle compagnie';
}

function ownerName() {
  const name = `${form.firstName} ${form.lastName}`.trim();
  return name || 'Vous';
}

function modeLabel(company) {
  const id = company && company.modeId;
  const mode = START_MODES.find(item => item.id === id);
  return mode ? mode.name : 'Réaliste';
}

function cityPool() {
  if (!form.continent) return [];
  let list = citiesOf(form.continent).slice();
  const search = citySearch.trim().toLowerCase();
  if (search) {
    list = list.filter(city =>
      city.name.toLowerCase().includes(search) ||
      String(city.region || '').toLowerCase().includes(search)
    );
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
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
        <p class="text-[11px] text-slate-600 mt-0.5 truncate">${player ? escapeHtml(player) + ' · ' : ''}${escapeHtml(modeLabel(company))}</p>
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
  form.continent = 'europe';
  form.homeCity = '';
  form.saveSlot = target;
  step = 1;
  citySearch = '';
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

  if (step === 1) renderContinents();
  if (step === 2) renderCities();
  if (step === 3) renderSummary();

  renderIcons();
}

function renderContinents() {
  const list = document.getElementById('start-continent-list');
  if (!list) return;
  list.innerHTML = CONTINENTS.map(continent => {
    const on = form.continent === continent.id;
    return `
      <button type="button" data-action="start-continent" data-id="${continent.id}"
        class="start-choice rounded-xl p-4 text-left ${on ? 'start-choice--active' : ''}">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-lg grid place-items-center shrink-0"
            style="background:${on ? 'rgba(255,255,255,.16)' : continent.bg};color:${on ? '#ffffff' : continent.color}">
            ${icon(continent.icon, 'w-4 h-4')}
          </span>
          <div class="min-w-0">
            <p class="text-[13px] font-bold">${continent.name}</p>
            <p class="text-[9px] ${on ? 'text-slate-300' : 'text-slate-500'}">${continent.cities.length} villes</p>
          </div>
          <span class="ml-auto w-4 h-4 rounded-full border-2 grid place-items-center shrink-0 ${on ? 'start-choice-check--on' : 'start-choice-check'}">
            ${on ? icon('check', 'w-2.5 h-2.5') : ''}
          </span>
        </div>
        <p class="text-[10px] leading-relaxed mt-2 ${on ? 'text-slate-200' : 'text-slate-600'}">${continent.description}</p>
      </button>`;
  }).join('');
  renderIcons();
}

function renderCities() {
  const list = document.getElementById('start-city-list');
  if (!list) return;
  const continent = selectedContinent();
  if (!continent) {
    list.innerHTML = '<p class="text-[10px] text-slate-500 col-span-3 py-3">Choisissez d’abord un continent.</p>';
    return;
  }
  const cities = cityPool();
  list.innerHTML = cities.map(city => {
    const selected = form.homeCity === city.name;
    return `
      <button type="button" data-action="start-city" data-name="${city.name}"
        class="city-option ${selected ? 'selected' : ''}">
        <span class="city-dot" style="background:${city.color || '#6366f1'}"></span>
        <span class="min-w-0">
          <span class="city-name block truncate">${city.name}</span>
          <span class="city-region flex items-center gap-1 truncate">${cityFlag(city)}<span class="truncate">${city.region || ''}</span></span>
        </span>
      </button>`;
  }).join('') || `<p class="text-[10px] text-slate-500 col-span-3 py-3">Aucune ville ne correspond.</p>`;

  const filters = document.getElementById('start-city-filters');
  if (filters) {
    filters.innerHTML = `<span class="text-[9px] font-semibold text-slate-500">${continent.name} · ${cities.length} ville${cities.length > 1 ? 's' : ''}</span>`;
  }
  renderIcons();
}

function renderSummary() {
  const summary = document.getElementById('start-summary');
  if (!summary) return;
  const mode = realMode();
  const continent = selectedContinent();
  const city = continent ? continent.cities.find(item => item.name === form.homeCity) : null;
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
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Continent</span>
      <span class="text-[11px] font-semibold text-slate-700">${continent ? continent.name : '—'}</span>
    </div>
    <div class="flex items-center justify-between gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Dépôt</span>
      <span class="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5">${city ? cityFlag(city) : ''}${escapeHtml(form.homeCity || '—')}</span>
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
      <span class="text-[11px] font-semibold text-slate-700">${mode.name}</span>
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
    if (!form.continent) {
      showError('Choisissez un continent.');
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
  if (!form.companyName.trim() || !form.continent || !form.homeCity) {
    showError('Complétez les informations de l’entreprise.');
    return;
  }
  const mode = realMode();
  const target = normalizeSaveSlot(form.saveSlot);

  S.company = {
    name: form.companyName.trim(),
    owner: ownerName(),
    homeCity: form.homeCity,
    continent: form.continent,
    modeId: mode.id,
    foundedAt: 0
  };
  S.money = BASE_MONEY;
  S.gameMinutes = 0;
  S.gameMsPerMinute = mode.msPerGameMinute;
  S.speedFactor = 1;
  S.transactions = [];
  S.totals = { revenue: 0, cost: 0, missions: 0, km: 0 };
  S.offers = [];
  S.history = [];
  S.notifications = [];
  S.unread = 0;
  S.mission = null;
  S.truck = null;
  S.fleet = [];
  S.activeVehicleId = null;
  S.trailers = [];
  S.activeTrailerId = null;
  S.trailerIndex = 0;
  S.started = true;
  S.activeSaveSlot = target;
  S.selectedOfferId = null;
  S.missionTab = 'available';
  S.loan = null;
  S.coins = 10;
  S.coinsEarned = 0;
  S.mailFolder = 'all';
  S.mailSelectedId = null;

  saveGame(target);
  enterGame();

  toast(`${S.company.name} est créée.`, { icon: 'building-2', tone: 'green' });
  notify(
    'Bienvenue',
    `Votre dépôt est à ${form.homeCity} (${selectedContinent().name}). Achetez votre premier véhicule dans Flotte pour commencer les livraisons.`,
    'mission'
  );
}

export function enterGame() {
  document.getElementById('start-screen')?.classList.add('hidden');
  initMap();
  if (S.mission) drawMissionRoute();
  renderAll();
  if (!S.truck) {
    S.fleetTab = 'shop';
    showView('flotte');
  } else {
    showView('carte');
  }
}

export function initStart() {
  form.continent = 'europe';
  form.modeId = 'realiste';
  step = 1;
  citySearch = '';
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
    if (action === 'start-continent') {
      form.continent = button.dataset.id;
      const pool = citiesOf(form.continent);
      if (form.homeCity && !pool.some(city => city.name === form.homeCity)) {
        form.homeCity = '';
      }
      citySearch = '';
      const search = document.getElementById('start-city-search');
      if (search) search.value = '';
      renderContinents();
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
