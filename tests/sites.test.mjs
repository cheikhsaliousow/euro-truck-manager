/* ============================================================
   Stations, garages et noms d’entreprises générés.
   Lancement : node --test tests/
   ============================================================ */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { S } from '../js/store.js';
import { buildSites, ensureSites, stationFuelPrice } from '../js/sites.js';
import { createMarket } from '../js/market.js';
import {
  SHIPPERS, SHIPPER_IDS, generateShipperRoster, applyShipperRoster
} from '../js/shippers.js';

test('le réseau européen reste dense mais raisonnable', () => {
  const sites = buildSites('europe');
  assert.ok(sites.length > 150);
  const stations = sites.filter(site => site.kind === 'station');
  const garages = sites.filter(site => site.kind === 'garage');
  const cities = new Set(sites.map(site => site.city));
  assert.ok(stations.length >= 90 && stations.length <= 125, `${stations.length} stations`);
  assert.ok(garages.length >= 60 && garages.length <= 100, `${garages.length} garages`);
  assert.ok(cities.size >= 90 && cities.size <= 125, `${cities.size} villes avec site`);
  assert.equal(new Set(sites.map(site => site.id)).size, sites.length);
  for (const site of sites) {
    assert.ok(site.city, site.id);
    assert.ok(site.country, site.id);
    assert.ok(Array.isArray(site.coords) && site.coords.length === 2, site.id);
  }
});

test('les stations sont dispersées et évitent les grappes', () => {
  const sites = buildSites('europe').filter(site => site.kind === 'station');
  let minimum = Infinity;
  let pair = null;
  for (let i = 0; i < sites.length; i += 1) {
    for (let j = i + 1; j < sites.length; j += 1) {
      const a = sites[i].coords;
      const b = sites[j].coords;
      const R = 6371;
      const dLat = (b[0] - a[0]) * Math.PI / 180;
      const dLng = (b[1] - a[1]) * Math.PI / 180;
      const lat1 = a[0] * Math.PI / 180;
      const lat2 = b[0] * Math.PI / 180;
      const h = Math.sin(dLat / 2) ** 2
        + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
      const km = 2 * R * Math.asin(Math.sqrt(h));
      if (km < minimum) {
        minimum = km;
        pair = [sites[i].city, sites[j].city];
      }
    }
  }
  assert.ok(minimum > 50, `stations trop proches : ${pair && pair.join(' / ')} à ${minimum.toFixed(0)} km`);
});

test('la France garde une couverture correcte', () => {
  const sites = buildSites('europe');
  const france = sites.filter(site => site.country === 'FR');
  const stations = france.filter(site => site.kind === 'station');
  const garages = france.filter(site => site.kind === 'garage');
  assert.ok(stations.length >= 8, `${stations.length} stations en France`);
  assert.ok(garages.length >= 6, `${garages.length} garages en France`);
});

test('les stations et garages utilisent les réseaux partenaires et leurs visuels', () => {
  const sites = buildSites('europe');
  const stations = new Set(sites.filter(site => site.kind === 'station').map(site => site.brand));
  const garages = new Set(sites.filter(site => site.kind === 'garage').map(site => site.brand));
  assert.deepEqual(
    [...stations].sort(),
    ['Alpine Diesel', 'Europa Petrol', 'National Fuel', 'NordEst Stations', 'SudOuest Énergie'].sort()
  );
  assert.deepEqual(
    [...garages].sort(),
    ['Atelier Boréal', 'Ateliers Nova', 'Centre Technique Gallia', 'Hexa Maintenance', 'MécanoRoute'].sort()
  );
  for (const site of sites) {
    assert.ok(site.color && site.bg, site.id);
    assert.ok(site.photo, `${site.id} sans visuel`);
    assert.ok(
      fs.existsSync(new URL(`../${site.photo}`, import.meta.url)),
      `visuel manquant : ${site.photo}`
    );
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
