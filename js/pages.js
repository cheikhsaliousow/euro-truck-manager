/* ============================================================
   Pages du menu « Plus » : Mail, Banque, Statistiques, Objectifs,
   Compte, Classement, Marché et Paramètres.
   Même disposition que dans Euro Coach Manager, contenu adapté
   au transport de marchandises.
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { ECONOMY, START_MODES } from './data.js';
import {
  formatGameDate, formatGameDateCompact, formatGameTime
} from './clock.js';
import {
  formatDuration, formatKm, formatMoney, formatSignedMoney, escapeHtml as esc, clamp
} from './utils.js';
import { BANKS, currentLoan, loanProgress, quote } from './bank.js';
import { objectives, objectivesSummary } from './objectives.js';
import { settings } from './settings.js';
import { countryFlagSVG, countryCodeFromName } from './country-flags.js';

const icon = (name, cls = 'w-4 h-4') => `<i data-lucide="${name}" class="${cls}"></i>`;

function flagOf(country, height = 12) {
  const code = countryCodeFromName(country || '');
  return code ? countryFlagSVG(code, height) : '';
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
    const counts = { all: (S.notifications || []).length, unread: (S.notifications || []).filter(item => !item.read).length };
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
