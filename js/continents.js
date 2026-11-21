/* ============================================================
   Continents jouables.
   Une partie = un seul continent : la carte, les villes et les
   offres sont limitées à ce continent.
   ============================================================ */

import { ALL_CITIES } from './data-cities.js';
import {
  AMERICA_CITIES, ASIA_CITIES, AFRICA_CITIES, OCEANIA_CITIES,
  RUSSIA_EUROPE_CITIES, RUSSIA_ASIA_CITIES
} from './data-world.js';

function withContinent(id, cities) {
  return cities.map(city => ({ ...city, continent: id }));
}

const EUROPE_EXCLUDED_CITIES = new Set([
  'Ajaccio', 'Bastia',
  'Valletta', 'Birkirkara',
  'Nicosia', 'Limassol', 'Larnaca', 'Paphos',
  'Chania'
]);

/* Zones insulaires sans liaison routière : Corse, Malte, Chypre, Crète,
   Sardaigne, Baléares, Canaries, Madère. */
const EUROPE_ISLAND_BOXES = [
  [41.3, 8.4, 43.2, 9.7],
  [35.6, 14.0, 36.2, 14.8],
  [34.4, 32.0, 35.8, 34.8],
  [34.7, 23.4, 35.8, 26.5],
  [38.7, 8.0, 41.4, 10.0],
  [38.4, 1.0, 40.2, 4.5],
  [27.3, -18.6, 29.6, -13.2],
  [32.5, -17.4, 33.0, -16.1]
];

/* Turquie : rattachée à l'Europe dans cette version. */
const TURKEY_CITIES = [
  { name: 'Istanbul', coords: [41.0082, 28.9784], country: 'TR', region: 'Marmara', tier: 1, color: '#e11d48' },
  { name: 'Ankara', coords: [39.9334, 32.8597], country: 'TR', region: 'Anatolie centrale', tier: 1, color: '#e11d48' },
  { name: 'Izmir', coords: [38.4237, 27.1428], country: 'TR', region: 'Égée', tier: 1, color: '#e11d48' },
  { name: 'Bursa', coords: [40.1885, 29.0610], country: 'TR', region: 'Marmara', tier: 2, color: '#e11d48' },
  { name: 'Antalya', coords: [36.8969, 30.7133], country: 'TR', region: 'Méditerranée', tier: 2, color: '#e11d48' },
  { name: 'Adana', coords: [37.0000, 35.3213], country: 'TR', region: 'Çukurova', tier: 2, color: '#e11d48' },
  { name: 'Gaziantep', coords: [37.0662, 37.3833], country: 'TR', region: 'Anatolie du Sud-Est', tier: 2, color: '#e11d48' },
  { name: 'Konya', coords: [37.8746, 32.4932], country: 'TR', region: 'Anatolie centrale', tier: 2, color: '#e11d48' },
  { name: 'Kayseri', coords: [38.7312, 35.4787], country: 'TR', region: 'Cappadoce', tier: 3, color: '#e11d48' },
  { name: 'Trabzon', coords: [41.0027, 39.7168], country: 'TR', region: 'Mer Noire', tier: 3, color: '#e11d48' },
  { name: 'Diyarbakir', coords: [37.9144, 40.2306], country: 'TR', region: 'Anatolie du Sud-Est', tier: 3, color: '#e11d48' },
  { name: 'Mersin', coords: [36.8000, 34.6333], country: 'TR', region: 'Méditerranée', tier: 3, color: '#e11d48' },
  { name: 'Samsun', coords: [41.2867, 36.3300], country: 'TR', region: 'Mer Noire', tier: 3, color: '#e11d48' },
  { name: 'Eskisehir', coords: [39.7767, 30.5206], country: 'TR', region: 'Anatolie centrale', tier: 3, color: '#e11d48' },
  { name: 'Denizli', coords: [37.7765, 29.0864], country: 'TR', region: 'Égée', tier: 3, color: '#e11d48' },
  { name: 'Van', coords: [38.5012, 43.3720], country: 'TR', region: 'Anatolie orientale', tier: 4, color: '#e11d48' },
  { name: 'Erzurum', coords: [39.9043, 41.2679], country: 'TR', region: 'Anatolie orientale', tier: 4, color: '#e11d48' }
];

function onEuropeanIsland(city) {
  return EUROPE_ISLAND_BOXES.some(([south, west, north, east]) =>
    city.coords[0] >= south && city.coords[0] <= north &&
    city.coords[1] >= west && city.coords[1] <= east
  );
}

/* France : on ne garde que 7 villes jouables pour alléger la carte. */
const FRANCE_MAIN_CITIES = new Set([
  'Paris', 'Lyon', 'Marseille', 'Toulouse', 'Bordeaux', 'Lille', 'Nantes',
  'Nice', 'Strasbourg', 'Montpellier', 'Rennes', 'Grenoble'
]);

