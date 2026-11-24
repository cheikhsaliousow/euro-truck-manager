/* ============================================================
   Traversée de la Manche : les camions passent par un ferry.
   Le coût dépend de la famille du véhicule ; la traversée ajoute
   aussi du temps à l'échéance proposée au client.
   ============================================================ */

export const FERRY_MINUTES = 120;

export const FERRY_FARES = {
  camionnette: 260,
  fourgon: 300,
  benne: 380,
  frigorifique: 380,
  betaillere: 360,
  citerne: 400,
  tracteur: 480
};

const ISLANDS = new Set(['GB', 'IE']);

export function isChannelCrossing(fromCountry, toCountry) {
  if (!fromCountry || !toCountry) return false;
  if (fromCountry === toCountry) return false;
  if (fromCountry === 'IE' || toCountry === 'IE') return false;
  return (fromCountry === 'GB') !== (toCountry === 'GB');
}

/* Traversée maritime : Manche (GB ↔ continent) ou mer d'Irlande
   (GB ↔ IE, IE ↔ continent). */
export function isSeaCrossing(fromCountry, toCountry) {
  if (!fromCountry || !toCountry || fromCountry === toCountry) return false;
  const fromIsland = ISLANDS.has(fromCountry);
  const toIsland = ISLANDS.has(toCountry);
  if (fromIsland && toIsland) return true;
  return fromIsland !== toIsland;
}

export function ferryQuote({ fromCountry, toCountry, family = 'fourgon' } = {}) {
  if (!isSeaCrossing(fromCountry, toCountry)) return null;
  const fare = Number(FERRY_FARES[family]) || FERRY_FARES.fourgon;
  const channel = isChannelCrossing(fromCountry, toCountry);
  return {
    cost: fare,
    minutes: FERRY_MINUTES,
    label: channel ? 'Ferry Manche' : 'Ferry maritime',
    fromCountry,
    toCountry
  };
}
