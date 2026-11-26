/* ============================================================
   Banques : prêts pour financer un camion ou un dépôt.
   Cinq banques, du crédit de proximité au financement international.
   Un seul prêt à la fois, remboursé chaque jour de jeu.
   Règles adaptées au fret : plafond, valeur de flotte et durée.
   ============================================================ */

import { S } from './store.js';
import { addTransaction } from './finance.js';
import { notify, toast } from './feedback.js';
import { clamp, formatMoney } from './utils.js';
import { MINUTES_PER_DAY } from './clock.js';
import { trackLoanRepaid, careerState } from './career.js';

export const BANKS = [
  {
    id: 'nordis',
    name: 'NORDIS',
    description: 'Le crédit de proximité pour lancer votre première tournée.',
    color: '#0F766E',
    accent: '#99F6E4',
    image: 'assets/banks/nordis.webp',
    icon: 'landmark',
    tone: 'emerald',
    rate: 0.032,
    min: 5000,
    max: 100000,
    baseCapacity: 20000,
    fleetRatio: 0.5,
    minFleetValue: 0,
    minDeliveries: 3,
    minRevenue: 0,
    minReputation: 45,
    minLoansRepaid: 0,
    apportRatio: 0.10,
    terms: [30, 60, 90]
  },
  {
    id: 'helvia',
    name: 'HELVIA',
    description: 'Pour financer un fourgon ou une deuxième tournée.',
    color: '#1D4ED8',
    accent: '#93C5FD',
    image: 'assets/banks/helvia.webp',
    icon: 'banknote',
    tone: 'blue',
    rate: 0.038,
    min: 5000,
    max: 250000,
    baseCapacity: 40000,
    fleetRatio: 0.5,
    minFleetValue: 60000,
    minDeliveries: 15,
    minRevenue: 40000,
    minReputation: 55,
    minLoansRepaid: 0,
    apportRatio: 0.10,
    terms: [60, 120, 180]
  },
  {
    id: 'atlas',
    name: 'ATLAS CAPITAL',
    description: 'Pour les transporteurs qui structurent leur flotte.',
    color: '#6D28D9',
    accent: '#C4B5FD',
    image: 'assets/banks/atlas.webp',
    icon: 'landmark',
    tone: 'indigo',
    rate: 0.044,
    min: 5000,
    max: 500000,
    baseCapacity: 60000,
    fleetRatio: 0.5,
    minFleetValue: 200000,
    minDeliveries: 40,
    minRevenue: 200000,
    minReputation: 65,
    minLoansRepaid: 1,
    apportRatio: 0.10,
    terms: [90, 180, 270]
  },
  {
    id: 'meridien',
    name: 'MÉRIDIEN & FILS',
    description: 'Pour les flottes établies et les gros contrats.',
    color: '#0F172A',
    accent: '#D4AF37',
    image: 'assets/banks/meridian.webp',
    icon: 'briefcase',
    tone: 'amber',
    rate: 0.050,
    min: 5000,
    max: 800000,
    baseCapacity: 80000,
    fleetRatio: 0.5,
    minFleetValue: 400000,
    minDeliveries: 100,
    minRevenue: 500000,
    minReputation: 75,
    minLoansRepaid: 2,
    apportRatio: 0.10,
    terms: [120, 240, 365]
  },
  {
    id: 'orbis',
    name: 'ORBIS',
    description: 'Pour les réseaux internationaux et les semi-remorques.',
    color: '#065F46',
    accent: '#6EE7B7',
    image: 'assets/banks/orbis.webp',
    icon: 'globe-2',
    tone: 'emerald',
    rate: 0.058,
    min: 5000,
    max: 1200000,
    baseCapacity: 100000,
    fleetRatio: 0.5,
    minFleetValue: 700000,
    minDeliveries: 200,
    minRevenue: 1000000,
    minReputation: 85,
    minLoansRepaid: 3,
    apportRatio: 0.10,
    terms: [180, 365]
  }
];

