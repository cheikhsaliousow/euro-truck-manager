/* ============================================================
   Pages du menu « Plus » : Mail, Banque, Statistiques, Objectifs,
   Compte, Classement, Marché et Paramètres.
   Même disposition que dans Euro Coach Manager, contenu adapté
   au transport de marchandises.
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { ECONOMY, START_MODES, photoOf } from './data.js';
import {
  formatGameDate, formatGameDateCompact, formatGameDateTime, formatGameTime
} from './clock.js';
import {
  formatDuration, formatKm, formatMoney, formatSignedMoney, formatTonnes, escapeHtml as esc, clamp
} from './utils.js';
import { BANKS, currentLoan, loanProgress, quote } from './bank.js';
import { objectives, objectivesSummary } from './objectives.js';
import { settings } from './settings.js';
import { countryFlagSVG, countryCodeFromName } from './country-flags.js';
import { missionNetEstimate } from './missions.js';
import {
  driverPermit, requiredPermit, ensembleCompatible, driverEnsemble,
  freeTractors, freeTrailers, ensembleTourNet
} from './drivers.js';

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

const MAIL_FOLDERS = [
  { id: 'all', label: 'Tous les messages', icon: 'inbox' },
  { id: 'unread', label: 'Non lus', icon: 'mail' },
  { id: 'applicants', label: 'Candidatures', icon: 'user-plus' },
  { id: 'demandes', label: 'Demandes de fret', icon: 'mail-open' },
  { id: 'drivers', label: 'Chauffeurs', icon: 'users' },
  { id: 'finance', label: 'Finance', icon: 'landmark' },
  { id: 'fleet', label: 'Flotte', icon: 'truck' },
  { id: 'transport', label: 'Transport', icon: 'package' },
  { id: 'alerts', label: 'Alertes', icon: 'bell' }
];

function mailCategory(item) {
  if (item.type === 'finance') return 'finance';
  if (item.type === 'fleet') return 'fleet';
  if (item.type === 'mission' || item.type === 'transport') return 'transport';
  return 'alerts';
}

function mailStyle(item) {
  return {
    finance: { bg: '#ecfdf5', color: '#047857', glyph: 'landmark' },
    fleet: { bg: '#eff6ff', color: '#1d4ed8', glyph: 'truck' },
    transport: { bg: '#eef2ff', color: '#4338ca', glyph: 'package' },
    alerts: { bg: '#f8fafc', color: '#475569', glyph: 'bell' }
  }[mailCategory(item)] || { bg: '#f8fafc', color: '#475569', glyph: 'bell' };
}

function mailItems() {
  const folder = S.mailFolder || 'all';
  const search = String(S.mailSearch || '').trim().toLowerCase();
  return (S.notifications || []).filter(item => {
    if (folder === 'unread' && item.read) return false;
    if (folder !== 'all' && folder !== 'unread' && mailCategory(item) !== folder) return false;
    if (search && !`${item.title} ${item.body}`.toLowerCase().includes(search)) return false;
    return true;
  });
}

export function renderMail() {
  const folders = document.getElementById('mail-folders');
  if (folders) {
    const counts = {
      all: (S.notifications || []).length,
      unread: (S.notifications || []).filter(item => !item.read).length,
      applicants: (S.candidates || []).length,
      drivers: (S.drivers || []).length,
      demandes: (S.offers || []).length
    };
    MAIL_FOLDERS.forEach(folder => {
      if (!(folder.id in counts)) counts[folder.id] = (S.notifications || []).filter(item => mailCategory(item) === folder.id).length;
    });
    folders.innerHTML = MAIL_FOLDERS.map(folder => {
      const active = (S.mailFolder || 'all') === folder.id;
      const count = counts[folder.id] || 0;
      return `
        <button type="button" class="mail-folder ${active ? 'active' : ''}" data-action="mail-folder" data-folder="${folder.id}">
          <i data-lucide="${folder.icon}" class="mail-folder-icon"></i>
          <span>${folder.label}</span>
          <span class="mail-folder-count ${folder.id === 'unread' && count ? 'is-unread' : ''}">${count}</span>
        </button>`;
    }).join('');
  }

  const folder = S.mailFolder || 'all';
  if (folder === 'applicants') { renderApplicantsPane(); return; }
  if (folder === 'demandes') { renderRequestsPane(); return; }
  if (folder === 'drivers') { renderDriversPane(); return; }

  const list = document.getElementById('mail-list');
  const items = mailItems();
  if (list) {
    list.innerHTML = items.length ? items.map(item => {
      const style = mailStyle(item);
      const active = S.mailSelectedId === item.id;
      return `
        <button type="button" class="mail-row ${active ? 'active' : ''} ${item.read ? '' : 'unread'}" data-action="mail-select" data-id="${item.id}">
          <span class="flex items-start gap-2.5">
            <span class="mail-row-icon" style="background:${style.bg};color:${style.color}">${icon(style.glyph, 'w-4 h-4')}</span>
            <span class="min-w-0 flex-1">
              <span class="flex items-center justify-between gap-2">
                <span class="mail-row-title text-[11px] font-semibold text-slate-800 truncate">${esc(item.title)}</span>
                <span class="text-[8px] text-slate-500 shrink-0">${formatGameDateCompact(item.at)}</span>
              </span>
              <span class="block text-[10px] text-slate-600 truncate mt-0.5">${esc(item.body)}</span>
              <span class="flex items-center gap-1.5 mt-1 min-w-0">
                ${item.read ? '' : '<span class="mail-unread-dot"></span>'}
                <span class="text-[8px] text-slate-500 truncate">${formatGameTime(item.at)}</span>
              </span>
            </span>
          </span>
        </button>`;
    }).join('') : `<div class="mail-empty">${icon('mail-open', 'w-6 h-6 mx-auto mb-2')}Aucun message dans ce dossier.</div>`;
  }

  const count = document.getElementById('mail-list-count');
  if (count) count.textContent = `${items.length} message${items.length > 1 ? 's' : ''}`;

  const title = document.getElementById('mail-category-title');
  if (title) title.textContent = (MAIL_FOLDERS.find(folder => folder.id === (S.mailFolder || 'all')) || MAIL_FOLDERS[0]).label;

  renderMailDetail();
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
            <span class="text-[8px] text-slate-500 truncate">${candidate.experience} ans · ${candidate.rating}/5 · ${candidate.skill}/100</span>
          </span>
        </span>
      </span>
    </button>`;
}

function driverRow(driver) {
  const active = S.mailDriverId === driver.id;
  const { tractor, trailer, complete } = driverEnsemble(driver);
  const label = complete
    ? `${tractor.brand} ${tractor.model} + ${trailer.brand} ${trailer.model}`
    : tractor ? 'Tracteur sans remorque' : 'Sans ensemble';
  const chip = complete ? 'chip--green' : 'chip--amber';
  return `
    <button type="button" class="mail-row ${active ? 'active' : ''}" data-action="driver-select" data-id="${driver.id}">
      <span class="flex items-start gap-2.5">
        ${mailAvatar(driver)}
        <span class="min-w-0 flex-1">
          <span class="flex items-center justify-between gap-2">
            <span class="mail-row-title text-[11px] font-semibold text-slate-800 truncate">${esc(driver.name)}</span>
            <span class="text-[8px] text-slate-500 shrink-0">${driver.salary} €/j</span>
          </span>
          <span class="block text-[10px] text-slate-600 truncate mt-0.5">${esc(label)}</span>
          <span class="flex items-center gap-1.5 mt-1 min-w-0">
            <span class="chip ${chip} chip--date">${complete ? 'En exploitation' : 'Ensemble incomplet'}</span>
            <span class="text-[8px] text-slate-500 truncate">${driver.experience} ans · permis ${driverPermit(driver)}</span>
          </span>
        </span>
      </span>
    </button>`;
}

function requestRow(offer) {
  const unread = offer.read !== true;
  const active = S.mailRequestId === offer.id;
  const minutes = Math.max(1, Math.round((Number(offer.expiresAt) || S.gameMinutes) - S.gameMinutes));
  return `
    <button type="button" class="mail-row ${active ? 'active' : ''} ${unread ? 'unread' : ''}" data-action="request-select" data-id="${offer.id}">
      <span class="flex items-start gap-2.5">
        <span class="mail-row-icon" style="background:#eef2ff;color:#4338ca">${icon('package', 'w-4 h-4')}</span>
        <span class="min-w-0 flex-1">
          <span class="flex items-center justify-between gap-2">
            <span class="mail-row-title text-[11px] font-semibold text-slate-800 truncate">${esc(offer.shipper || 'Client')}</span>
            <span class="text-[8px] text-slate-500 shrink-0">${formatGameTime(offer.receivedAt || S.gameMinutes)}</span>
          </span>
          <span class="block text-[10px] text-slate-600 truncate mt-0.5 inline-flex items-center gap-1">${cityFlag(offer.fromName)}<span class="truncate">${esc(offer.fromName)}</span><span class="text-slate-400">→</span>${cityFlag(offer.toName)}<span class="truncate">${esc(offer.toName)}</span></span>
          <span class="flex items-center gap-1.5 mt-1 min-w-0">
            ${unread ? '<span class="mail-unread-dot"></span>' : ''}
            <span class="text-[8px] font-semibold text-slate-600 truncate">${esc(offer.productName || offer.cargoLabel)}</span>
            <span class="text-[8px] font-semibold text-emerald-700">${formatMoney(offer.price)}</span>
            <span class="text-[8px] text-slate-500">· ${formatKm(offer.distanceKm)}</span>
            <span class="text-[8px] ${minutes <= 3 ? 'text-rose-600 font-semibold' : 'text-slate-400'}">· expire dans ${minutes} min</span>
          </span>
        </span>
      </span>
    </button>`;
}

function renderRequestsPane() {
  const list = document.getElementById('mail-list');
  const requests = (S.offers || []).slice().sort((a, b) => (Number(b.receivedAt) || 0) - (Number(a.receivedAt) || 0));
  if (!requests.some(offer => offer.id === S.mailRequestId)) S.mailRequestId = null;
  setMailPaneHeading('Demandes de fret', requests.length, 'demande');
  if (list) {
    list.innerHTML = requests.length
      ? requests.map(requestRow).join('')
      : `<div class="mail-empty">${icon('mail-open', 'w-6 h-6 mx-auto mb-2')}Aucune demande en attente.<br>Les clients écrivent régulièrement.</div>`;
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
    detail.innerHTML = `<div class="mail-empty">${icon('mail-open', 'w-6 h-6 mx-auto mb-2')}Sélectionnez une demande pour lire le message.</div>`;
    return;
  }
  if (app) app.classList.add('mail-reading');
  const net = missionNetEstimate(offer);
  const minutes = Math.max(1, Math.round((Number(offer.expiresAt) || S.gameMinutes) - S.gameMinutes));
  const canAccept = !!S.truck && !S.mission && (S.truck.family !== 'tracteur' || !!S.activeTrailerId);
  detail.innerHTML = `
    ${mailBackBar('Demandes')}
    <div class="p-4 sm:p-6">
      <div class="flex items-start gap-3">
        <span class="mail-row-icon" style="background:#eef2ff;color:#4338ca;width:42px;height:42px;border-radius:13px">${icon('package', 'w-5 h-5')}</span>
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 leading-snug">${esc(offer.shipper || 'Client')}</p>
          <p class="text-[10px] text-slate-500 mt-0.5">${esc(offer.subject || '')}</p>
          <p class="text-[9px] text-slate-400 mt-1">Reçu à ${formatGameTime(offer.receivedAt || S.gameMinutes)} · expire dans ${minutes} min</p>
        </div>
        <span class="chip chip--green shrink-0">${formatMoney(offer.price)}</span>
      </div>

      <p class="mail-email-body">${esc(offer.message || '')}</p>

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

      <div class="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 flex items-center justify-between gap-3">
        <div>
          <p class="text-[9px] font-bold uppercase tracking-wider text-emerald-800">Revenu net estimé</p>
          <p class="text-[9px] text-slate-500">Après carburant, péages et chauffeur</p>
        </div>
        <p class="text-[16px] font-extrabold ${net.net >= 0 ? 'text-emerald-800' : 'text-rose-700'} tabular-nums">${formatSignedMoney(net.net)}</p>
      </div>

      <div class="flex flex-wrap gap-2 mt-4">
        <button type="button" class="btn-dark flex-1" data-action="request-accept" data-id="${offer.id}" ${canAccept ? '' : 'disabled'}>
          ${icon('check', 'w-4 h-4')} Accepter la mission
        </button>
        <button type="button" class="btn-danger" data-action="request-refuse" data-id="${offer.id}">Refuser</button>
        <button type="button" class="btn-light" data-action="request-map" data-id="${offer.id}">${icon('map', 'w-4 h-4')} Carte</button>
      </div>
      <p class="text-[9px] text-slate-400 mt-2">
        ${!S.truck
          ? 'Achetez un véhicule dans Flotte pour accepter cette demande.'
          : S.mission
            ? 'Une mission est déjà en cours.'
            : S.truck.family === 'tracteur' && !S.activeTrailerId
              ? 'Attachez une remorque à votre tracteur pour accepter ce fret.'
              : 'Chargement 30 min, puis trajet calculé sur le réseau routier.'}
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
  detail.innerHTML = `
    ${mailBackBar('Candidatures')}
    <div class="p-4 sm:p-6">
      <div class="flex items-start gap-3">
        ${mailAvatar(candidate, 46)}
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 leading-snug">${esc(candidate.name)}</p>
          <p class="text-[10px] text-slate-500 mt-0.5">Candidature spontanée · chauffeur poids lourd</p>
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
      <p class="text-[9px] text-slate-400 mt-2">Le salaire est versé chaque jour de jeu. La candidature expire si vous ne répondez pas.</p>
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
  const draft = S.driverDraft && S.driverDraft.driverId === driver.id
    ? S.driverDraft
    : { tractorId: driver.tractorId || '', trailerId: driver.trailerId || '' };
  const tractors = freeTractors(driver.id);
  const trailers = freeTrailers(driver.id);
  const selectedTractor = tractors.find(vehicle => vehicle.id === draft.tractorId)
    || (S.fleet || []).find(vehicle => vehicle.id === draft.tractorId)
    || null;
  const selectedTrailer = trailers.find(trailer => trailer.id === draft.trailerId)
    || (S.trailers || []).find(trailer => trailer.id === draft.trailerId)
    || null;
  const compatible = ensembleCompatible(driver, selectedTractor, selectedTrailer);
  const needed = requiredPermit(selectedTractor, selectedTrailer);
  const estimate = selectedTractor && selectedTrailer && compatible
    ? ensembleTourNet(selectedTractor, selectedTrailer, 220)
    : 0;
  const assignment = current.complete
    ? `${esc(current.tractor.brand)} ${esc(current.tractor.model)} + ${esc(current.trailer.brand)} ${esc(current.trailer.model)}`
    : 'Aucun ensemble complet';

  const suggestedPairs = [];
  tractors.forEach(tractor => {
    trailers.forEach(trailer => {
      if ((tractor.city || '') !== (trailer.city || '')) return;
      if (!ensembleCompatible(driver, tractor, trailer)) return;
      if (driver.tractorId === tractor.id && driver.trailerId === trailer.id) return;
      suggestedPairs.push({ tractor, trailer });
    });
  });
  const suggested = suggestedPairs.slice(0, 3);

  detail.innerHTML = `
    ${mailBackBar('Chauffeurs')}
    <div class="p-4 sm:p-6">
      <div class="flex items-start gap-3">
        ${mailAvatar(driver, 46)}
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 leading-snug">${esc(driver.name)}</p>
          <p class="text-[10px] text-slate-500 mt-0.5">Embauché le ${formatGameDate(driver.hiredAt || 0)} · permis ${permit}</p>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2 mt-4">
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Expérience</p>
          <p class="text-[14px] font-semibold text-slate-900 mt-0.5">${driver.experience} ans</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Note</p>
          <p class="text-[14px] font-semibold text-slate-900 mt-0.5">${driver.rating}/5</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3">
          <p class="text-[8px] uppercase tracking-wider text-slate-500">Salaire</p>
          <p class="text-[14px] font-semibold text-slate-900 mt-0.5">${driver.salary} €<span class="text-[9px] text-slate-500"> /jour</span></p>
        </div>
      </div>

      ${suggested.length ? `
        <div class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
          <p class="text-[9px] font-bold uppercase tracking-wider text-emerald-800">Ensembles prêts</p>
          <p class="text-[9px] text-slate-500 mt-0.5">Compatible avec le permis ${permit}, même ville.</p>
          <div class="space-y-2 mt-2">
            ${suggested.map(pair => `
              <div class="vehicle-pick-card">
                <div class="vehicle-pick-photo">
                  ${photoOf(pair.tractor) ? `<img src="${photoOf(pair.tractor)}" alt="" loading="lazy" decoding="async">` : icon('truck', 'w-8 h-8 text-slate-300')}
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-[8px] font-bold uppercase tracking-wider text-slate-500">${esc(pair.tractor.plate || '')} + ${esc(pair.trailer.plate || '')}</p>
                  <p class="text-[12px] font-bold text-slate-900 truncate">${esc(pair.tractor.brand)} ${esc(pair.tractor.model)} + ${esc(pair.trailer.brand)} ${esc(pair.trailer.model)}</p>
                  <p class="text-[9px] text-slate-600 truncate">${formatTonnes(pair.trailer.payloadKg)} · ${esc(pair.trailer.type)} · ${esc(pair.tractor.city || '')}</p>
                </div>
                <button type="button" class="btn-dark shrink-0" data-action="driver-ensemble-pair"
                  data-id="${driver.id}" data-tractor="${pair.tractor.id}" data-trailer="${pair.trailer.id}">Confier</button>
              </div>`).join('')}
          </div>
        </div>` : ''}

      <div class="mt-3 rounded-xl border border-slate-200 p-3">
        <div class="flex items-center justify-between gap-2">
          <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Choisir manuellement</p>
          <span class="chip ${compatible ? 'chip--green' : 'chip--amber'} chip--date">${selectedTractor && selectedTrailer ? (compatible ? 'Compatible' : `Permis ${needed} requis`) : 'À compléter'}</span>
        </div>
        <p class="text-[10px] text-slate-600 mt-1">${current.complete ? `En service : ${assignment}` : assignment}</p>

        <button type="button" class="vehicle-picker ${selectedTractor ? 'is-filled' : ''}" data-action="driver-pick-tractor" data-id="${driver.id}">
          ${selectedTractor ? `
            <span class="vehicle-picker-thumb">
              ${photoOf(selectedTractor) ? `<img src="${photoOf(selectedTractor)}" alt="" loading="lazy" decoding="async">` : icon('truck', 'w-5 h-5 text-slate-400')}
            </span>
            <span class="min-w-0 flex-1 text-left">
              <span class="block text-[8px] font-semibold uppercase tracking-wider text-slate-500">${esc(selectedTractor.plate || '')} · classe ${esc(selectedTractor.class || '—')}</span>
              <span class="block text-[11px] font-semibold text-slate-900 truncate">${esc(selectedTractor.brand)} ${esc(selectedTractor.model)}</span>
              <span class="block text-[9px] text-slate-500 truncate">${esc(selectedTractor.city || '')}</span>
            </span>
            <span class="text-[9px] font-semibold text-slate-500 shrink-0">Changer</span>
          ` : `
            <span class="vehicle-picker-thumb">${icon('truck', 'w-5 h-5 text-slate-400')}</span>
            <span class="min-w-0 flex-1 text-left"><span class="block text-[11px] font-semibold text-slate-700">Choisir un tracteur</span><span class="block text-[9px] text-slate-500">Parmi vos tracteurs libres</span></span>
            <span class="text-slate-400">${icon('chevron-right', 'w-4 h-4')}</span>
          `}
        </button>

        <button type="button" class="vehicle-picker ${selectedTrailer ? 'is-filled' : ''}" data-action="driver-pick-trailer" data-id="${driver.id}">
          ${selectedTrailer ? `
            <span class="vehicle-picker-thumb">
              ${photoOf(selectedTrailer) ? `<img src="${photoOf(selectedTrailer)}" alt="" loading="lazy" decoding="async">` : icon('container', 'w-5 h-5 text-slate-400')}
            </span>
            <span class="min-w-0 flex-1 text-left">
              <span class="block text-[8px] font-semibold uppercase tracking-wider text-slate-500">${esc(selectedTrailer.plate || '')} · classe ${esc(selectedTrailer.class || '—')}</span>
              <span class="block text-[11px] font-semibold text-slate-900 truncate">${esc(selectedTrailer.brand)} ${esc(selectedTrailer.model)}</span>
              <span class="block text-[9px] text-slate-500 truncate">${esc(selectedTrailer.type || '')}</span>
            </span>
            <span class="text-[9px] font-semibold text-slate-500 shrink-0">Changer</span>
          ` : `
            <span class="vehicle-picker-thumb">${icon('container', 'w-5 h-5 text-slate-400')}</span>
            <span class="min-w-0 flex-1 text-left"><span class="block text-[11px] font-semibold text-slate-700">Choisir une remorque</span><span class="block text-[9px] text-slate-500">Parmi vos remorques libres</span></span>
            <span class="text-slate-400">${icon('chevron-right', 'w-4 h-4')}</span>
          `}
        </button>

        ${selectedTractor && selectedTrailer && !compatible ? `<p class="text-[9px] font-semibold text-rose-600 mt-1.5">Permis ${needed} requis, ce chauffeur a le permis ${permit}.</p>` : ''}
        ${estimate ? `<p class="text-[9px] font-semibold text-emerald-700 mt-1.5">Tournée estimée : +${formatMoney(estimate)} / jour (220 km).</p>` : ''}

        <div class="flex flex-wrap gap-2 mt-2.5">
          <button type="button" class="btn-dark flex-1" data-action="driver-ensemble" data-id="${driver.id}"
            ${(!selectedTractor || !selectedTrailer || !compatible) ? 'disabled' : ''}>Confier l'ensemble</button>
          ${(driver.tractorId || driver.trailerId) ? `<button type="button" class="btn-light" data-action="driver-unassign" data-id="${driver.id}">Retirer</button>` : ''}
        </div>
      </div>

      <button type="button" class="btn-danger w-full mt-4" data-action="driver-fire" data-id="${driver.id}">Licencier ce chauffeur</button>
      <p class="text-[9px] text-slate-400 mt-2">Un ensemble complet (tracteur + remorque) effectue une tournée par jour. Le salaire est prélevé chaque jour, même sans ensemble.</p>
    </div>`;
}

export function renderMailDetail() {
  const detail = document.getElementById('mail-detail');
  if (!detail) return;
  const app = document.getElementById('mail-app');
  const item = (S.notifications || []).find(entry => entry.id === S.mailSelectedId);
  if (!item) {
    if (app) app.classList.remove('mail-reading');
    detail.innerHTML = `<div class="mail-empty">${icon('mail', 'w-6 h-6 mx-auto mb-2')}Sélectionnez un message pour le lire.<br>Les nouvelles de votre entreprise arrivent ici.</div>`;
    return;
  }
  if (app) app.classList.add('mail-reading');
  const style = mailStyle(item);
  detail.innerHTML = `
    <div class="mail-back-bar sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-200 p-2.5">
      <button type="button" data-action="mail-back" class="text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition">← Messages</button>
    </div>
    <div class="p-4 sm:p-6">
      <div class="flex items-start gap-3">
        <span class="mail-row-icon" style="background:${style.bg};color:${style.color}">${icon(style.glyph, 'w-4 h-4')}</span>
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold text-slate-900 leading-snug">${esc(item.title)}</p>
          <p class="text-[10px] text-slate-500 mt-1">${formatGameDate(item.at)} · ${formatGameTime(item.at)}</p>
        </div>
      </div>
      <p class="text-[11.5px] leading-relaxed text-slate-700 mt-5 whitespace-pre-line">${esc(item.body)}</p>
      <div class="mt-6 flex flex-wrap gap-2">
        <button type="button" data-action="mail-unread" data-id="${item.id}" class="btn-light">Marquer comme non lu</button>
        <button type="button" data-action="mail-delete" data-id="${item.id}" class="btn-danger">Supprimer</button>
      </div>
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
        <div class="kv"><dt>Taux annuel</dt><dd>${(loan.rate * 100).toFixed(1)} %</dd></div>
      </dl>
      <button type="button" data-action="bank-repay" class="btn-dark w-full mt-4">Rembourser par anticipation</button>
    </div>`;
}

function bankCards() {
  return BANKS.map(bank => {
    const sample = quote(bank.id, bank.max, bank.terms[bank.terms.length - 1]);
    return `
      <div class="bank-card">
        <div class="flex items-start justify-between gap-3">
          <div class="w-10 h-10 rounded-xl bg-${bank.tone}-50 text-${bank.tone}-700 grid place-items-center">${icon(bank.icon, 'w-5 h-5')}</div>
          <span class="chip chip--green">${(bank.rate * 100).toFixed(1)} % / an</span>
        </div>
        <p class="text-[13px] font-semibold text-slate-900 mt-3">${bank.name}</p>
        <p class="text-[10px] text-slate-600 mt-1 leading-relaxed">${bank.description}</p>
        <dl class="mt-2">
          <div class="kv"><dt>Montant</dt><dd>${formatMoney(bank.min)} – ${formatMoney(bank.max)}</dd></div>
          <div class="kv"><dt>Durées</dt><dd>${bank.terms.join(' / ')} jours</dd></div>
          <div class="kv"><dt>Exemple max.</dt><dd>${formatMoney(sample.daily)} /jour</dd></div>
        </dl>
        <button type="button" data-action="bank-open" data-bank="${bank.id}" class="btn-light w-full mt-3">Simuler un prêt</button>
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
  const amount = Number(amountEl.value) || Math.round(BANKS[0].max / 2);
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
  if (kpis) {
    kpis.innerHTML = [
      ['Trésorerie', formatMoney(S.money), 'text-slate-900'],
      ['Revenus', formatMoney(totals.revenue), 'text-emerald-700'],
      ['Coûts', formatMoney(totals.cost), 'text-rose-700'],
      ['Bénéfice net', formatSignedMoney(balance), balance >= 0 ? 'text-emerald-700' : 'text-rose-700'],
      ['Livraisons', String(deliveries), 'text-slate-900'],
      ['Distance', formatKm(totals.km), 'text-slate-900'],
      ['Gain moyen', deliveries ? formatMoney(Math.round((totals.revenue || 0) / deliveries)) : '—', 'text-slate-900'],
      ['Distance moyenne', deliveries ? formatKm(Math.round((totals.km || 0) / deliveries)) : '—', 'text-slate-900']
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
    head.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-[13px] font-semibold text-slate-900">${summary.done} objectif${summary.done > 1 ? 's' : ''} sur ${summary.total}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">${summary.next ? `Prochain : ${esc(summary.next.label)}` : 'Tous les objectifs sont atteints.'}</p>
        </div>
        <span class="chip chip--green">${summary.percent} %</span>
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
          <div class="objective-row ${item.done ? 'is-done' : ''}">
            <span class="objective-ico tone-${item.tone}">${icon(item.done ? 'check' : item.icon, 'w-4 h-4')}</span>
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline justify-between gap-2">
                <p class="text-[11.5px] font-semibold text-slate-900 truncate">${esc(item.label)}</p>
                <p class="text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">${item.valueLabel} / ${item.goalLabel}</p>
              </div>
              <p class="text-[10px] text-slate-500">${esc(item.desc)}</p>
              <div class="gauge mt-1.5"><span style="width:${item.percent}%"></span></div>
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
  const mode = START_MODES.find(item => item.id === info.modeId) || START_MODES[0];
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
        <div class="kv"><dt>Mode</dt><dd>${mode.name}</dd></div>
        <div class="kv"><dt>Entreprise fondée le</dt><dd>${formatGameDate(info.foundedAt || 0)}</dd></div>
      </dl>
      <p class="text-[9px] text-slate-400 mt-3 leading-relaxed">Les comptes en ligne arriveront avec la version Play Store. En attendant, votre progression reste sur cet appareil.</p>`;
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
  { name: 'Transports Marne', country: 'France', base: 268000 },
  { name: 'Rhein Cargo', country: 'Allemagne', base: 214000 },
  { name: 'Iberia Logística', country: 'Espagne', base: 176000 },
  { name: 'NordFret', country: 'Belgique', base: 141000 },
  { name: 'Alpen Transport', country: 'Autriche', base: 118000 },
  { name: 'Adriatic Haul', country: 'Italie', base: 92000 },
  { name: 'Baltic Road', country: 'Pologne', base: 74000 },
  { name: 'Atlântico Cargas', country: 'Portugal', base: 58000 },
  { name: 'Delta Trans', country: 'Pays-Bas', base: 41000 },
  { name: 'Carpathia Freight', country: 'Roumanie', base: 26000 }
];

export function companyScore() {
  const totals = S.totals || {};
  return Math.round((totals.revenue || 0) + (totals.missions || 0) * 2500 + (totals.km || 0) * 8 + (S.fleet || []).length * 12000);
}

export function renderRanking() {
  const list = document.getElementById('ranking-list');
  if (!list) return;
  const score = companyScore();
  const rows = RIVALS.map(rival => ({ ...rival, mine: false, score: rival.base }))
    .concat([{ name: S.company ? S.company.name : 'Votre entreprise', country: 'Votre compagnie', mine: true, score }])
    .sort((a, b) => b.score - a.score);
  const myRank = rows.findIndex(row => row.mine) + 1;
  const head = document.getElementById('ranking-summary');
  if (head) {
    head.innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <div>
          <p class="text-[13px] font-semibold text-slate-900">Vous êtes ${myRank}<sup>e</sup> sur ${rows.length}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">Saison 1 · score de fret cumulé</p>
        </div>
        <span class="chip chip--amber">${formatMoney(score)} pts</span>
      </div>`;
  }
  list.innerHTML = rows.map((row, index) => `
    <div class="rank-row ${row.mine ? 'is-mine' : ''}">
      <span class="rank-pos ${index < 3 ? 'is-podium' : ''}">${index + 1}</span>
      <div class="min-w-0 flex-1">
        <p class="text-[11.5px] font-semibold text-slate-900 truncate">${esc(row.name)}</p>
        <p class="text-[9.5px] text-slate-500 inline-flex items-center gap-1.5">${flagOf(row.country, 10)}<span>${esc(row.country)}</span></p>
      </div>
      <span class="text-[11px] font-semibold text-slate-700 tabular-nums">${formatMoney(row.score)}</span>
    </div>`).join('');
}

/* ────────────────────────── Marché ────────────────────────── */

