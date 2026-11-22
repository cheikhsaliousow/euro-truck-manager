/* ============================================================
   Tests du réseau : zones, réputation, agences et couverture pays.
   Lancement : node --test tests/network.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { citiesOf } from '../js/continents.js';
import {
  NATIONAL_ZONE,
  ZONES,
  addReputation,
  allCountryCodes,
  availableCountries,
  canOpenHub,
  canUnlockZone,
  countryOfCity,
  deliveryReputationDelta,
  hubBonus,
  hubCost,
  normalizeCompanyNetwork,
  reputationOf,
  zoneCountries,
  zoneOfCountry
} from '../js/network.js';

const EUROPE = citiesOf('europe');
const COUNTRY_CODES = [...new Set(EUROPE.map(city => city.country || 'FR'))].sort();

function companyFor(code, overrides = {}) {
  const city = EUROPE.find(item => (item.country || 'FR') === code);
  return normalizeCompanyNetwork({
    name: 'Test Réseau',
    country: code,
    continent: 'europe',
    homeCity: city.name,
    reputation: 50,
    zones: [NATIONAL_ZONE],
    hubs: [city.name],
    ...overrides
  });
}

test('les 38 pays européens sont classés une seule fois', () => {
  const zoneCountriesList = ZONES.flatMap(zone => zone.countries);
  assert.equal(COUNTRY_CODES.length, 38);
  assert.equal(zoneCountriesList.length, 38);
  assert.deepEqual([...new Set(zoneCountriesList)].sort(), COUNTRY_CODES);
  assert.deepEqual(allCountryCodes().sort(), COUNTRY_CODES);
});

test('chaque pays a une zone, une ville de base et un accès national', () => {
  for (const code of COUNTRY_CODES) {
    const company = companyFor(code);
    assert.ok(zoneOfCountry(code), `${code} sans zone`);
    assert.ok(company.homeCity, `${code} sans ville`);
    assert.equal(company.zones.includes(NATIONAL_ZONE), true);
    assert.deepEqual([...availableCountries(company)], [code], `${code} : accès initial incorrect`);
    assert.deepEqual(zoneCountries(ZONES[0], company), [code]);
  }
});

test('chaque pays peut ouvrir le voisinage dans les mêmes conditions', () => {
  const west = ZONES.find(zone => zone.id === 'west');
  for (const code of COUNTRY_CODES) {
    const company = companyFor(code, { reputation: 55 });
    const check = canUnlockZone(company, 'west', { missions: 12 }, 25000);
    assert.equal(check.ok, true, `${code} : voisinage refusé`);
    company.zones.push('west');
    const allowed = availableCountries(company);
    assert.ok(allowed.has(code));
    for (const country of west.countries) {
      assert.ok(allowed.has(country), `${code} : ${country} manquant`);
    }
  }
});

test('les conditions de déblocage sont strictes et cumulatives', () => {
  const company = companyFor('FR');
  let check = canUnlockZone(company, 'west', { missions: 0 }, 500000);
  assert.equal(check.ok, false);
  assert.ok(check.requirements.some(req => req.id === 'deliveries' && !req.done));

  company.reputation = 55;
  check = canUnlockZone(company, 'west', { missions: 12 }, 500000);
  assert.equal(check.ok, true);

  company.zones.push('west');
  assert.ok(availableCountries(company).has('DE'));
  assert.ok(availableCountries(company).has('IT'));

  check = canUnlockZone(company, 'center', { missions: 12 }, 500000);
  assert.equal(check.ok, false);
  assert.ok(check.requirements.some(req => req.id === 'hubs' && !req.done));

  company.reputation = 70;
  company.hubs.push('Paris');
  check = canUnlockZone(company, 'center', { missions: 35 }, 500000);
  assert.equal(check.ok, true);

  company.zones.push('center');
  assert.ok(availableCountries(company).has('PL'));

  check = canUnlockZone(company, 'east', { missions: 70 }, 500000);
  assert.equal(check.ok, false);
  company.hubs.push('Varsovie');
  check = canUnlockZone(company, 'east', { missions: 70 }, 500000);
  assert.equal(check.ok, false);
  company.reputation = 82;
  check = canUnlockZone(company, 'east', { missions: 70 }, 500000);
  assert.equal(check.ok, true);

  company.zones.push('east');
  company.reputation = 90;
  company.hubs.push('Bucarest');
  check = canUnlockZone(company, 'far', { missions: 110 }, 500000);
  assert.equal(check.ok, true);
  company.zones.push('far');
  assert.ok(availableCountries(company).has('RU'));
  assert.ok(availableCountries(company).has('TR'));
});

test('les zones doivent être débloquées dans l’ordre', () => {
  const company = companyFor('FR', {
    reputation: 100,
    hubs: ['Lille', 'Paris', 'Varsovie', 'Bucarest']
  });
  const center = canUnlockZone(company, 'center', { missions: 200 }, 1000000);
  assert.equal(center.ok, false);
  assert.ok(center.requirements.some(req => req.id === 'previous-zone' && !req.done));
  const far = canUnlockZone(company, 'far', { missions: 200 }, 1000000);
  assert.equal(far.ok, false);
});

test('l’argent et la réputation sont réellement bloquants', () => {
  const company = companyFor('FR', { reputation: 55 });
  assert.equal(canUnlockZone(company, 'west', { missions: 12 }, 24999).ok, false);
  assert.equal(canUnlockZone(company, 'west', { missions: 12 }, 25000).ok, true);
  company.reputation = 54.9;
  assert.equal(canUnlockZone(company, 'west', { missions: 12 }, 25000).ok, false);
});

test('les agences respectent le pays, la ville du camion et le coût', () => {
  for (const code of COUNTRY_CODES) {
    const company = companyFor(code);
    const city = EUROPE.find(item => (item.country || 'FR') === code);
    const other = EUROPE.find(item => (item.country || 'FR') === code && item.name !== city.name);
    const cost = hubCost(other);
    assert.ok(cost > 0, `${code} : coût nul`);
    const check = canOpenHub(company, other.name, cost, other.name, 'europe');
    assert.equal(check.ok, true, `${code} : ouverture refusée`);
    const foreign = EUROPE.find(item => (item.country || 'FR') !== code);
    const denied = canOpenHub(company, foreign.name, cost * 10, foreign.name, 'europe');
    assert.equal(denied.ok, false, `${code} : pays étranger accepté`);
  }
});

test('après déblocage, chaque pays peut ouvrir une agence dans chaque zone', () => {
  const foreignZones = ['west', 'center', 'east', 'far'];
  for (const code of COUNTRY_CODES) {
    for (const zoneId of foreignZones) {
      const zone = ZONES.find(item => item.id === zoneId);
      const foreignCity = EUROPE.find(city =>
        (city.country || 'FR') !== code && zone.countries.includes(city.country || 'FR'));
      assert.ok(foreignCity, `${code}/${zoneId} : aucune ville étrangère`);
      const company = companyFor(code, { reputation: 100, zones: [NATIONAL_ZONE, zoneId] });
      const cost = hubCost(foreignCity);
      const check = canOpenHub(company, foreignCity.name, cost, foreignCity.name, 'europe');
      assert.equal(check.ok, true, `${code}/${zoneId} : agence refusée à ${foreignCity.name} (${check.reason})`);
    }
  }
});

test('une agence hors dépôt apporte un bonus, le dépôt un bonus réduit', () => {
  const company = companyFor('FR', { homeCity: 'Paris', hubs: ['Paris', 'Lyon'] });
  assert.equal(hubBonus(company, 'Paris'), 0.02);
  assert.equal(hubBonus(company, 'Lyon'), 0.08);
  assert.equal(hubBonus(company, 'Marseille'), 0);
});

test('la réputation change correctement et reste bornée', () => {
  const company = companyFor('FR');
  assert.equal(deliveryReputationDelta(0), 1.6);
  assert.equal(deliveryReputationDelta(60), -1.2);
  assert.equal(deliveryReputationDelta(240), -2.4);
  addReputation(company, 60);
  assert.equal(reputationOf(company), 100);
  addReputation(company, -200);
  assert.equal(reputationOf(company), 0);
});

test('les anciennes sauvegardes sont migrées sans perte de dépôt', () => {
  const legacy = {
    country: 'FR',
    continent: 'europe',
    homeCity: 'Paris'
  };
  normalizeCompanyNetwork(legacy);
  assert.equal(legacy.reputation, 50);
  assert.deepEqual(legacy.zones, [NATIONAL_ZONE]);
  assert.deepEqual(legacy.hubs, ['Paris']);
  assert.equal(countryOfCity('Paris'), 'FR');
});
