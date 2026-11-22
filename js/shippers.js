/* ============================================================
   Entreprises expéditrices, secteurs et familles de produits.

   Principe : un contrat n'est proposé que par une entreprise dont
   le métier correspond réellement à la marchandise. Une pharmacie
   n'expédie donc jamais de bananes, une brasserie jamais de
   matériaux, une marée jamais de meubles.

   Trois niveaux de précision :
   1. la famille de produits (produce, dairy, meat, hygiene…) ;
   2. le secteur de l'entreprise (pharmacie, brasserie, BTP…) ;
   3. les listes `only` / `exclude` pour les spécialités fines
      (une fromagerie ne prend que fromage, beurre et crème).

   `validateShipperCatalog()` vérifie l'ensemble du catalogue. Les
   tests de `tests/shippers.test.mjs` s'appuient dessus.
   ============================================================ */

export const FAMILIES = {
  produce: [
    'Ail', 'Ananas', 'Aubergines', 'Avocats', 'Bananes', 'Betteraves', 'Brocoli',
    'Carottes', 'Champignons', 'Citrons', 'Clémentines', 'Courgettes', 'Dattes',
    'Fraises', 'Haricots', 'Kiwis', 'Mangues', 'Oignons', 'Olives', 'Oranges',
    'Papayes', 'Pastèques', 'Poireaux', 'Poivrons', 'Pommes', 'Pommes de terre',
    'Raisin', 'Salade', 'Tomates', 'Fleurs coupées'
  ],
  dairy: ['Lait', 'Beurre', 'Crème fraîche', 'Fromage', 'Yaourt', 'Œufs'],
  meat: [
    'Viande d’agneau', 'Viande de bœuf', 'Viande de porc', 'Viande de poulet',
    'Poisson', 'Saumon', 'Crevettes', 'Moules', 'Huîtres'
  ],
  grocery: [
    'Aliments pour animaux', 'Amandes', 'Arachides', 'Beurre d’arachide',
    'Biscuits', 'Blé', 'Boîtes de conserve', 'Boîtes de sardines', 'Bonbons',
    'Café', 'Céréales petit-déjeuner', 'Chocolat', 'Compotes',
    'Confiture', 'Confiture de raisin', 'Conserves de légumes', 'Épices',
    'Sacs de farine', 'Huile de tournesol', 'Lentilles', 'Lait en poudre',
    'Levure', 'Maïs', 'Miel', 'Mil', 'Moutarde', 'Noisettes', 'Noix', 'Pain',
    'Pâtes', 'Piment', 'Pois chiches', 'Poivre', 'Riz', 'Sel', 'Semoule',
    'Sucre', 'Thé', 'Vinaigre', 'Ketchup', 'Mayonnaise'
  ],
  tobacco: ['Cigarettes'],
  frozen: ['Frites surgelées'],
  beverages: [
    'Bière', 'Boissons énergisantes', 'Eau', 'Jus d’orange', 'Jus de pomme',
    'Jus de raisin', 'Soda', 'Sirop'
  ],
  hygiene: [
    'Dentifrice', 'Déodorant', 'Détergent', 'Lait de corps', 'Masques', 'Gants',
    'Pansements', 'Médicaments', 'Couches', 'Shampooing', 'Savon'
  ],
  textile: [
    'Chaussures', 'Chemises', 'Coton', 'Jeans', 'Linge de lit', 'Manteaux',
    'Rideaux', 'Serviettes', 'T-shirts', 'Tapis'
  ],
  construction: [
    'Briques', 'Câbles électriques', 'Carrelage', 'Clous', 'Colle', 'Enduit',
    'Fer à béton', 'Fenêtres', 'Graviers', 'Laine de verre', 'Parpaings',
    'Planches de bois', 'Portes', 'Poutres métalliques', 'Sacs de ciment',
    'Sacs de plâtre', 'Sable', 'Sanitaires', 'Silicone', 'Tôles', 'Tuiles',
    'Tuyaux PVC', 'Verre plat', 'Piscines hors-sol'
  ],
  industrial: [
    'Batteries', 'Filtres', 'Groupes électrogènes', 'Machines-outils', 'Moteurs',
    'Pièces détachées', 'Pneus', 'Motos', 'Scooters', 'Tondeuses', 'Vélos'
  ],
  electronics: [
    'Appareils photo', 'Composants électroniques', 'Drones', 'Écrans',
    'Imprimantes', 'Ordinateurs portables', 'Serveurs', 'Smartphones',
    'Tablettes', 'Télévisions'
  ],
  furniture: ['Chaises', 'Matelas', 'Meubles en kit', 'Électroménager'],
  animals: ['Bœufs', 'Chameaux', 'Chevaux', 'Chèvres', 'Moutons', 'Porcs', 'Poules'],
  chemicals: ['Engrais', 'Eau de javel', 'Huile moteur', 'Insecticide', 'Pots de peinture'],
  paper: ['Papier toilette', 'Mouchoirs', 'Essuie-tout', 'Livres', 'Fournitures scolaires'],
  leisure: ['Articles de sport', 'Jouets', 'Skis'],
  luxury: [
    'Bijoux', 'Montres', 'Grands crus', 'Sacs de luxe', 'Œuvres d’art',
    'Instruments de musique', 'Parfum', 'Champagne', 'Vin rouge', 'Whisky', 'Rhum'
  ]
};