function hash(text) {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) >>> 0;
  return value;
}

export function fuelPrice(cityName) {
  const base = Number(ECONOMY.fuelPrice) || 1.78;
  const delta = ((hash(String(cityName)) % 241) - 120) / 1000;
  return Math.round((base + delta) * 1000) / 1000;
}

export function renderMarket() {
  const fuel = document.getElementById('market-fuel');
  if (fuel) {
    const continent = company().continent;
    const cities = continent ? citiesOf(continent) : [];
    const current = S.truck ? S.truck.city : '';
    const rows = cities
      .map(city => ({ ...city, price: fuelPrice(city.name) }))
      .sort((a, b) => a.price - b.price)
      .slice(0, 8);
    if (current && !rows.some(row => row.name === current)) {
      const home = cities.find(city => city.name === current);
      if (home) rows.push({ ...home, price: fuelPrice(home.name) });
    }
    fuel.innerHTML = rows.map(row => `
      <div class="market-row ${row.name === current ? 'is-current' : ''}">
        <span class="market-dot" style="background:${row.color || '#6366f1'}"></span>
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-semibold text-slate-900 truncate">${esc(row.name)}${row.name === current ? ' · votre position' : ''}</p>
          <p class="text-[9.5px] text-slate-500 truncate inline-flex items-center gap-1.5">${flagOf(row.country)}<span class="truncate">${esc(row.region || '')}</span></p>
        </div>
        <span class="text-[11px] font-semibold text-slate-700 tabular-nums">${row.price.toFixed(3).replace('.', ',')} €/L</span>
      </div>`).join('') || emptyState('fuel', 'Aucune ville disponible.');
  }

  const products = document.getElementById('market-products');
  if (products) {
    const map = new Map();
    (S.offers || []).forEach(offer => {
      const key = offer.productName || offer.cargoLabel || 'Fret';
      const row = map.get(key) || { name: key, count: 0, rate: 0, best: 0 };
      row.count += 1;
      row.rate += (Number(offer.price) || 0) / Math.max(1, Number(offer.distanceKm) || 1);
      row.best = Math.max(row.best, Number(offer.price) || 0);
      map.set(key, row);
    });
    const rows = Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 8);
    products.innerHTML = rows.length ? rows.map(row => `
      <div class="market-row">
        <span class="market-dot" style="background:#0f172a"></span>
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-semibold text-slate-900 truncate">${esc(row.name)}</p>
          <p class="text-[9.5px] text-slate-500">${row.count} offre${row.count > 1 ? 's' : ''} · meilleure : ${formatMoney(row.best)}</p>
        </div>
        <span class="text-[11px] font-semibold text-slate-700 tabular-nums">${(row.rate / row.count).toFixed(2).replace('.', ',')} €/km</span>
      </div>`).join('') : emptyState('shopping-basket', 'Aucune offre sur le marché pour le moment.');
  }

  const date = document.getElementById('market-date');
  if (date) date.textContent = `${formatGameDate()} · ${formatGameTime()}`;
  const base = document.getElementById('market-base');
  if (base) base.textContent = `${(Number(ECONOMY.fuelPrice) || 1.78).toFixed(2).replace('.', ',')} €/L`;
}

