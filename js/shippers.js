/* ============================================================
   Entreprises expéditrices et familles de produits.
   Chaque entreprise ne propose que des produits cohérents avec
   son activité (électronique, agroalimentaire, bâtiment…).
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

export const SHIPPERS = [
  { name: 'Verdelune', families: ['produce', 'dairy', 'grocery', 'frozen'] },
  { name: 'Sillon d’Or', families: ['produce', 'grocery', 'animals'] },
  { name: 'Racines & Co', families: ['produce', 'frozen'] },
  { name: 'Maison Rouvel', families: ['produce', 'dairy', 'meat'] },
  { name: 'Froidcel', families: ['dairy', 'meat', 'frozen'] },
  { name: 'Prairial Transit', families: ['animals'] },
  { name: 'Septentrion Cargo', families: ['grocery', 'beverages', 'hygiene', 'tobacco'] },
  { name: 'Halles & Rives', families: ['grocery', 'hygiene', 'textile', 'electronics', 'furniture', 'paper', 'leisure', 'beverages', 'tobacco'] },
  { name: 'Rive Marchande', families: ['grocery', 'hygiene', 'textile', 'electronics', 'furniture', 'paper', 'leisure', 'beverages', 'tobacco'] },
  { name: 'Bâtir Ouest', families: ['construction', 'industrial'] },
  { name: 'Mortier Neuf', families: ['construction'] },
  { name: 'Boisclair', families: ['construction', 'furniture'] },
  { name: 'Minéralis', families: ['chemicals', 'construction'] },
  { name: 'Phytalis', families: ['chemicals'] },
  { name: 'Mécavia', families: ['industrial'] },
  { name: 'Circéa', families: ['electronics'] },
  { name: 'Trame & Fil', families: ['textile'] },
  { name: 'Papier Volant', families: ['paper'] },
  { name: 'Maison Éclat', families: ['luxury'] },
  { name: 'Cime Logistique', families: ['grocery', 'textile', 'industrial', 'electronics', 'beverages', 'tobacco'] },
  { name: 'Achemin', families: ['grocery', 'hygiene', 'textile', 'electronics', 'beverages', 'frozen', 'paper', 'tobacco'] }
];

const PRODUCT_FAMILY = new Map();
for (const [family, products] of Object.entries(FAMILIES)) {
  for (const product of products) {
    if (!PRODUCT_FAMILY.has(product)) PRODUCT_FAMILY.set(product, family);
  }
}

export function familyOf(productName) {
  return PRODUCT_FAMILY.get(productName) || null;
}

export function shippersForProduct(productName) {
  const family = familyOf(productName);
  if (!family) return SHIPPERS;
  const list = SHIPPERS.filter(shipper => shipper.families.includes(family));
  return list.length ? list : SHIPPERS;
}

export function pickShipper(productName) {
  const list = shippersForProduct(productName);
  return list[Math.floor(Math.random() * list.length)].name;
}
