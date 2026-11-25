/* ============================================================
   Carrière : compteurs durables utilisés par les objectifs.
   Les totaux d'exploitation suffisent pour les livraisons et les
   kilomètres, mais pas pour les catégories, la ponctualité ou les
   négociations. Ces compteurs sont sauvegardés avec la partie.
   ============================================================ */

import { S } from './store.js';
import { productTransportClasses } from './cargo-rules.js';

const COUNTERS = [
  'delivered', 'late', 'onTime', 'onTimeStreak', 'bestOnTimeStreak',
  'international', 'ferry', 'negotiatedDeals', 'loansRepaid'
];

export function careerState() {
  if (!S.career || typeof S.career !== 'object' || Array.isArray(S.career)) {
    S.career = {};
  }
  const career = S.career;
  COUNTERS.forEach(key => {
    career[key] = Math.max(0, Number(career[key]) || 0);
  });
  career.categories = career.categories && typeof career.categories === 'object'
    ? career.categories
    : {};
  career.zones = career.zones && typeof career.zones === 'object'
    ? career.zones
    : {};
  career.classes = career.classes && typeof career.classes === 'object'
    ? career.classes
    : {};
  return career;
}

export function trackDelivery(record, offer) {
  const career = careerState();
  career.delivered += 1;
  const late = Number(record && record.lateMinutes) > 0;
  if (late) {
    career.late += 1;
    career.onTimeStreak = 0;
  } else {
    career.onTime += 1;
    career.onTimeStreak += 1;
    career.bestOnTimeStreak = Math.max(career.bestOnTimeStreak, career.onTimeStreak);
  }
  if (offer && offer.international) career.international += 1;
  if (offer && offer.ferry) career.ferry += 1;
  const category = (offer && offer.cargoId) || 'general';
  career.categories[category] = (Number(career.categories[category]) || 0) + 1;
  const zone = (offer && offer.zoneId) || 'national';
  career.zones[zone] = (Number(career.zones[zone]) || 0) + 1;
  const classes = offer && offer.productName ? productTransportClasses(offer.productName) : [];
  for (const transportClass of classes) {
    career.classes[transportClass] = (Number(career.classes[transportClass]) || 0) + 1;
  }
  return career;
}

export function trackNegotiation() {
  const career = careerState();
  career.negotiatedDeals += 1;
  return career.negotiatedDeals;
}

export function trackLoanRepaid() {
  const career = careerState();
  career.loansRepaid += 1;
  return career.loansRepaid;
}
