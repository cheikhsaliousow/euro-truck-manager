/* Barème d'impôt sur le revenu, sans dépendance au DOM.
   Utilisé par tax.js et testable directement avec node --test. */

export const TAX_PERIOD_DAYS = 30;

export const TAX_BRACKETS = [
  { upTo: 5000, rate: 0 },
  { upTo: 20000, rate: 0.10 },
  { upTo: 50000, rate: 0.20 },
  { upTo: Infinity, rate: 0.30 }
];

export function incomeTaxFor(profit) {
  let remaining = Math.max(0, Number(profit) || 0);
  if (remaining <= 0) return 0;
  let previous = 0;
  let tax = 0;
  for (const bracket of TAX_BRACKETS) {
    const width = bracket.upTo === Infinity
      ? remaining
      : Math.min(remaining, bracket.upTo - previous);
    if (width > 0) tax += width * bracket.rate;
    remaining -= width;
    previous = bracket.upTo;
    if (remaining <= 0) break;
  }
  return Math.round(tax);
}
