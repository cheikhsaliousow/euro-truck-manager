/* ============================================================
   Marché vivant : carburant, demande par pays et événements.
   ============================================================ */

import { S } from './store.js';
import { ECONOMY } from './data.js';
import { allCountryCodes } from './network.js';

const EVENT_DEFS = [
  { id: 'fuel_spike', label: 'Tension sur le carburant', icon: 'fuel', type: 'fuel', multiplier: 1.18, days: 3 },
  { id: 'fuel_drop', label: 'Détente sur le carburant', icon: 'fuel', type: 'fuel', multiplier: 0.88, days: 3 },
  { id: 'harvest', label: 'Récolte record', icon: 'wheat', family: 'produce', multiplier: 1.22, days: 4 },
  { id: 'construction_boom', label: 'Boom de la construction', icon: 'building-2', family: 'construction', multiplier: 1.24, days: 5 },
  { id: 'pharma', label: 'Pic pharmaceutique', icon: 'pill', family: 'hygiene', multiplier: 1.20, days: 4 },
  { id: 'port_strike', label: 'Grève portuaire', icon: 'anchor', type: 'all', multiplier: 0.88, days: 2 },
  { id: 'holiday', label: 'Saison des fêtes', icon: 'gift', family: 'luxury', multiplier: 1.20, days: 4 },
  { id: 'export_boom', label: 'Boom des exportations', icon: 'trending-up', type: 'all', multiplier: 1.12, days: 3 }
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

export function createMarket() {
  const countries = {};
  for (const code of allCountryCodes()) countries[code] = 1;
  return {
    day: -1,
    fuelIndex: 1,
    countries,
    events: []
  };
}

export function normalizeMarket(market) {
  const base = createMarket();
  if (!market || typeof market !== 'object') return base;
  market.day = Number.isFinite(Number(market.day)) ? Number(market.day) : -1;
  market.fuelIndex = clamp(market.fuelIndex, 0.75, 1.35) || 1;
  market.countries = market.countries && typeof market.countries === 'object' ? market.countries : {};
  for (const code of allCountryCodes()) {
    if (!Number.isFinite(Number(market.countries[code]))) market.countries[code] = 1;
    else market.countries[code] = clamp(market.countries[code], 0.8, 1.25);
  }
  market.events = Array.isArray(market.events) ? market.events.filter(event => event && event.id) : [];
  return market;
}

function ensureMarket() {
  S.market = normalizeMarket(S.market || createMarket());
  return S.market;
}

function activeEvents(market = S.market) {
  const now = Number(S.gameMinutes) || 0;
  return (market && market.events ? market.events : []).filter(event => Number(event.endAt) > now);
}

export function marketEvents() {
  return activeEvents(S.market);
}

export function fuelIndex() {
  const market = ensureMarket();
  const fuelEvent = activeEvents(market).find(event => event.type === 'fuel');
  return clamp(market.fuelIndex * (fuelEvent ? fuelEvent.multiplier : 1), 0.7, 1.5);
}

export function fuelPriceFor(cityName = '') {
  const base = Number(ECONOMY.fuelPrice) || 1.78;
  let hash = 0;
  for (let index = 0; index < cityName.length; index += 1) {
    hash = ((hash << 5) - hash + cityName.charCodeAt(index)) | 0;
  }
  const delta = ((Math.abs(hash) % 241) - 120) / 1000;
  return Math.round((base * fuelIndex() + delta) * 1000) / 1000;
}

export function countryDemand(code) {
  const market = ensureMarket();
  return clamp(market.countries[code] || 1, 0.8, 1.25);
}

export function familyDemand(family) {
  let multiplier = 1;
  for (const event of activeEvents()) {
    if (event.family === family) multiplier *= event.multiplier;
    else if (event.type === 'all') multiplier *= event.multiplier;
  }
  return clamp(multiplier, 0.75, 1.5);
}

export function offerDemandMultiplier(countryCode, family) {
  return countryDemand(countryCode) * familyDemand(family);
}

/* Fait évoluer le marché une fois par jour de jeu. */
export function advanceMarket() {
  const market = ensureMarket();
  const day = Math.floor((Number(S.gameMinutes) || 0) / 1440);
  if (day <= market.day) return { changed: false, newEvents: [] };

  const now = Number(S.gameMinutes) || 0;
  market.events = market.events.filter(event => Number(event.endAt) > now);
  const spawned = [];

  for (let step = market.day < 0 ? 0 : market.day + 1; step <= day; step += 1) {
    market.fuelIndex = clamp(market.fuelIndex + (Math.random() - 0.5) * 0.025, 0.82, 1.22);
    for (const code of allCountryCodes()) {
      market.countries[code] = clamp((market.countries[code] || 1) + (Math.random() - 0.5) * 0.035, 0.84, 1.18);
    }
    if (market.events.length < 2 && Math.random() < 0.14) {
      const pool = EVENT_DEFS.filter(def => !market.events.some(event => event.id === def.id));
      if (pool.length) {
        const def = pool[Math.floor(Math.random() * pool.length)];
        const event = {
          id: def.id,
          label: def.label,
          icon: def.icon,
          type: def.type || null,
          family: def.family || null,
          multiplier: def.multiplier,
          startAt: S.gameMinutes,
          endAt: now + def.days * 1440
        };
        market.events.push(event);
        spawned.push(event);
      }
    }
  }
  market.day = day;
  return { changed: true, newEvents: spawned };
}

export function marketSummary() {
  const events = activeEvents();
  return {
    fuelIndex: fuelIndex(),
    fuelPrice: fuelPriceFor(''),
    events: events.map(event => ({ ...event })),
    countries: Object.fromEntries(allCountryCodes().map(code => [code, countryDemand(code)]))
  };
}