/* Libellés affichés dans le mail et la fiche de mission. */
export const SECTORS = {
  primeur: { label: 'Primeurs & fruits' },
  cooperative: { label: 'Coopérative agricole' },
  epicerie: { label: 'Épicerie fine' },
  distribution: { label: 'Grande distribution' },
  proximite: { label: 'Supérette de proximité' },
  grossiste: { label: 'Grossiste alimentaire' },
  logistique: { label: 'Logistique contractuelle' },
  laiterie: { label: 'Laiterie' },
  fromagerie: { label: 'Fromagerie' },
  boucherie: { label: 'Boucherie' },
  maree: { label: 'Marée & produits de la mer' },
  froid: { label: 'Chaîne du froid' },
  cerealier: { label: 'Céréales & meunerie' },
  confiserie: { label: 'Confiserie' },
  torrefaction: { label: 'Café & épices' },
  conserverie: { label: 'Conserverie' },
  tabac: { label: 'Tabac' },
  surgeles: { label: 'Surgelés' },
  brasserie: { label: 'Brasserie' },
  source: { label: 'Eaux minérales' },
  boissons: { label: 'Boissons & jus' },
  pharmacie: { label: 'Pharmacie & santé' },
  droguerie: { label: 'Droguerie & entretien' },
  mode: { label: 'Mode & textile' },
  literie: { label: 'Linge de maison' },
  btp: { label: 'Matériaux de construction' },
  bois: { label: 'Bois & menuiserie' },
  granulats: { label: 'Granulats & gros œuvre' },
  industrie: { label: 'Industrie & pièces' },
  mobilite: { label: 'Mobilité & cycles' },
  hightech: { label: 'Électronique & high-tech' },
  informatique: { label: 'Informatique' },
  mobilier: { label: 'Mobilier' },
  elevage: { label: 'Élevage & animaux vivants' },
  chimie: { label: 'Chimie & engrais' },
  papeterie: { label: 'Papier & fournitures' },
  loisirs: { label: 'Sport & loisirs' },
  jouets: { label: 'Jouets' },
  luxe: { label: 'Luxe & art de vivre' },
  vins: { label: 'Vins & spiritueux' },
  joaillerie: { label: 'Joaillerie' },
  art: { label: 'Art & collection' },
  parfumerie: { label: 'Parfumerie' },
  horticulture: { label: 'Horticulture' }
};

