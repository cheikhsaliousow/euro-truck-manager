/* ============================================================
   Banque : prêts pour financer un camion ou un dépôt.
   Un seul prêt à la fois, remboursé chaque jour de jeu.
   ============================================================ */

import { S } from './store.js';
import { addTransaction } from './finance.js';
import { notify, toast } from './feedback.js';
import { clamp, formatMoney } from './utils.js';
import { MINUTES_PER_DAY } from './clock.js';
import { trackLoanRepaid } from './career.js';

export const BANKS = [
  {
    id: 'credit-fret',
    name: 'Crédit du Fret',
    icon: 'landmark',
    tone: 'emerald',
    rate: 0.029,
    min: 5000,
    max: 200000,
    terms: [30, 90, 180, 365],
    description: 'Le partenaire des transporteurs indépendants.'
  },
  {
    id: 'banque-routiere',
    name: 'Banque Routière',
    icon: 'banknote',
    tone: 'blue',
    rate: 0.036,
    min: 5000,
    max: 120000,
    terms: [30, 90, 180],
    description: 'Décision rapide, taux un peu plus élevé.'
  },
  {
    id: 'caisse-transport',
    name: 'Caisse des Transporteurs',
    icon: 'shield-check',
    tone: 'indigo',
    rate: 0.024,
    min: 2000,
    max: 60000,
    terms: [90, 180, 365],
    description: 'Petits montants, meilleur taux du marché.'
  }
];

export function bankById(id) {
  return BANKS.find(bank => bank.id === id) || BANKS[0];
}

/* Devis : intérêts simples sur la durée du prêt. */
export function quote(bankId, amount, termDays) {
  const bank = bankById(bankId);
  const term = bank.terms.includes(Number(termDays)) ? Number(termDays) : bank.terms[0];
  const principal = Math.round(clamp(Number(amount) || 0, bank.min, bank.max));
  const interest = principal * bank.rate * (term / 365);
  const total = Math.round(principal + interest);
  const daily = Math.ceil(total / term);
  return { bank, principal, term, interest: Math.round(interest), total, daily };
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
  const offer = quote(bankId, amount, termDays);
  if (offer.principal < offer.bank.min) {
    toast(`Montant minimum : ${formatMoney(offer.bank.min)}.`, { icon: 'alert-triangle', tone: 'red' });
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
