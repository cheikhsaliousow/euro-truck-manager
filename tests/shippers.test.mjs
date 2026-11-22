/* ============================================================
   Contrôle du catalogue d'expéditeurs.
   Lancement : node --test tests/
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { PRODUCTS } from '../js/data-products.js';
import {
  FAMILIES,
  SECTORS,
  SHIPPERS,
  familyOf,
  pickShipperFor,
  sectorOf,
  shipperHandlesProduct,
  shippersForProduct,
  validateShipperCatalog
} from '../js/shippers.js';

test('le catalogue est cohérent de bout en bout', () => {
  assert.deepEqual(validateShipperCatalog(PRODUCTS), []);
});

test('chaque produit a au moins deux entreprises possibles', () => {
  for (const product of PRODUCTS) {
    const list = shippersForProduct(product.name);
    assert.ok(list.length >= 2, `${product.name} : ${list.length} entreprise(s)`);
  }
});

test('chaque produit possède une famille connue', () => {
  for (const product of PRODUCTS) {
    assert.ok(familyOf(product.name), `${product.name} sans famille`);
  }
});

test('chaque famille a au moins un expéditeur généraliste', () => {
  for (const family of Object.keys(FAMILIES)) {
    const generalist = SHIPPERS.filter(shipper =>
      shipper.families.includes(family)
      && !Array.isArray(shipper.only)
      && !Array.isArray(shipper.exclude)
    );
    assert.ok(generalist.length >= 1, `${family} sans généraliste`);
  }
});

test('chaque entreprise a un secteur affichable et au moins un produit', () => {
  for (const shipper of SHIPPERS) {
    assert.ok(sectorOf(shipper), `${shipper.name} sans libellé de secteur`);
    assert.ok(SECTORS[shipper.sector], `${shipper.name} : secteur ${shipper.sector}`);
    assert.ok(
      PRODUCTS.some(product => shipperHandlesProduct(shipper, product.name)),
      `${shipper.name} ne peut rien expédier`
    );
  }
});

test('les pharmacies ne traitent que la santé et l’hygiène', () => {
  const pharmacies = SHIPPERS.filter(shipper => shipper.sector === 'pharmacie');
  assert.ok(pharmacies.length >= 2);
  for (const pharmacy of pharmacies) {
    assert.deepEqual(pharmacy.families, ['hygiene'], pharmacy.name);
    for (const product of PRODUCTS) {
      if (shipperHandlesProduct(pharmacy, product.name)) {
        assert.equal(familyOf(product.name), 'hygiene', `${pharmacy.name} → ${product.name}`);
      }
    }
  }
});

test('aucune entreprise absurde ne reçoit de bananes', () => {
  const forbidden = [
    'Pharmacie Centrale', 'Laboratoire Sanor', 'Bébé & Co', 'Hygiène Plus',
    'Droguerie du Centre', 'Brasserie du Nord', 'Source Claire',
    'Boucherie Granville', 'Marée Atlantique', 'Circéa', 'Digitalis',
    'Bâtir Ouest', 'Mortier Neuf', 'Granulats Express'
  ];
  const shippers = shippersForProduct('Bananes').map(shipper => shipper.name);
  for (const name of forbidden) {
    assert.ok(!shippers.includes(name), `Bananes proposées par ${name}`);
  }
  assert.ok(shippers.includes('Verdelune'));
  assert.ok(shippers.includes('Vergers de Loire'));
});

test('les spécialistes respectent leurs listes only et exclude', () => {
  const fromagerie = SHIPPERS.find(shipper => shipper.name === 'Fromagerie Belval');
  assert.ok(shipperHandlesProduct(fromagerie, 'Fromage'));
  assert.ok(!shipperHandlesProduct(fromagerie, 'Lait'));
  assert.ok(!shipperHandlesProduct(fromagerie, 'Yaourt'));

  const maree = SHIPPERS.find(shipper => shipper.name === 'Marée Atlantique');
  assert.ok(shipperHandlesProduct(maree, 'Saumon'));
  assert.ok(!shipperHandlesProduct(maree, 'Viande de bœuf'));

  const brasserie = SHIPPERS.find(shipper => shipper.name === 'Brasserie du Nord');
  assert.ok(shipperHandlesProduct(brasserie, 'Bière'));
  assert.ok(!shipperHandlesProduct(brasserie, 'Eau'));

  const droguerie = SHIPPERS.find(shipper => shipper.name === 'Droguerie du Centre');
  assert.ok(shipperHandlesProduct(droguerie, 'Détergent'));
  assert.ok(!shipperHandlesProduct(droguerie, 'Médicaments'));
});

test('les tirages aléatoires restent toujours cohérents', () => {
  for (const product of PRODUCTS) {
    const allowed = new Set(shippersForProduct(product.name).map(shipper => shipper.name));
    for (let i = 0; i < 150; i += 1) {
      const shipper = pickShipperFor(product.name);
      assert.ok(shipper, `${product.name} sans expéditeur`);
      assert.ok(allowed.has(shipper.name), `${product.name} → ${shipper.name} non autorisé`);
      assert.ok(shipperHandlesProduct(shipper, product.name), `${product.name} → ${shipper.name}`);
    }
  }
});

test('les produits frais ne partent pas d’un expéditeur non qualifié', () => {
  const coldFamily = new Set(['produce', 'dairy', 'meat', 'frozen']);
  const coldShippers = new Set([
    'Verdelune', 'Racines & Co', 'Vergers de Loire', 'Fleur de Saison',
    'Sillon d’Or', 'Maison Rouvel', 'Laiterie du Val', 'Fromagerie Belval',
    'Froidcel', 'Boucherie Granville', 'Ferme des Prés', 'Marée Atlantique',
    'Septentrion Cargo', 'Halles & Rives', 'Rive Marchande', 'Arctique Foods',
    'Achemin'
  ]);
  for (const product of PRODUCTS) {
    if (!coldFamily.has(familyOf(product.name))) continue;
    for (const shipper of shippersForProduct(product.name)) {
      assert.ok(coldShippers.has(shipper.name), `${product.name} → ${shipper.name}`);
    }
  }
});