/* Référentiels partagés par plusieurs fiches. */
const SEA_PRODUCTS = ['Poisson', 'Saumon', 'Crevettes', 'Moules', 'Huîtres'];
const FRUIT_PRODUCTS = [
  'Ananas', 'Avocats', 'Bananes', 'Citrons', 'Clémentines', 'Dattes', 'Fraises',
  'Kiwis', 'Mangues', 'Olives', 'Papayes', 'Pastèques', 'Pommes', 'Raisin'
];
const VEGETABLE_PRODUCTS = [
  'Ail', 'Aubergines', 'Betteraves', 'Brocoli', 'Carottes', 'Champignons',
  'Courgettes', 'Haricots', 'Oignons', 'Poireaux', 'Poivrons',
  'Pommes de terre', 'Salade', 'Tomates'
];
const SWEET_PRODUCTS = [
  'Biscuits', 'Bonbons', 'Chocolat', 'Compotes', 'Confiture',
  'Confiture de raisin', 'Miel', 'Sucre'
];
const BAKERY_PRODUCTS = [
  'Blé', 'Céréales petit-déjeuner', 'Levure', 'Maïs', 'Pain', 'Pâtes', 'Riz',
  'Sacs de farine', 'Semoule'
];
const SPICE_PRODUCTS = ['Café', 'Épices', 'Piment', 'Poivre', 'Thé'];
const CANNED_PRODUCTS = [
  'Boîtes de conserve', 'Boîtes de sardines', 'Conserves de légumes',
  'Huile de tournesol', 'Ketchup', 'Mayonnaise', 'Moutarde', 'Vinaigre'
];
const JUICE_PRODUCTS = [
  'Boissons énergisantes', 'Jus d’orange', 'Jus de pomme', 'Jus de raisin',
  'Sirop', 'Soda'
];
const PHARMA_PRODUCTS = [
  'Couches', 'Dentifrice', 'Déodorant', 'Gants', 'Lait de corps', 'Masques',
  'Médicaments', 'Pansements', 'Savon', 'Shampooing'
];
const MEDICINE_PRODUCTS = ['Gants', 'Masques', 'Médicaments', 'Pansements'];
const BABY_PRODUCTS = ['Couches', 'Lait de corps', 'Savon', 'Shampooing'];
const CLEANING_PRODUCTS = ['Détergent', 'Eau de javel', 'Insecticide', 'Pots de peinture', 'Savon'];
const BEDDING_PRODUCTS = ['Linge de lit', 'Rideaux', 'Serviettes', 'Tapis'];
const FASHION_PRODUCTS = ['Chaussures', 'Chemises', 'Coton', 'Jeans', 'Manteaux', 'T-shirts'];
const BULK_PRODUCTS = [
  'Briques', 'Carrelage', 'Fer à béton', 'Graviers', 'Parpaings', 'Sable',
  'Sacs de ciment', 'Tôles', 'Tuiles'
];
const CARPENTRY_PRODUCTS = [
  'Câbles électriques', 'Colle', 'Fenêtres', 'Laine de verre', 'Planches de bois',
  'Portes', 'Sanitaires', 'Silicone', 'Tuyaux PVC', 'Verre plat'
];
const MECHANIC_PRODUCTS = ['Batteries', 'Filtres', 'Moteurs', 'Pièces détachées', 'Pneus'];
const CYCLE_PRODUCTS = ['Motos', 'Pneus', 'Scooters', 'Vélos'];
const AGRI_EQUIPMENT_PRODUCTS = ['Groupes électrogènes', 'Machines-outils', 'Tondeuses'];
const IT_PRODUCTS = [
  'Composants électroniques', 'Imprimantes', 'Ordinateurs portables', 'Serveurs',
  'Smartphones', 'Tablettes'
];
const IMAGE_PRODUCTS = ['Appareils photo', 'Drones', 'Écrans', 'Télévisions'];
const LARGE_ANIMALS = ['Bœufs', 'Chameaux', 'Chevaux'];
const WINE_PRODUCTS = ['Champagne', 'Grands crus', 'Rhum', 'Vin rouge', 'Whisky'];
const JEWELRY_PRODUCTS = ['Bijoux', 'Montres'];

