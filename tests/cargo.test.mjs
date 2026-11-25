/* ============================================================
   Règles de transport : cohérence produits ↔ véhicules.
   Lancement : node --test tests/cargo.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { PRODUCTS } from '../js/data-products.js';
import { VEHICLES as VEHICLE_MODELS } from '../js/data.js';
import {
  productFitsVehicle, productTransportClasses, vehicleCapabilities, vehicleFitsLoad,
  vehicleRequirementLabelForProduct
} from '../js/cargo-rules.js';

const VEHICLES = {
  camionnette: { family: 'camionnette' },
  fourgon: { family: 'fourgon' },
  benne: { family: 'benne' },
  frigorifique: { family: 'frigorifique' },
  tracteurFrigo: { family: 'tracteur', trailerType: 'Remorque frigorifique classe A' },
  betaillere: { family: 'tracteur', trailerType: 'Bétaillère classe A' },
  citerne: { family: 'tracteur', trailerType: 'Citerne classe A' }
};

function allowed(productName) {
  return Object.entries(VEHICLES)
    .filter(([, spec]) => productFitsVehicle(productName, spec))
    .map(([name]) => name);
}

test('chaque produit possède au moins un véhicule compatible', () => {
  for (const product of PRODUCTS) {
    const vehicles = allowed(product);
    assert.ok(vehicles.length >= 1, `${product.name} n’a aucun véhicule compatible`);
  }
});

test('seuls le sable, les graviers et l’engrais en vrac exigent une benne', () => {
  for (const name of ['Sable', 'Graviers', 'Engrais']) {
    assert.deepEqual(allowed(name), ['benne'], name);
    assert.ok(
      productTransportClasses(name).includes('bulk')
      || productTransportClasses(name).includes('adr_bulk'),
      name
    );
  }
});

test('les produits conditionnés ne sont jamais envoyés en benne', () => {
  for (const name of [
    'Briques', 'Tuiles', 'Sacs de ciment', 'Sanitaires', 'Planches de bois',
    'Piscines hors-sol', 'Fenêtres', 'Machines-outils', 'Poutres métalliques'
  ]) {
    const vehicles = allowed(name);
    assert.ok(!vehicles.includes('benne'), `${name} ne doit pas partir en benne`);
    assert.ok(vehicles.length >= 1, `${name} doit rester transportable`);
  }
});

test('une piscine hors-sol reste une marchandise conditionnée, pas du vrac', () => {
  assert.ok(!productTransportClasses('Piscines hors-sol').includes('bulk'));
  assert.ok(!productTransportClasses('Piscines hors-sol').includes('oversize'));
  assert.doesNotMatch(vehicleRequirementLabelForProduct('Piscines hors-sol'), /Benne/);
});

test('les produits frais et surgelés restent dans la chaîne du froid', () => {
  for (const name of ['Bananes', 'Viande de bœuf', 'Frites surgelées', 'Yaourt']) {
    assert.deepEqual(allowed(name).sort(), ['frigorifique', 'tracteurFrigo'], name);
  }
});

test('les animaux vivants exigent une bétaillère', () => {
  for (const name of ['Bœufs', 'Chevaux', 'Poules']) {
    assert.deepEqual(allowed(name), ['betaillere'], name);
  }
});

test('les liquides en vrac peuvent aller en citerne sans être proposés aux camionnettes', () => {
  assert.deepEqual(allowed('Lait').sort(), ['citerne', 'frigorifique', 'tracteurFrigo']);
  assert.ok(!allowed('Lait').includes('camionnette'));
  assert.ok(allowed('Eau').includes('citerne'));
  assert.ok(allowed('Eau').includes('fourgon'));
  assert.ok(!allowed('Eau').includes('benne'));
  assert.deepEqual(allowed('Huile moteur'), ['citerne']);
});

test('les colis légers ne sont pas envoyés en benne ou en citerne', () => {
  for (const name of ['Smartphones', 'Chemises', 'Biscuits', 'Jouets']) {
    const vehicles = allowed(name);
    assert.ok(vehicles.includes('camionnette') || vehicles.includes('fourgon'), name);
    assert.ok(!vehicles.includes('benne'), name);
    assert.ok(!vehicles.includes('citerne'), name);
  }
});

test('les classes de véhicules suivent les catégories de permis', () => {
  const expected = {
    camionnette: 'D',
    fourgon: 'C',
    benne: 'B',
    frigorifique: 'B',
    tracteur: 'A',
    remorque: 'A'
  };
  for (const vehicle of VEHICLE_MODELS) {
    assert.equal(vehicle.class, expected[vehicle.family], `${vehicle.id} (${vehicle.family})`);
  }
});

test('les capacités des véhicules sont cohérentes', () => {
  assert.ok(vehicleCapabilities(VEHICLES.benne).includes('bulk'));
  assert.ok(vehicleCapabilities(VEHICLES.benne).includes('adr_bulk'));
  assert.ok(!vehicleCapabilities(VEHICLES.benne).includes('general'));
  assert.ok(vehicleCapabilities(VEHICLES.citerne).includes('liquid'));
  assert.ok(vehicleCapabilities(VEHICLES.betaillere).includes('animal'));
  assert.ok(vehicleCapabilities(VEHICLES.camionnette).includes('express'));
  assert.ok(!vehicleCapabilities(VEHICLES.camionnette).includes('bulk'));
  assert.deepEqual(vehicleCapabilities({ family: 'tracteur' }), []);
});

test('500 kg de sel peuvent partir en camionnette, fourgon ou semi-remorque', () => {
  const camionnette = { family: 'camionnette', payloadKg: 800, volumeM3: 3 };
  const fourgon = { family: 'fourgon', payloadKg: 1800, volumeM3: 12 };
  const semi = { family: 'tracteur', trailerType: 'Semi-remorque tautliner', payloadKg: 24000, volumeM3: 90 };
  for (const spec of [camionnette, fourgon, semi]) {
    assert.ok(productFitsVehicle('Sel', spec), spec.family);
    assert.ok(vehicleFitsLoad(spec, 500, 1), spec.family);
  }
  assert.match(vehicleRequirementLabelForProduct('Sel'), /Camionnette, fourgon ou semi-remorque/);
});

test('un véhicule surdimensionné reste autorisé pour une petite commande', () => {
  const semi = { family: 'tracteur', trailerType: 'Semi-remorque tautliner', payloadKg: 24000, volumeM3: 90 };
  assert.ok(vehicleFitsLoad(semi, 500, 1));
});

test('la charge et le volume bloquent les véhicules trop petits', () => {
  const camionnette = { family: 'camionnette', payloadKg: 800, volumeM3: 3 };
  assert.ok(!vehicleFitsLoad(camionnette, 1700, 2), 'charge de 1,7 t');
  assert.ok(!vehicleFitsLoad(camionnette, 300, 5), 'volume de 5 m³');
  assert.ok(vehicleFitsLoad(camionnette, 300, 2));
});

test('le type de produit reste prioritaire sur la capacité', () => {
  const semi = { family: 'tracteur', trailerType: 'Semi-remorque tautliner', payloadKg: 24000, volumeM3: 90 };
  assert.ok(!productFitsVehicle('Bananes', semi), 'les produits frais exigent le froid');
  assert.ok(productFitsVehicle('Bananes', { family: 'frigorifique', payloadKg: 18000, volumeM3: 60 }));
});
