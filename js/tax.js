/* ============================================================
   Impôt sur le revenu de l'entreprise.
   Un bilan est calculé tous les 30 jours de jeu sur le bénéfice
   réel de la période : revenus encaissés moins coûts payés.
   Le barème est progressif et le prélèvement est automatique.
   ============================================================ */

import { S } from './store.js';
import { addTransaction } from './finance.js';
import { notify } from './feedback.js';
import { formatMoney } from './utils.js';
import { TAX_PERIOD_DAYS, TAX_BRACKETS, incomeTaxFor } from './tax-rules.js';

export { TAX_PERIOD_DAYS, TAX_BRACKETS, incomeTaxFor } from './tax-rules.js';

const TAX_PERIOD_MINUTES = TAX_PERIOD_DAYS * 1440;

export function createTaxState(start = 0, revenue = 0, cost = 0) {
  return {
    periodStart: Number(start) || 0,
    revenueStart: Number(revenue) || 0,
    costStart: Number(cost) || 0,
    paidTotal: 0,
    lastBillAt: 0,
    lastBillAmount: 0,
    lastProfit: 0
  };
}

export function ensureTaxState() {
  if (!S.tax || typeof S.tax !== 'object') {
    S.tax = createTaxState(
      S.gameMinutes,
      (S.totals && S.totals.revenue) || 0,
      (S.totals && S.totals.cost) || 0
    );
  }
  const tax = S.tax;
  if (!Number.isFinite(Number(tax.periodStart))) tax.periodStart = Number(S.gameMinutes) || 0;
  if (!Number.isFinite(Number(tax.revenueStart))) {
    tax.revenueStart = (S.totals && S.totals.revenue) || 0;
  }
  if (!Number.isFinite(Number(tax.costStart))) {
    tax.costStart = (S.totals && S.totals.cost) || 0;
  }
  tax.paidTotal = Math.max(0, Number(tax.paidTotal) || 0);
  tax.lastBillAt = Math.max(0, Number(tax.lastBillAt) || 0);
  tax.lastBillAmount = Math.max(0, Number(tax.lastBillAmount) || 0);
  tax.lastProfit = Math.max(0, Number(tax.lastProfit) || 0);
  return tax;
}

/* Situation fiscale de la période en cours, pour l'interface. */
export function incomeTaxSummary() {
  const tax = ensureTaxState();
  const revenue = Math.max(0, ((S.totals && S.totals.revenue) || 0) - Number(tax.revenueStart || 0));
  const cost = Math.max(0, ((S.totals && S.totals.cost) || 0) - Number(tax.costStart || 0));
  const profit = Math.max(0, revenue - cost);
  const nextAt = Number(tax.periodStart) + TAX_PERIOD_MINUTES;
  return {
    periodStart: Number(tax.periodStart) || 0,
    nextAt,
    minutesLeft: Math.max(0, nextAt - (Number(S.gameMinutes) || 0)),
    revenue,
    cost,
    profit,
    estimated: incomeTaxFor(profit),
    paidTotal: Number(tax.paidTotal) || 0,
    lastBillAt: Number(tax.lastBillAt) || 0,
    lastBillAmount: Number(tax.lastBillAmount) || 0,
    lastProfit: Number(tax.lastProfit) || 0
  };
}

/* À appeler dans la boucle principale : prélève l'impôt quand la période
   de 30 jours est terminée. */
export function tickIncomeTax() {
  const tax = ensureTaxState();
  let changed = false;
  let guard = 0;
  while ((Number(S.gameMinutes) || 0) - Number(tax.periodStart) >= TAX_PERIOD_MINUTES && guard < 12) {
    guard += 1;
    const revenue = Math.max(0, ((S.totals && S.totals.revenue) || 0) - Number(tax.revenueStart || 0));
    const cost = Math.max(0, ((S.totals && S.totals.cost) || 0) - Number(tax.costStart || 0));
    const profit = Math.max(0, revenue - cost);
    const amount = incomeTaxFor(profit);
    const billAt = Number(tax.periodStart) + TAX_PERIOD_MINUTES;

    if (amount > 0) {
      addTransaction('Impôt sur le revenu', -amount, { icon: 'landmark' });
      notify(
        'Impôt sur le revenu',
        `Bilan des 30 jours : ${formatMoney(profit)} de bénéfice, ${formatMoney(amount)} d’impôt prélevés.`,
        'finance'
      );
    } else {
      notify(
        'Impôt sur le revenu',
        `Bilan des 30 jours : aucun impôt à payer sur ${formatMoney(profit)} de bénéfice.`,
        'finance'
      );
    }

    tax.paidTotal = (Number(tax.paidTotal) || 0) + amount;
    tax.lastBillAt = billAt;
    tax.lastBillAmount = amount;
    tax.lastProfit = profit;
    tax.periodStart = billAt;
    tax.revenueStart = (S.totals && S.totals.revenue) || 0;
    tax.costStart = (S.totals && S.totals.cost) || 0;
    changed = true;
  }
  if (changed && typeof S.onChange === 'function') S.onChange();
  return changed;
}
