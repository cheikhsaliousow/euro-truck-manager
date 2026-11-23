/* ============================================================
   Stations, garages et noms d’entreprises générés.
   Lancement : node --test tests/
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { buildSites, ensureSites, stationFuelPrice } from '../js/sites.js';
import { createMarket } from '../js/market.js';
import {
  SHIPPERS, SHIPPER_IDS, generateShipperRoster, applyShipperRoster
} from '../js/shippers.js';

test('chaque pays européen a plusieurs stations et au moins un garage', () => {
  const sites = buildSites('europe');
  assert.ok(sites.length > 200);
  const stations = sites.filter(site => site.kind === 'station');
  const garages = sites.filter(site => site.kind === 'garage');
  assert.ok(stations.length >= 120);
  assert.ok(garages.length >= 90);
  assert.equal(new Set(sites.map(site => site.id)).size, sites.length);
  for (const site of sites) {
    assert.ok(site.city, site.id);
    assert.ok(site.country, site.id);
    assert.ok(Array.isArray(site.coords) && site.coords.length === 2, site.id);
  }
});

test('les grandes villes françaises ont toutes une station et un garage', () => {
  const sites = buildSites('europe');
  const france = sites.filter(site => site.country === 'FR');
  const stations = france.filter(site => site.kind === 'station');
  const garages = france.filter(site => site.kind === 'garage');
  assert.ok(stations.length >= 12, `${stations.length} stations en France`);
  assert.ok(garages.length >= 12, `${garages.length} garages en France`);
});

test('les stations et garages utilisent les réseaux partenaires d’Euro Coach', () => {
  const sites = buildSites('europe');
  const stations = new Set(sites.filter(site => site.kind === 'station').map(site => site.brand));
  const garages = new Set(sites.filter(site => site.kind === 'garage').map(site => site.brand));
  assert.deepEqual([...stations].sort(), ['National Fuel Réseau', 'NordEst Stations', 'SudOuest Énergie'].sort());
  assert.deepEqual([...garages].sort(), ['Ateliers Nova', 'Centre Technique Gallia', 'Hexa Maintenance'].sort());
  for (const site of sites) {
    assert.ok(site.color && site.bg, site.id);
  }
});

test('le prix d’une station reste proche du marché', () => {
  S.gameMinutes = 0;
  S.market = createMarket();
  const site = buildSites('europe').find(item => item.kind === 'station');
  const price = stationFuelPrice(site);
  assert.ok(price > 1.3 && price < 2.4, String(price));
});

test('chaque dépôt ou agence ajoute un garage sur la carte', () => {
  S.company = { continent: 'europe', homeCity: 'Lille', hubs: ['Lille'] };
  S.sites = [];
  S.sitesContinent = null;
  const sites = ensureSites();
  assert.ok(sites.some(site => site.kind === 'garage' && site.city === 'Lille'));
});

test('les noms d’entreprises sont uniques et changent selon la partie', () => {
  const companyA = { shipperRoster: {} };
  const companyB = { shipperRoster: {} };
  const rosterA = generateShipperRoster(companyA);
  const rosterB = generateShipperRoster(companyB);
  const namesA = Object.values(rosterA);
  const namesB = Object.values(rosterB);
  assert.equal(new Set(namesA).size, namesA.length);
  assert.equal(new Set(namesB).size, namesB.length);
  assert.equal(namesA.length, SHIPPERS.length);
  assert.notDeepEqual(namesA, namesB);

  /* Les noms restent cohérents avec le secteur : cas de la pharmacie. */
  applyShipperRoster(companyA);
  const pharmacies = SHIPPERS.filter(shipper => shipper.sector === 'pharmacie');
  assert.ok(pharmacies.length >= 2);
  for (const pharmacy of pharmacies) {
    assert.match(pharmacy.name, /Pharmacie|Laboratoire|Santé|Médical|Officine|Sanor/);
  }

  /* Restaure les noms d’origine pour ne pas perturber les autres tests. */
  SHIPPERS.forEach((shipper, index) => { shipper.name = SHIPPER_IDS[index]; });
});