export const SHIPPERS = [
  /* ── Fruits, légumes, horticulture ── */
  { name: 'Verdelune', sector: 'primeur', families: ['produce'] },
  {
    name: 'Racines & Co', sector: 'primeur', families: ['produce'],
    only: VEGETABLE_PRODUCTS
  },
  {
    name: 'Vergers de Loire', sector: 'primeur', families: ['produce'],
    only: FRUIT_PRODUCTS
  },
  {
    name: 'Fleur de Saison', sector: 'horticulture', families: ['produce'],
    only: ['Fleurs coupées']
  },
  { name: 'Sillon d’Or', sector: 'cooperative', families: ['produce', 'grocery'] },
  { name: 'Maison Rouvel', sector: 'epicerie', families: ['produce', 'dairy', 'grocery'] },

  /* ── Produits laitiers et viandes ── */
  { name: 'Laiterie du Val', sector: 'laiterie', families: ['dairy'] },
  {
    name: 'Fromagerie Belval', sector: 'fromagerie', families: ['dairy'],
    only: ['Beurre', 'Crème fraîche', 'Fromage']
  },
  { name: 'Froidcel', sector: 'froid', families: ['dairy', 'frozen', 'meat'] },
  {
    name: 'Boucherie Granville', sector: 'boucherie', families: ['meat'],
    exclude: SEA_PRODUCTS
  },
  {
    name: 'Ferme des Prés', sector: 'boucherie', families: ['meat'],
    exclude: SEA_PRODUCTS
  },
  {
    name: 'Marée Atlantique', sector: 'maree', families: ['meat'],
    only: SEA_PRODUCTS
  },

  /* ── Épicerie et grande distribution ── */
  {
    name: 'Septentrion Cargo', sector: 'grossiste',
    families: ['dairy', 'grocery', 'beverages', 'frozen', 'tobacco']
  },
  {
    name: 'Halles & Rives', sector: 'distribution',
    families: ['produce', 'dairy', 'grocery', 'beverages', 'hygiene', 'frozen', 'paper']
  },
  {
    name: 'Rive Marchande', sector: 'proximite',
    families: ['produce', 'dairy', 'grocery', 'beverages', 'hygiene', 'paper', 'tobacco']
  },
  {
    name: 'Moulin du Nord', sector: 'cerealier', families: ['grocery'],
    only: BAKERY_PRODUCTS
  },
  { name: 'Comptoir des Saveurs', sector: 'epicerie', families: ['grocery'] },
  {
    name: 'Confiserie d’Or', sector: 'confiserie', families: ['grocery'],
    only: SWEET_PRODUCTS
  },
  {
    name: 'Café Ristretto', sector: 'torrefaction', families: ['grocery'],
    only: SPICE_PRODUCTS
  },
  {
    name: 'Conserverie du Littoral', sector: 'conserverie', families: ['grocery'],
    only: CANNED_PRODUCTS
  },
  {
    name: 'Aliments du Bétail', sector: 'cooperative', families: ['grocery'],
    only: ['Aliments pour animaux']
  },
  { name: 'Tabacoop', sector: 'tabac', families: ['tobacco'] },

  /* ── Surgelés, boissons ── */
  { name: 'Arctique Foods', sector: 'surgeles', families: ['frozen'] },
  {
    name: 'Brasserie du Nord', sector: 'brasserie', families: ['beverages'],
    only: ['Bière']
  },
  {
    name: 'Source Claire', sector: 'source', families: ['beverages'],
    only: ['Eau']
  },
  {
    name: 'Jus du Verger', sector: 'boissons', families: ['beverages'],
    only: JUICE_PRODUCTS
  },
  { name: 'Comptoir des Boissons', sector: 'boissons', families: ['beverages'] },

  /* ── Hygiène, pharmacie, entretien ── */
  {
    name: 'Pharmacie Centrale', sector: 'pharmacie', families: ['hygiene'],
    exclude: ['Détergent']
  },
  {
    name: 'Laboratoire Sanor', sector: 'pharmacie', families: ['hygiene'],
    only: MEDICINE_PRODUCTS
  },
  {
    name: 'Droguerie du Centre', sector: 'droguerie',
    families: ['hygiene', 'chemicals'], only: CLEANING_PRODUCTS
  },
  {
    name: 'Bébé & Co', sector: 'pharmacie', families: ['hygiene'],
    only: BABY_PRODUCTS
  },
  { name: 'Hygiène Plus', sector: 'droguerie', families: ['hygiene'] },

  /* ── Textile et maison ── */
  { name: 'Trame & Fil', sector: 'mode', families: ['textile'] },
  { name: 'Atelier du Nord', sector: 'mode', families: ['textile'] },
  {
    name: 'Linge de Maison', sector: 'literie', families: ['textile'],
    only: BEDDING_PRODUCTS
  },
  {
    name: 'Coton & Cie', sector: 'mode', families: ['textile'],
    only: FASHION_PRODUCTS
  },

  /* ── Construction et industrie ── */
  { name: 'Bâtir Ouest', sector: 'btp', families: ['construction', 'industrial'] },
  { name: 'Mortier Neuf', sector: 'btp', families: ['construction'] },
  { name: 'Boisclair', sector: 'bois', families: ['construction', 'furniture'] },
  { name: 'Minéralis', sector: 'chimie', families: ['chemicals', 'construction'] },
  {
    name: 'Granulats Express', sector: 'granulats', families: ['construction'],
    only: BULK_PRODUCTS
  },
  {
    name: 'Menuiserie Dufresne', sector: 'bois', families: ['construction'],
    only: CARPENTRY_PRODUCTS
  },
  { name: 'Mécavia', sector: 'industrie', families: ['industrial'] },
  {
    name: 'Pièces & Moteurs', sector: 'industrie', families: ['industrial'],
    only: MECHANIC_PRODUCTS
  },
  {
    name: 'Cycles & Motos', sector: 'mobilite', families: ['industrial'],
    only: CYCLE_PRODUCTS
  },
  {
    name: 'Agri-Mat', sector: 'industrie', families: ['industrial'],
    only: AGRI_EQUIPMENT_PRODUCTS
  },

  /* ── Électronique et mobilier ── */
  { name: 'Circéa', sector: 'hightech', families: ['electronics'] },
  {
    name: 'Digitalis', sector: 'informatique', families: ['electronics'],
    only: IT_PRODUCTS
  },
  {
    name: 'Studio Image', sector: 'hightech', families: ['electronics'],
    only: IMAGE_PRODUCTS
  },
  { name: 'TechNova', sector: 'hightech', families: ['electronics'] },
  { name: 'Maison Comble', sector: 'mobilier', families: ['furniture'] },
  {
    name: 'Literie Confort', sector: 'mobilier', families: ['furniture'],
    only: ['Matelas']
  },
  {
    name: 'ÉlectroConfort', sector: 'mobilier', families: ['furniture'],
    only: ['Électroménager']
  },

  /* ── Animaux et chimie ── */
  { name: 'Prairial Transit', sector: 'elevage', families: ['animals'] },
  { name: 'Élevage & Compagnie', sector: 'elevage', families: ['animals'] },
  {
    name: 'Ranch du Sud', sector: 'elevage', families: ['animals'],
    only: LARGE_ANIMALS
  },
  { name: 'Phytalis', sector: 'chimie', families: ['chemicals'] },
  { name: 'Chimie Rhénane', sector: 'chimie', families: ['chemicals'] },

  /* ── Papier, loisirs, luxe ── */
  { name: 'Papier Volant', sector: 'papeterie', families: ['paper'] },
  { name: 'Papeterie du Centre', sector: 'papeterie', families: ['paper'] },
  { name: 'Sport & Plein Air', sector: 'loisirs', families: ['leisure'] },
  {
    name: 'Jouet Club', sector: 'jouets', families: ['leisure'],
    only: ['Jouets']
  },
  {
    name: 'Altitude Sports', sector: 'loisirs', families: ['leisure'],
    only: ['Articles de sport', 'Skis']
  },
  { name: 'Maison Éclat', sector: 'luxe', families: ['luxury'] },
  { name: 'Comptoir du Luxe', sector: 'luxe', families: ['luxury'] },
  {
    name: 'Cave du Cep', sector: 'vins', families: ['luxury'],
    only: WINE_PRODUCTS
  },
  {
    name: 'Joaillerie Vermeil', sector: 'joaillerie', families: ['luxury'],
    only: JEWELRY_PRODUCTS
  },
  {
    name: 'Galerie d’Art', sector: 'art', families: ['luxury'],
    only: ['Œuvres d’art']
  },
  {
    name: 'Parfumerie Flora', sector: 'parfumerie', families: ['luxury'],
    only: ['Parfum']
  },

  /* ── Logistique multi-secteurs : jamais de produits frais non maîtrisés ── */
  {
    name: 'Cime Logistique', sector: 'logistique',
    families: ['grocery', 'textile', 'industrial', 'electronics', 'beverages', 'paper', 'tobacco']
  },
  {
    name: 'Achemin', sector: 'logistique',
    families: ['grocery', 'hygiene', 'textile', 'electronics', 'beverages', 'frozen', 'paper', 'tobacco']
  }
];

