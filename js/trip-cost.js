/* Coût en pièces pour terminer un trajet instantanément.
   Règle simple et lisible : 1 pièce par tranche de 25 km restants,
   minimum 1 pièce, maximum 100 pièces par trajet. */

export const INSTANT_FINISH_KM_PER_COIN = 25;
export const INSTANT_FINISH_MIN_COINS = 1;
export const INSTANT_FINISH_MAX_COINS = 100;

export function instantFinishCoinCost(distanceKm) {
  const km = Math.max(1, Number(distanceKm) || 0);
  return Math.max(
    INSTANT_FINISH_MIN_COINS,
    Math.min(INSTANT_FINISH_MAX_COINS, Math.ceil(km / INSTANT_FINISH_KM_PER_COIN))
  );
}
