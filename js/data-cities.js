/* ============================================================
   Villes du jeu — France + Europe
   Villes françaises extraites de Euro Coach Manager (data.js).
   Villes européennes : cities-europe.js (coordonnées réelles).
   ============================================================ */
import { EUROPE_CITIES } from './cities-europe.js';

const FRENCH_CITIES = [
  /* ── Villes historiques ── */
  { name: 'Lille',      coords: [50.6292, 3.0573], region: 'Hauts-de-France',            color: '#6366f1' },
  { name: 'Paris',      coords: [48.8566, 2.3522], region: 'Île-de-France',              color: '#6366f1', capital: true },
  { name: 'Strasbourg', coords: [48.5734, 7.7521], region: 'Grand Est',                  color: '#f59e0b' },
  { name: 'Rennes',     coords: [48.1173, -1.6778], region: 'Bretagne',                  color: '#10b981' },
  { name: 'Nantes',     coords: [47.2184, -1.5536], region: 'Pays de la Loire',          color: '#10b981' },
  { name: 'Bordeaux',   coords: [44.8378, -0.5792], region: 'Nouvelle-Aquitaine',        color: '#f59e0b' },
  { name: 'Lyon',       coords: [45.7640, 4.8357], region: 'Auvergne-Rhône-Alpes',       color: '#f43f5e' },
  { name: 'Toulouse',   coords: [43.6047, 1.4442], region: 'Occitanie',                  color: '#f43f5e' },
  { name: 'Marseille',  coords: [43.2965, 5.3698], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },

  /* ── Hauts-de-France ── */
  { name: 'Amiens',     coords: [49.8941, 2.2958], region: 'Hauts-de-France',            color: '#6366f1' },
  { name: 'Calais',     coords: [50.9513, 1.8587], region: 'Hauts-de-France',            color: '#6366f1' },

  /* ── Normandie ── */
  { name: 'Rouen',      coords: [49.4431, 1.0993], region: 'Normandie',                  color: '#ec4899' },
  { name: 'Caen',       coords: [49.1829, -0.3707], region: 'Normandie',                 color: '#ec4899' },
  { name: 'Le Havre',   coords: [49.4944, 0.1079], region: 'Normandie',                  color: '#ec4899' },

  /* ── Grand Est ── */
  { name: 'Reims',      coords: [49.2583, 4.0317], region: 'Grand Est',                  color: '#f59e0b' },
  { name: 'Metz',       coords: [49.1193, 6.1757], region: 'Grand Est',                  color: '#f59e0b' },
  { name: 'Nancy',      coords: [48.6921, 6.1844], region: 'Grand Est',                  color: '#f59e0b' },
  { name: 'Mulhouse',   coords: [47.7508, 7.3359], region: 'Grand Est',                  color: '#f59e0b' },
  { name: 'Troyes',     coords: [48.2973, 4.0744], region: 'Grand Est',                  color: '#f59e0b' },

  /* ── Bretagne ── */
  { name: 'Brest',      coords: [48.3904, -4.4861], region: 'Bretagne',                  color: '#10b981' },
  { name: 'Quimper',    coords: [47.9960, -4.1024], region: 'Bretagne',                  color: '#10b981' },
  { name: 'Lorient',    coords: [47.7482, -3.3702], region: 'Bretagne',                  color: '#10b981' },
  { name: 'Vannes',     coords: [47.6587, -2.7603], region: 'Bretagne',                  color: '#10b981' },
  { name: 'Saint-Malo', coords: [48.6493, -2.0257], region: 'Bretagne',                  color: '#10b981' },

  /* ── Pays de la Loire ── */
  { name: 'Angers',     coords: [47.4784, -0.5632], region: 'Pays de la Loire',          color: '#10b981' },
  { name: 'Le Mans',    coords: [48.0061, 0.1996], region: 'Pays de la Loire',           color: '#10b981' },
  { name: 'Laval',      coords: [48.0698, -0.7669], region: 'Pays de la Loire',          color: '#10b981' },
  { name: 'La Roche-sur-Yon', coords: [46.6705, -1.4260], region: 'Pays de la Loire',    color: '#10b981' },

  /* ── Centre-Val de Loire ── */
  { name: 'Tours',      coords: [47.3941, 0.6848], region: 'Centre-Val de Loire',        color: '#0ea5e9' },
  { name: 'Orléans',    coords: [47.9029, 1.9093], region: 'Centre-Val de Loire',        color: '#0ea5e9' },
  { name: 'Bourges',    coords: [47.0810, 2.3988], region: 'Centre-Val de Loire',        color: '#0ea5e9' },
  { name: 'Blois',      coords: [47.5861, 1.3359], region: 'Centre-Val de Loire',        color: '#0ea5e9' },

  /* ── Bourgogne-Franche-Comté ── */
  { name: 'Dijon',      coords: [47.3220, 5.0415], region: 'Bourgogne-Franche-Comté',    color: '#8b5cf6' },
  { name: 'Besançon',   coords: [47.2378, 6.0241], region: 'Bourgogne-Franche-Comté',    color: '#8b5cf6' },
  { name: 'Belfort',    coords: [47.6397, 6.8638], region: 'Bourgogne-Franche-Comté',    color: '#8b5cf6' },
  { name: 'Auxerre',    coords: [47.7982, 3.5735], region: 'Bourgogne-Franche-Comté',    color: '#8b5cf6' },

  /* ── Nouvelle-Aquitaine ── */
  { name: 'Poitiers',   coords: [46.5802, 0.3404], region: 'Nouvelle-Aquitaine',        color: '#f59e0b' },
  { name: 'Limoges',    coords: [45.8336, 1.2611], region: 'Nouvelle-Aquitaine',         color: '#f59e0b' },
  { name: 'La Rochelle', coords: [46.1603, -1.1511], region: 'Nouvelle-Aquitaine',       color: '#f59e0b' },
  { name: 'Pau',        coords: [43.2951, -0.3708], region: 'Nouvelle-Aquitaine',        color: '#f59e0b' },
  { name: 'Bayonne',    coords: [43.4929, -1.4748], region: 'Nouvelle-Aquitaine',        color: '#f59e0b' },
  { name: 'Angoulême',  coords: [45.6484, 0.1562], region: 'Nouvelle-Aquitaine',         color: '#f59e0b' },

  /* ── Auvergne-Rhône-Alpes ── */
  { name: 'Clermont-Ferrand', coords: [45.7772, 3.0870], region: 'Auvergne-Rhône-Alpes', color: '#f43f5e' },
  { name: 'Saint-Étienne',    coords: [45.4397, 4.3872], region: 'Auvergne-Rhône-Alpes', color: '#f43f5e' },
  { name: 'Grenoble',   coords: [45.1885, 5.7245], region: 'Auvergne-Rhône-Alpes',       color: '#f43f5e' },
  { name: 'Annecy',     coords: [45.8992, 6.1294], region: 'Auvergne-Rhône-Alpes',       color: '#f43f5e' },
  { name: 'Chambéry',   coords: [45.5646, 5.9178], region: 'Auvergne-Rhône-Alpes',       color: '#f43f5e' },
  { name: 'Valence',    coords: [44.9334, 4.8924], region: 'Auvergne-Rhône-Alpes',       color: '#f43f5e' },

  /* ── Occitanie ── */
  { name: 'Montpellier', coords: [43.6108, 3.8767], region: 'Occitanie',                 color: '#f43f5e' },
  { name: 'Nîmes',      coords: [43.8367, 4.3601], region: 'Occitanie',                  color: '#f43f5e' },
  { name: 'Perpignan',  coords: [42.6887, 2.8948], region: 'Occitanie',                  color: '#f43f5e' },
  { name: 'Béziers',    coords: [43.3442, 3.2158], region: 'Occitanie',                  color: '#f43f5e' },
  { name: 'Carcassonne', coords: [43.2130, 2.3491], region: 'Occitanie',                 color: '#f43f5e' },

  /* ── Provence-Alpes-Côte d’Azur ── */
  { name: 'Nice',       coords: [43.7102, 7.2620], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },
  { name: 'Toulon',     coords: [43.1242, 5.9280], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },
  { name: 'Avignon',    coords: [43.9493, 4.8055], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },
  { name: 'Aix-en-Provence', coords: [43.5297, 5.4474], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },

  /* ── Corse ── */
  { name: 'Ajaccio',    coords: [41.9192, 8.7386], region: 'Corse',                      color: '#14b8a6' },
  { name: 'Bastia',     coords: [42.6973, 9.4509], region: 'Corse',                      color: '#14b8a6' },

  /* ── Villes complémentaires : maillage régional ── */
  { name: 'Dunkerque', coords: [51.0344, 2.3768], region: 'Hauts-de-France', color: '#6366f1' },
  { name: 'Valenciennes', coords: [50.3570, 3.5235], region: 'Hauts-de-France', color: '#6366f1' },
  { name: 'Arras', coords: [50.2910, 2.7775], region: 'Hauts-de-France', color: '#6366f1' },
  { name: 'Cherbourg-en-Cotentin', coords: [49.6337, -1.6221], region: 'Normandie', color: '#ec4899' },
  { name: 'Évreux', coords: [49.0241, 1.1508], region: 'Normandie', color: '#ec4899' },
  { name: 'Alençon', coords: [48.4320, 0.0913], region: 'Normandie', color: '#ec4899' },
  { name: 'Saint-Brieuc', coords: [48.5142, -2.7658], region: 'Bretagne', color: '#10b981' },
  { name: 'Chartres', coords: [48.4439, 1.4890], region: 'Centre-Val de Loire', color: '#0ea5e9' },
  { name: 'Châteauroux', coords: [46.8103, 1.6911], region: 'Centre-Val de Loire', color: '#0ea5e9' },
  { name: 'Colmar', coords: [48.0794, 7.3585], region: 'Grand Est', color: '#f59e0b' },
  { name: 'Épinal', coords: [48.1724, 6.4494], region: 'Grand Est', color: '#f59e0b' },
  { name: 'Chalon-sur-Saône', coords: [46.7806, 4.8537], region: 'Bourgogne-Franche-Comté', color: '#8b5cf6' },
  { name: 'Mâcon', coords: [46.3069, 4.8287], region: 'Bourgogne-Franche-Comté', color: '#8b5cf6' },
  { name: 'Nevers', coords: [46.9896, 3.1590], region: 'Bourgogne-Franche-Comté', color: '#8b5cf6' },
  { name: 'Brive-la-Gaillarde', coords: [45.1580, 1.5332], region: 'Nouvelle-Aquitaine', color: '#f59e0b' },
  { name: 'Agen', coords: [44.2049, 0.6212], region: 'Nouvelle-Aquitaine', color: '#f59e0b' },
  { name: 'Albi', coords: [43.9298, 2.1480], region: 'Occitanie', color: '#f43f5e' },
  { name: 'Montauban', coords: [44.0176, 1.3550], region: 'Occitanie', color: '#f43f5e' },
  { name: 'Tarbes', coords: [43.2328, 0.0781], region: 'Occitanie', color: '#f43f5e' },
  { name: 'Sète', coords: [43.4073, 3.6960], region: 'Occitanie', color: '#f43f5e' },
  { name: 'Cannes', coords: [43.5528, 7.0174], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },
  { name: 'Fréjus', coords: [43.4332, 6.7370], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' },
  { name: 'Gap', coords: [44.5596, 6.0794], region: 'Provence-Alpes-Côte d’Azur', color: '#6366f1' }
];

export const ALL_CITIES = [
  ...FRENCH_CITIES.map(city => ({ country: 'FR', ...city })),
  ...EUROPE_CITIES
].map(city => ({ ...city, continent: 'europe' }));
export const CITIES = ALL_CITIES;
export const FRANCE_CITIES = FRENCH_CITIES;