export function bankById(id) {
  return BANKS.find(bank => bank.id === id) || BANKS[0];
}

/* Valeur du parc au prix d'achat : elle sert de base au crédit. */
export function fleetAssetValue(state = S) {
  const vehicles = [...(state.fleet || []), ...(state.trailers || [])];
  return vehicles.reduce((sum, vehicle) => sum + Math.max(0, Number(vehicle && vehicle.price) || 0), 0);
}

/* Capacité d'emprunt : socle de la banque + part de la flotte,
   plafonnée par l'offre commerciale et conditionnée par la flotte. */
export function bankCapacity(bankOrId, state = S) {
  const bank = typeof bankOrId === 'string' ? bankById(bankOrId) : bankOrId;
  if (!bank) return 0;
  const fleetValue = fleetAssetValue(state);
  if (fleetValue < Math.max(0, Number(bank.minFleetValue) || 0)) return 0;
  const formula = Math.max(0, Number(bank.baseCapacity) || 0)
    + fleetValue * Math.max(0, Number(bank.fleetRatio) || 0);
  return Math.max(0, Math.round(Math.min(bank.max, formula)));
}

export function bankStatus(bankOrId, state = S) {
  const bank = typeof bankOrId === 'string' ? bankById(bankOrId) : bankOrId;
  const fleetValue = fleetAssetValue(state);
  const totals = state.totals || {};
  const deliveries = Math.max(0, Number(totals.missions) || 0);
  const revenue = Math.max(0, Number(totals.revenue) || 0);
  const reputation = Math.max(0, Number(state.company && state.company.reputation) || 50);
  const loansRepaid = Math.max(0, Number(careerState().loansRepaid) || 0);
  const minFleet = Math.max(0, Number(bank.minFleetValue) || 0);
  const capacity = bankCapacity(bank, state);
  const requirements = [
    {
      id: 'deliveries',
      label: 'Livraisons',
      ok: deliveries >= bank.minDeliveries,
      currentLabel: `${deliveries}`,
      targetLabel: `${bank.minDeliveries}`
    },
    {
      id: 'fleet',
      label: 'Valeur de flotte',
      ok: fleetValue >= minFleet,
      currentLabel: formatMoney(fleetValue),
      targetLabel: formatMoney(minFleet)
    },
    {
      id: 'revenue',
      label: 'Chiffre d’affaires',
      ok: revenue >= bank.minRevenue,
      currentLabel: formatMoney(revenue),
      targetLabel: formatMoney(bank.minRevenue)
    },
    {
      id: 'reputation',
      label: 'Réputation',
      ok: reputation >= bank.minReputation,
      currentLabel: `${Math.round(reputation)}`,
      targetLabel: `${Math.round(bank.minReputation)}`
    },
    {
      id: 'loans',
      label: 'Prêts remboursés',
      ok: loansRepaid >= bank.minLoansRepaid,
      currentLabel: `${loansRepaid}`,
      targetLabel: `${bank.minLoansRepaid}`
    }
  ];
  const missing = requirements.find(requirement => !requirement.ok);
  const eligible = !missing && capacity >= bank.min;
  return {
    bank,
    fleetValue,
    capacity,
    minFleetValue: minFleet,
    requirements,
    eligible,
    missing,
    missingFleet: Math.max(0, minFleet - fleetValue),
    reason: eligible
      ? ''
      : missing
        ? `Condition non remplie : ${missing.label} ${missing.currentLabel} / ${missing.targetLabel}.`
        : `Montant disponible insuffisant (${formatMoney(capacity)}).`
  };
}