/* ────────────────────────── Boutique ────────────────────────── */

export const COIN_PACKS = [
  {
    id: 'cash5', coins: 2, money: 5000, icon: 'wallet', tone: 'emerald',
    label: 'Caisse de trésorerie', desc: '5 000 € crédités sur votre compte.'
  },
  {
    id: 'cash15', coins: 5, money: 15000, icon: 'banknote', tone: 'blue',
    label: 'Contrat publicitaire', desc: '15 000 € crédités sur votre compte.'
  },
  {
    id: 'cash40', coins: 12, money: 40000, icon: 'landmark', tone: 'indigo',
    label: 'Subvention régionale', desc: '40 000 € crédités sur votre compte.'
  },
  {
    id: 'fuel', coins: 1, icon: 'fuel', tone: 'amber',
    label: 'Plein offert', desc: 'Remplit le réservoir du véhicule actif.'
  }
];

export function renderShop() {
  const coins = Number(S.coins) || 0;
  const badge = document.getElementById('shop-coins');
  if (badge) badge.textContent = String(coins);
  const large = document.getElementById('shop-coins-large');
  if (large) large.textContent = String(coins);

  const list = document.getElementById('shop-list');
  if (!list) return;
  list.innerHTML = COIN_PACKS.map(pack => {
    const affordable = coins >= pack.coins;
    const blocked = pack.id === 'fuel' && !S.truck;
    const disabled = !affordable || blocked;
    return `
      <div class="bank-card flex flex-col">
        <div class="flex items-start justify-between gap-3">
          <div class="w-10 h-10 rounded-xl bg-${pack.tone}-50 text-${pack.tone}-700 grid place-items-center">${icon(pack.icon, 'w-5 h-5')}</div>
          <span class="chip chip--amber"><svg class="b-coin-icon" width="11" height="11" viewBox="0 0 32 32" aria-hidden="true"><use href="#b-coin-symbol"></use></svg> ${pack.coins}</span>
        </div>
        <p class="text-[13px] font-semibold text-slate-900 mt-3">${pack.label}</p>
        <p class="text-[10px] text-slate-600 mt-1 leading-relaxed flex-1">${blocked ? 'Achetez d’abord un véhicule.' : pack.desc}</p>
        <button type="button" data-action="shop-buy" data-id="${pack.id}" ${disabled ? 'disabled' : ''}
          class="mt-3 w-full rounded-lg py-2 text-[11px] font-semibold transition ${disabled ? 'cursor-not-allowed bg-slate-100 text-slate-400' : 'bg-slate-900 text-white hover:bg-slate-800'}">
          ${blocked ? 'Aucun véhicule' : affordable ? 'Échanger' : 'Pièces insuffisantes'}
        </button>
      </div>`;
  }).join('');
}

