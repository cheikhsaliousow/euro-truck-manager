/* ============================================================
   Règles de transport : quel produit peut monter dans quel
   véhicule. Ces règles sont volontairement explicites : un produit
   lourd ou en vrac ne doit jamais apparaître sur une camionnette.
   ============================================================ */

import { PRODUCTS } from './data-products.js';

const PRODUCTS_BY_NAME = new Map(PRODUCTS.map(product => [product.name, product]));

function resolveProduct(product) {
  if (typeof product !== 'string') return product;
  return PRODUCTS_BY_NAME.get(product) || { name: product, category: 'general' };
}

/* Classes de transport utilisées par les offres. */
export const TRANSPORT_CLASSES = {
  general: 'Marchandises générales',
  fragile: 'Marchandises fragiles',
  express: 'Colis express',
  fresh: 'Produits frais ou surgelés',
  animal: 'Animaux vivants',
  bulk: 'Vrac et matériaux',
  liquid: 'Liquides en vrac',
  adr: 'Produits chimiques (ADR)',
  adr_packaged: 'Produits chimiques conditionnés',
  adr_bulk: 'Produits chimiques en vrac',
  adr_liquid: 'Produits chimiques liquides'
};

/* Matériaux réellement en vrac, chargés à la pelle ou au godet :
   seuls ceux-là exigent une benne. Les produits conditionnés (sacs,
   palettes, kits, matériel) restent dans les véhicules fermés. */
const BULK_PRODUCTS = new Set([
  'Sable', 'Graviers', 'Engrais'
]);

/* Les grands éléments ne sont plus assimilés à du vrac : une piscine,
   des fenêtres ou une machine-outil voyagent conditionnés, dans un
   véhicule fermé adapté à leur poids et à leur volume. */

/* Liquides réellement transportables en citerne. Les produits embouteillés
   ou conditionnés restent autorisés dans les véhicules fermés. */
const LIQUID_PRODUCTS = new Set([
  'Lait', 'Crème fraîche', 'Jus d’orange', 'Jus de pomme', 'Jus de raisin',
  'Eau', 'Huile de tournesol', 'Sirop', 'Vin rouge', 'Vinaigre'
]);

const ADR_LIQUID_PRODUCTS = new Set([
  'Eau de javel', 'Huile moteur', 'Insecticide'
]);

const ADR_PACKAGED_PRODUCTS = new Set([
  'Batteries', 'Pots de peinture', 'Insecticide'
]);

const ADR_BULK_PRODUCTS = new Set(['Engrais']);

/* Petits colis à forte valeur ou à délai critique : ils peuvent
   emprunter la voie express en plus de leur catégorie d'origine. */
const EXPRESS_PRODUCTS = new Set([
  'Médicaments', 'Pansements', 'Masques', 'Smartphones',
  'Ordinateurs portables', 'Tablettes', 'Composants électroniques',
  'Appareils photo'
]);

function categoryClasses(product) {
  const category = String(product && product.category || 'general');
  if (category === 'frais') return ['fresh'];
  if (category === 'animaux') return ['animal'];
  if (category === 'fragile') return ['fragile'];
  if (category === 'adr') return ['adr'];
  if (category === 'express') return ['express'];
  return ['general'];
}

/* Classes autorisées pour un produit donné. Un produit peut avoir
   plusieurs classes (lait = frais + liquide, par exemple). */
export function productTransportClasses(product) {
  const resolved = resolveProduct(product);
  const name = resolved && resolved.name;
  const classes = new Set(categoryClasses(resolved));

  if (BULK_PRODUCTS.has(name)) {
    classes.delete('general');
    classes.delete('fragile');
    classes.add('bulk');
  }
  if (LIQUID_PRODUCTS.has(name)) classes.add('liquid');
  if (ADR_LIQUID_PRODUCTS.has(name)) {
    classes.delete('adr');
    classes.add('adr_liquid');
  }
  if (ADR_PACKAGED_PRODUCTS.has(name)) classes.add('adr_packaged');
  if (ADR_BULK_PRODUCTS.has(name)) {
    classes.delete('adr');
    classes.add('adr_bulk');
  }
  if (EXPRESS_PRODUCTS.has(name)) classes.add('express');
  return Array.from(classes);
}