/* Devis : intérêts simples sur la durée du prêt. */
export function quote(bankId, amount, termDays) {
  const bank = bankById(bankId);
  const term = bank.terms.includes(Number(termDays)) ? Number(termDays) : bank.terms[0];
  const capacity = bankCapacity(bank);
  const eligible = capacity >= bank.min;
  const principal = eligible
    ? Math.round(clamp(Number(amount) || 0, bank.min, capacity))
    : 0;
  const interest = principal * bank.rate * (term / 365);
  const total = Math.round(principal + interest);
  const daily = principal > 0 ? Math.ceil(total / term) : 0;
  const apport = principal > 0
    ? Math.ceil(principal * Math.max(0, Number(bank.apportRatio) || 0))
    : 0;
  return {
    bank,
    principal,
    term,
    interest: Math.round(interest),
    total,
    daily,
    apport,
    apportRatio: Math.max(0, Number(bank.apportRatio) || 0),
    capacity,
    eligible
  };
}

export function currentLoan() {
  return S.loan || null;
}

export function loanProgress(loan = S.loan) {
  if (!loan || !loan.total) return 0;
  return clamp(((loan.total - loan.remaining) / loan.total) * 100, 0, 100);
}

export function takeLoan(bankId, amount, termDays) {
  if (!S.started) return false;
  if (S.loan) {
    toast('Remboursez d’abord votre prêt en cours.', { icon: 'alert-triangle', tone: 'red' });
    return false;
  }
  const status = bankStatus(bankId);
  if (!status.eligible) {
    toast(status.reason || 'Ce prêt n’est pas disponible.', { icon: 'alert-triangle', tone: 'red' });
    return false;
  }
  const offer = quote(bankId, amount, termDays);
  if (offer.principal < offer.bank.min) {
    toast(`Montant minimum : ${formatMoney(offer.bank.min)}.`, { icon: 'alert-triangle', tone: 'red' });
    return false;
  }
  if (S.money < offer.apport) {
    toast(`Apport de ${formatMoney(offer.apport)} requis en trésorerie.`, {
      icon: 'banknote', tone: 'red'
    });
    return false;
  }
  addTransaction(`Prêt ${offer.bank.name}`, offer.principal, { icon: 'landmark' });
  S.loan = {
    bankId: offer.bank.id,
    bankName: offer.bank.name,
    principal: offer.principal,
    rate: offer.bank.rate,
    termDays: offer.term,
    total: offer.total,
    remaining: offer.total,
    daily: offer.daily,
    takenAt: S.gameMinutes,
    lastPaymentAt: S.gameMinutes,
    paid: 0
  };
  notify(
    'Prêt accordé',
    `${offer.bank.name} vous verse ${formatMoney(offer.principal)}. Remboursement : ${formatMoney(offer.daily)} par jour pendant ${offer.term} jours.`,
    'finance'
  );
  toast(`Prêt de ${formatMoney(offer.principal)} accordé.`, { icon: 'landmark', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function repayLoan() {
  const loan = S.loan;
  if (!loan) return false;
  if (S.money < loan.remaining) {
    toast(`Il manque ${formatMoney(loan.remaining - S.money)} pour solder le prêt.`, { icon: 'alert-triangle', tone: 'red' });
    return false;
  }
  addTransaction('Remboursement anticipé', -loan.remaining, { icon: 'landmark' });
  trackLoanRepaid();
  notify('Prêt soldé', `Votre prêt ${loan.bankName} est entièrement remboursé.`, 'finance');
  toast('Prêt soldé.', { icon: 'check', tone: 'green' });
  S.loan = null;
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Appelé par la boucle principale : une échéance par jour de jeu. */
export function tickLoan() {
  const loan = S.loan;
  if (!loan) return;
  let guard = 0;
  while (loan.remaining > 0 && S.gameMinutes - loan.lastPaymentAt >= MINUTES_PER_DAY && guard < 60) {
    guard += 1;
    const due = Math.min(loan.daily, loan.remaining);
    addTransaction('Échéance de prêt', -due, { icon: 'landmark' });
    loan.remaining -= due;
    loan.paid += due;
    loan.lastPaymentAt += MINUTES_PER_DAY;
  }
  if (loan.remaining <= 0) {
    trackLoanRepaid();
    notify('Prêt remboursé', `Le prêt ${loan.bankName} est terminé. Bravo !`, 'finance');
    S.loan = null;
  }
}
