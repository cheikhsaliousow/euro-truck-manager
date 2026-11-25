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
  oversize: 'Hors gabarit / convoi exceptionnel',
  liquid: 'Liquides en vrac',
  adr: 'Produits chimiques (ADR)',
  adr_packaged: 'Produits chimiques conditionnés',
  adr_bulk: 'Produits chimiques en vrac',
  adr_liquid: 'Produits chimiques liquides'
};

/* Matériaux de chantier livrés en vrac : la benne est obligatoire. */
const BULK_PRODUCTS = new Set([
  'Sable', 'Graviers', 'Briques', 'Carrelage', 'Parpaings', 'Tuiles',
  'Fer à béton', 'Tôles', 'Poutres métalliques', 'Sacs de ciment',
  'Sacs de plâtre', 'Enduit', 'Clous', 'Sanitaires', 'Planches de bois',
  'Laine de verre', 'Piscines hors-sol'
]);

/* Grands éléments fragiles : benne ou convoi exceptionnel, jamais une camionnette. */
const OVERSIZE_PRODUCTS = new Set([
  'Fenêtres', 'Verre plat', 'Groupes électrogènes', 'Machines-outils',
  'Moteurs', 'Piscines hors-sol', 'Poutres métalliques'
]);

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

function categoryClasses(product) {
  const category = String(product && product.category || 'general');
  if (category === 'frais') return ['fresh'];
  if (category === 'animaux') return ['animal'];
  if (category === 'fragile') return ['fragile'];
  if (category === 'adr') return ['adr'];
  if (category === 'express') return ['express'];
  if (category === 'hors_gabarit') return ['oversize'];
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
  if (OVERSIZE_PRODUCTS.has(name)) {
    classes.delete('general');
    classes.delete('fragile');
    classes.add('oversize');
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
       palettes, colis fragiles, vrac conditionné et hors gabarit. */
    return ['general', 'fragile', 'express', 'bulk', 'oversize', 'adr_packaged'];
  }
  switch (spec.family) {
    case 'camionnette':
      return ['general', 'fragile', 'express'];
    case 'fourgon':
      return ['general', 'fragile', 'express', 'adr_packaged'];
    case 'benne':
      return ['bulk', 'oversize', 'adr_bulk'];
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
  if (has('bulk', 'adr_bulk')) labels.push('Benne ou semi-remorque adaptée');
  if (has('oversize')) labels.push('Benne ou convoi exceptionnel');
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