export function productNeedsLabel(product) {
  const classes = productTransportClasses(product);
  return classes.map(item => TRANSPORT_CLASSES[item] || item).join(' · ');
}

/* Capacités selon le véhicule réellement attelé. */
export function vehicleCapabilities(spec) {
  if (!spec) return [];
  if (spec.family === 'tracteur') {
    if (!spec.trailerType) return [];
    const type = String(spec.trailerType).toLowerCase();
    if (type.includes('frigor')) return ['fresh', 'general', 'fragile'];
    if (type.includes('bétaill') || type.includes('betail')) return ['animal'];
    if (type.includes('citerne')) return ['liquid', 'adr_liquid'];
    /* Semi-remorque plateau / tautliner : marchandises générales,
       palettes et colis conditionnés. Le vrac reste à la benne. */
    return ['general', 'fragile', 'express', 'adr_packaged'];
  }
  switch (spec.family) {
    case 'camionnette':
      return ['general', 'fragile', 'express'];
    case 'fourgon':
      return ['general', 'fragile', 'express', 'adr_packaged'];
    case 'benne':
      return ['bulk', 'adr_bulk'];
    case 'frigorifique':
      return ['fresh', 'general', 'fragile'];
    case 'citerne':
      return ['liquid', 'adr_liquid'];
    default:
      return ['general'];
  }
}

/* Types de véhicules qui peuvent prendre ce produit, pour l'afficher
   clairement dans le marché. La capacité réellement demandée (poids et
   volume) est précisée à part, car un même produit peut voyager en
   camionnette comme en semi-remorque selon la quantité commandée. */
export function vehicleRequirementLabelForProduct(product) {
  const classes = productTransportClasses(product);
  const labels = [];
  const has = (...items) => items.some(item => classes.includes(item));
  if (has('general', 'fragile', 'express', 'adr_packaged')) {
    labels.push('Camionnette, fourgon ou semi-remorque');
  }
  if (has('fresh')) labels.push('Frigorifique ou semi frigorifique');
  if (has('animal')) labels.push('Bétaillère ou semi bétaillère');
  if (has('liquid', 'adr_liquid')) labels.push('Citerne ou semi citerne');
  if (has('adr_bulk')) labels.push('Benne ADR');
  else if (has('bulk')) labels.push('Benne');
  return labels.length ? labels.join(' · ') : 'Véhicule adapté';
}

export function productFitsVehicle(product, spec) {
  const capabilities = vehicleCapabilities(spec);
  if (!capabilities.length) return false;
  return productTransportClasses(resolveProduct(product)).some(item => capabilities.includes(item));
}

/* Capacité réelle : poids et volume. Un véhicule plus grand que la
   commande reste autorisé, c'est un choix du joueur. */
export function vehicleFitsLoad(spec, weightKg, volumeM3) {
  if (!spec) return false;
  return (Number(spec.payloadKg) || 0) >= (Number(weightKg) || 0)
    && (Number(spec.volumeM3) || 0) >= (Number(volumeM3) || 0);
}

export function vehicleRequirementLabel(spec) {
  if (!spec) return 'Véhicule incompatible';
  if (spec.family === 'tracteur') {
    const type = String(spec.trailerType || '').toLowerCase();
    if (type.includes('frigor')) return 'Tracteur + remorque frigorifique';
    if (type.includes('bétaill') || type.includes('betail')) return 'Tracteur + bétaillère';
    if (type.includes('citerne')) return 'Tracteur + citerne';
    return 'Tracteur + remorque';
  }
  return ({
    camionnette: 'Camionnette',
    fourgon: 'Fourgon',
    benne: 'Camion benne',
    frigorifique: 'Camion frigorifique',
    citerne: 'Citerne'
  })[spec.family] || 'Véhicule';
}