const PRODUCT_FAMILY = new Map();
const PRODUCT_NAMES = new Set();
for (const [family, products] of Object.entries(FAMILIES)) {
  for (const product of products) {
    if (!PRODUCT_FAMILY.has(product)) PRODUCT_FAMILY.set(product, family);
    PRODUCT_NAMES.add(product);
  }
}

export function familyOf(productName) {
  return PRODUCT_FAMILY.get(productName) || null;
}

export function sectorOf(shipper) {
  const sector = SECTORS[shipper && shipper.sector];
  return sector ? sector.label : '';
}

/* Une entreprise accepte-t-elle ce produit ?
   La famille doit correspondre, puis les listes `only` / `exclude`
   tranchent les spécialités. */
export function shipperHandlesProduct(shipper, productName) {
  if (!shipper) return false;
  const family = familyOf(productName);
  if (!family || !shipper.families.includes(family)) return false;
  if (Array.isArray(shipper.only) && !shipper.only.includes(productName)) return false;
  if (Array.isArray(shipper.exclude) && shipper.exclude.includes(productName)) return false;
  return true;
}

export function shippersForProduct(productName) {
  const family = familyOf(productName);
  if (!family) return SHIPPERS;
  const familyShippers = SHIPPERS.filter(shipper => shipper.families.includes(family));
  const matching = familyShippers.filter(shipper => shipperHandlesProduct(shipper, productName));
  /* Repli de sécurité : la famille entière plutôt qu'aucun client. */
  return matching.length ? matching : familyShippers.length ? familyShippers : SHIPPERS;
}