function isFrenchCity(city) {
  return city.country === 'FR' || !city.country;
}

/* Villes ajoutées à l'Europe jouable. */
const MORE_EUROPE_CITIES = [
  /* Irlande */
  { name: 'Kilkenny', coords: [52.6541, -7.2448], country: 'IE', region: 'Leinster', tier: 3, color: '#16a34a' },

  /* Angleterre */
  { name: 'Oxford', coords: [51.7520, -1.2577], country: 'GB', region: 'Angleterre', tier: 2, color: '#7c3aed' },
  { name: 'Cambridge', coords: [52.2053, 0.1218], country: 'GB', region: 'Angleterre', tier: 2, color: '#7c3aed' },

  /* Espagne */
  { name: 'Santiago de Compostela', coords: [42.8782, -8.5448], country: 'ES', region: 'Galice', tier: 2, color: '#f59e0b' },
  { name: 'Logroño', coords: [42.4627, -2.4449], country: 'ES', region: 'La Rioja', tier: 3, color: '#f59e0b' },
  { name: 'Badajoz', coords: [38.8794, -6.9707], country: 'ES', region: 'Estrémadure', tier: 3, color: '#f59e0b' },
  { name: 'Girona', coords: [41.9794, 2.8214], country: 'ES', region: 'Catalogne', tier: 3, color: '#f59e0b' },

  /* Portugal */
  { name: 'Santarém', coords: [39.2362, -8.6859], country: 'PT', region: 'Ribatejo', tier: 3, color: '#059669' },
  { name: 'Portimão', coords: [37.1360, -8.5378], country: 'PT', region: 'Algarve', tier: 3, color: '#059669' },

  /* Italie */
  { name: 'Bergamo', coords: [45.6983, 9.6773], country: 'IT', region: 'Lombardie', tier: 2, color: '#dc2626' },
  { name: 'Bolzano', coords: [46.4983, 11.3548], country: 'IT', region: 'Trentin-Haut-Adige', tier: 3, color: '#dc2626' },
  { name: 'Ancona', coords: [43.6158, 13.5189], country: 'IT', region: 'Marches', tier: 3, color: '#dc2626' },

  /* Allemagne */
  { name: 'Regensburg', coords: [49.0134, 12.1016], country: 'DE', region: 'Bavière', tier: 2, color: '#0f172a' },
  { name: 'Ulm', coords: [48.4011, 9.9876], country: 'DE', region: 'Bade-Wurtemberg', tier: 3, color: '#0f172a' },
  { name: 'Heidelberg', coords: [49.3988, 8.6724], country: 'DE', region: 'Bade-Wurtemberg', tier: 3, color: '#0f172a' },

  /* Norvège */
  { name: 'Ålesund', coords: [62.4722, 6.1495], country: 'NO', region: 'Møre og Romsdal', tier: 3, color: '#0284c7' },
  { name: 'Bodø', coords: [67.2804, 14.4049], country: 'NO', region: 'Nordland', tier: 3, color: '#0284c7' },

  /* Suède */
  { name: 'Umeå', coords: [63.8258, 20.2630], country: 'SE', region: 'Västerbotten', tier: 3, color: '#2563eb' },
  { name: 'Östersund', coords: [63.1792, 14.6357], country: 'SE', region: 'Jämtland', tier: 3, color: '#2563eb' },
  { name: 'Karlstad', coords: [59.3793, 13.5036], country: 'SE', region: 'Värmland', tier: 3, color: '#2563eb' },

  /* Finlande */
  { name: 'Kuopio', coords: [62.8924, 27.6770], country: 'FI', region: 'Savonie du Nord', tier: 3, color: '#0891b2' },
  { name: 'Rovaniemi', coords: [66.5039, 25.7294], country: 'FI', region: 'Laponie', tier: 3, color: '#0891b2' },
  { name: 'Joensuu', coords: [62.6010, 29.7636], country: 'FI', region: 'Carélie du Nord', tier: 3, color: '#0891b2' },

  /* Russie d'Europe */
  { name: 'Veliky Novgorod', coords: [58.5213, 31.2755], country: 'RU', region: 'Novgorod', tier: 2, color: '#475569' },
  { name: 'Kostroma', coords: [57.7665, 40.9269], country: 'RU', region: 'Kostroma', tier: 3, color: '#475569' },
  { name: 'Cherepovets', coords: [59.1269, 37.9094], country: 'RU', region: 'Vologda', tier: 3, color: '#475569' },
  { name: 'Naberezhnye Chelny', coords: [55.7436, 52.3958], country: 'RU', region: 'Tatarstan', tier: 2, color: '#475569' },
  { name: 'Sterlitamak', coords: [53.6303, 55.9310], country: 'RU', region: 'Bachkirie', tier: 3, color: '#475569' },
  { name: 'Vladikavkaz', coords: [43.0367, 44.6678], country: 'RU', region: 'Ossétie du Nord', tier: 3, color: '#475569' },
  { name: 'Makhachkala', coords: [42.9849, 47.5047], country: 'RU', region: 'Daghestan', tier: 2, color: '#475569' },

  /* Turquie */
  { name: 'Antakya', coords: [36.2025, 36.1608], country: 'TR', region: 'Hatay', tier: 3, color: '#e11d48' },
  { name: 'Malatya', coords: [38.3552, 38.3095], country: 'TR', region: 'Anatolie orientale', tier: 3, color: '#e11d48' },
  { name: 'Aydın', coords: [37.8560, 27.8416], country: 'TR', region: 'Égée', tier: 3, color: '#e11d48' },
  { name: 'Ordu', coords: [40.9839, 37.8764], country: 'TR', region: 'Mer Noire', tier: 4, color: '#e11d48' },
  { name: 'Mardin', coords: [37.3122, 40.7350], country: 'TR', region: 'Anatolie du Sud-Est', tier: 4, color: '#e11d48' }
];

