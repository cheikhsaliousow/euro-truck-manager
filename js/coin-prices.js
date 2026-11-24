/* ============================================================
   Économie des pièces : véhicules premium et revente.
   Les modèles marqués `coinPrice` s'achètent uniquement en pièces.
   La revente rend des pièces, jamais de la trésorerie, pour éviter
   toute conversion indirecte pièces → argent.
   ============================================================ */

export const COIN_RESALE_RATIO = 0.55;

export function isCoinVehicle(vehicle) {
  return Number(vehicle && vehicle.coinPrice) > 0;
}

export function coinPriceOf(vehicle) {
  const price = Number(vehicle && vehicle.coinPrice) || 0;
  return price > 0 ? Math.round(price) : 0;
}

/* Valeur de revente d'un véhicule acheté en pièces. */
export function coinSaleValue(vehicle) {
  const price = coinPriceOf(vehicle);
  if (!price) return 0;
  return Math.max(1, Math.round(price * COIN_RESALE_RATIO));
}