function weightOf(shipper) {
  let weight = 1;
  if (Array.isArray(shipper.only)) weight += 2.5; /* spécialiste du produit */
  if (shipper.families.length === 1) weight += 0.75;
  return weight;
}

/* Choisit une entreprise en favorisant les spécialistes du produit. */
export function pickShipperFor(productName) {
  const list = shippersForProduct(productName);
  if (!list.length) return null;
  const total = list.reduce((sum, shipper) => sum + weightOf(shipper), 0);
  let roll = Math.random() * total;
  for (const shipper of list) {
    roll -= weightOf(shipper);
    if (roll <= 0) return shipper;
  }
  return list[list.length - 1];
}

export function pickShipper(productName) {
  const shipper = pickShipperFor(productName);
  return shipper ? shipper.name : 'Client';
}

/* ── Contrôle qualité du catalogue ──
   Retourne [] si tout est cohérent, sinon une liste lisible. */
export function validateShipperCatalog(products = []) {
  const errors = [];
  const productNames = new Set(products.map(product => product.name));
  const names = new Set();

  for (const shipper of SHIPPERS) {
    if (names.has(shipper.name)) errors.push(`Doublon d'entreprise : ${shipper.name}`);
    names.add(shipper.name);
    if (!SECTORS[shipper.sector]) {
      errors.push(`${shipper.name} : secteur inconnu « ${shipper.sector} »`);
    }
    if (!Array.isArray(shipper.families) || !shipper.families.length) {
      errors.push(`${shipper.name} : aucune famille de produits`);
      continue;
    }
    for (const family of shipper.families) {
      if (!FAMILIES[family]) errors.push(`${shipper.name} : famille inconnue « ${family} »`);
    }
    for (const field of ['only', 'exclude']) {
      if (!Array.isArray(shipper[field])) continue;
      for (const productName of shipper[field]) {
        if (products.length && !productNames.has(productName)) {
          errors.push(`${shipper.name} : produit inconnu dans ${field} « ${productName} »`);
          continue;
        }
        const family = PRODUCT_FAMILY.get(productName);
        if (family && !shipper.families.includes(family)) {
          errors.push(`${shipper.name} : ${field} « ${productName} » hors de ses familles`);
        }
      }
    }
    if (products.length && !products.some(product => shipperHandlesProduct(shipper, product.name))) {
      errors.push(`${shipper.name} : ne peut expédier aucun produit du catalogue`);
    }
  }

  if (products.length) {
    for (const product of products) {
      const family = PRODUCT_FAMILY.get(product.name);
      if (!family) {
        errors.push(`Produit sans famille : ${product.name}`);
        continue;
      }
      const matching = shippersForProduct(product.name);
      if (matching.length < 2) {
        errors.push(`Produit avec moins de 2 clients possibles : ${product.name} (${matching.length})`);
      }
    }
  }

  return errors;
}