/* ────────────────────────── Exploitation ────────────────────────── */

export function renderOperations() {
  const host = document.getElementById('operations-list');
  const summary = document.getElementById('operations-summary');
  if (!host) return;
  const drivers = S.drivers || [];
  const assigned = drivers.filter(driver => driverEnsemble(driver).complete).length;

  if (summary) {
    summary.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p class="text-[13px] font-semibold text-slate-900">${drivers.length} chauffeur${drivers.length > 1 ? 's' : ''}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">${assigned} ensemble${assigned > 1 ? 's' : ''} en service · salaires ${formatMoney(drivers.reduce((sum, d) => sum + (Number(d.salary) || 0), 0))} / jour</p>
        </div>
        <span class="chip chip--green">${assigned}/${drivers.length || 0} en exploitation</span>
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
    const { tractor, trailer, complete } = driverEnsemble(driver);
    const permit = driverPermit(driver);
    const estimate = complete ? ensembleTourNet(tractor, trailer, 220) : 0;
    return `
      <div class="fleet-maintenance-row">
        <div class="mail-row-icon" style="background:${driver.color || '#0f172a'};color:#fff;font-size:10px;font-weight:700">${esc(driver.initials || '')}</div>
        <div class="min-w-0 flex-1">
          <p class="text-[12px] font-bold text-slate-900 truncate">${esc(driver.name)}
            <span class="ml-1 text-[9px] font-semibold text-slate-500">permis ${permit}</span>
          </p>
          <p class="text-[10px] text-slate-600 truncate mt-0.5">${complete
            ? `${esc(tractor.brand)} ${esc(tractor.model)} + ${esc(trailer.brand)} ${esc(trailer.model)}`
            : tractor ? 'Tracteur sans remorque' : 'Sans ensemble'}</p>
          <span class="chip ${complete ? 'chip--green' : 'chip--amber'} chip--date mt-1">${complete ? 'En exploitation' : 'Incomplet'}</span>
        </div>
        <div class="text-right shrink-0">
          <p class="text-[9px] text-slate-500">Salaire</p>
          <p class="text-[11px] font-semibold text-rose-700 tabular-nums">−${formatMoney(driver.salary)}</p>
          <p class="text-[9px] text-slate-500 mt-1">Tournée</p>
          <p class="text-[11px] font-semibold ${estimate ? 'text-emerald-700' : 'text-slate-400'} tabular-nums">${estimate ? `+${formatMoney(estimate)}` : '—'}</p>
        </div>
        <div class="flex flex-col gap-1 shrink-0">
          <button type="button" class="btn-light" data-action="open-driver" data-id="${driver.id}">Gérer</button>
          ${complete ? `<button type="button" class="text-[9px] font-semibold text-rose-600 hover:text-rose-700" data-action="driver-unassign" data-id="${driver.id}">Retirer</button>` : ''}
        </div>
      </div>`;
  }).join('');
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
    saveLast.textContent = S.lastSaveMs
      ? `Dernière sauvegarde : ${new Date(S.lastSaveMs).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
      : 'Aucune sauvegarde pour le moment';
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