export const CONTINENTS = [
  {
    id: 'europe',
    name: 'Europe',
    icon: 'globe-2',
    color: '#1d4ed8',
    bg: '#eff6ff',
    description: 'France, Allemagne, Espagne, Italie, Scandinavie, Turquie…',
    bounds: [[33.5, -13.0], [71.5, 60.0]],
    minZoom: 3,
    defaultCity: 'Paris',
    packSizeMo: 58.8,
    /* Islande et îles méditerranéennes exclues : pas de trajet routier
       (Corse, Malte, Chypre, Crète). Russie d'Europe conservée. */
    cities: [
      ...ALL_CITIES.filter(city => city.coords[1] >= -13),
      ...withContinent('europe', RUSSIA_EUROPE_CITIES),
      ...withContinent('europe', TURKEY_CITIES),
      ...withContinent('europe', MORE_EUROPE_CITIES)
    ].filter(city =>
      !EUROPE_EXCLUDED_CITIES.has(city.name)
      && !onEuropeanIsland(city)
      && (!isFrenchCity(city) || FRANCE_MAIN_CITIES.has(city.name))
    )
  },
  {
    id: 'america',
    name: 'Amérique',
    icon: 'globe',
    color: '#047857',
    bg: '#ecfdf5',
    description: 'États-Unis, Canada, Brésil, Argentine, Mexique…',
    bounds: [[-56.0, -170.0], [72.0, -30.0]],
    minZoom: 2,
    defaultCity: 'New York',
    packSizeMo: 56.2,
    cities: withContinent('america', AMERICA_CITIES)
  },
  {
    id: 'asia',
    name: 'Asie',
    icon: 'globe-2',
    color: '#b45309',
    bg: '#fffbeb',
    description: 'Chine, Inde, Japon, Moyen-Orient, Asie du Sud-Est…',
    bounds: [[-11.0, 25.0], [72.0, 165.0]],
    minZoom: 2,
    defaultCity: 'Shanghai',
    packSizeMo: 73,
    cities: withContinent('asia', [...ASIA_CITIES, ...RUSSIA_ASIA_CITIES])
  },
  {
    id: 'africa',
    name: 'Afrique',
    icon: 'sun',
    color: '#be123c',
    bg: '#fff1f2',
    description: 'Nigeria, Égypte, Afrique du Sud, Kenya, Maroc…',
    bounds: [[-35.0, -25.0], [37.0, 52.0]],
    minZoom: 2,
    defaultCity: 'Lagos',
    packSizeMo: 18,
    cities: withContinent('africa', AFRICA_CITIES.filter(city => city.coords[1] <= 52))
  },
  {
    id: 'oceania',
    name: 'Océanie',
    icon: 'palmtree',
    color: '#0e7490',
    bg: '#ecfeff',
    description: 'Australie, Nouvelle-Zélande, Papouasie, Pacifique…',
    bounds: [[-48.0, 110.0], [-5.0, 180.0]],
    minZoom: 3,
    defaultCity: 'Sydney',
    packSizeMo: 6.1,
    /* Îles au-delà de la limite antiméridienne ou trop au nord écartées :
       Leaflet ne gère pas un cadrage qui traverse 180°, et ces îles n'ont
       aucune liaison routière avec le reste. */
    cities: withContinent('oceania', OCEANIA_CITIES.filter(city => city.coords[1] >= 110 && city.coords[0] <= -5))
  }
];

export const ALL_WORLD_CITIES = CONTINENTS.flatMap(continent => continent.cities);

export function continentById(id) {
  return CONTINENTS.find(continent => continent.id === id) || CONTINENTS[0];
}

export function citiesOf(id) {
  return continentById(id).cities;
}

export function findCityIn(id, name) {
  return citiesOf(id).find(city => city.name === name) || null;
}
