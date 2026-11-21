/* ============================================================
   Villes européennes (hors France)
   Coordonnées réelles, régions locales, niveau de bassin (tier).
   tier 1 : capitale / très grande métropole
   tier 2 : grande ville
   tier 3 : ville moyenne
   tier 4 : ville secondaire
   ============================================================ */
export const EUROPE_CITIES = [
  /* ── Allemagne (30) ── */
  { name: 'Berlin',      coords: [52.5200, 13.4050], region: 'Berlin',                          country: 'DE', color: '#6366f1', tier: 1, capital: true },
  { name: 'Hamburg',     coords: [53.5511, 9.9937],  region: 'Hambourg',                        country: 'DE', color: '#6366f1', tier: 2 },
  { name: 'München',     coords: [48.1351, 11.5820], region: 'Bavière',                         country: 'DE', color: '#6366f1', tier: 2 },
  { name: 'Köln',        coords: [50.9375, 6.9603],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 2 },
  { name: 'Frankfurt am Main', coords: [50.1109, 8.6821], region: 'Hesse',                      country: 'DE', color: '#6366f1', tier: 2 },
  { name: 'Stuttgart',   coords: [48.7758, 9.1829],  region: 'Bade-Wurtemberg',                 country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Düsseldorf',  coords: [51.2277, 6.7735],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Leipzig',     coords: [51.3397, 12.3731], region: 'Saxe',                            country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Dortmund',    coords: [51.5136, 7.4653],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Essen',       coords: [51.4556, 7.0116],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Bremen',      coords: [53.0793, 8.8017],  region: 'Brême',                           country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Dresden',     coords: [51.0504, 13.7373], region: 'Saxe',                            country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Hannover',    coords: [52.3759, 9.7320],  region: 'Basse-Saxe',                      country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Nürnberg',    coords: [49.4521, 11.0767], region: 'Bavière',                         country: 'DE', color: '#6366f1', tier: 3 },
  { name: 'Duisburg',    coords: [51.4344, 6.7623],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Bochum',      coords: [51.4818, 7.2162],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Wuppertal',   coords: [51.2562, 7.1508],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Bielefeld',   coords: [52.0302, 8.5325],  region: 'Basse-Saxe',                      country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Bonn',        coords: [50.7374, 7.0982],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Münster',     coords: [51.9607, 7.6261],  region: 'Rhénanie-du-Nord-Westphalie',     country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Karlsruhe',   coords: [49.0069, 8.4037],  region: 'Bade-Wurtemberg',                 country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Mannheim',    coords: [49.4875, 8.4660],  region: 'Bade-Wurtemberg',                 country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Augsburg',    coords: [48.3705, 10.8978], region: 'Bavière',                         country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Wiesbaden',   coords: [50.0782, 8.2398],  region: 'Hesse',                           country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Kiel',        coords: [54.3233, 10.1228], region: 'Schleswig-Holstein',              country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Freiburg im Breisgau', coords: [47.9990, 7.8421], region: 'Bade-Wurtemberg',         country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Rostock',     coords: [54.0924, 12.0991], region: 'Mecklembourg-Poméranie-Occidentale', country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Mainz',       coords: [49.9929, 8.2473],  region: 'Rhénanie-Palatinat',              country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Erfurt',      coords: [50.9848, 11.0299], region: 'Thuringe',                        country: 'DE', color: '#6366f1', tier: 4 },
  { name: 'Saarbrücken', coords: [49.2402, 6.9969],  region: 'Sarre',                           country: 'DE', color: '#6366f1', tier: 4 },

  /* ── Espagne (26) ── */
  { name: 'Madrid',      coords: [40.4168, -3.7038], region: 'Communauté de Madrid',            country: 'ES', color: '#f59e0b', tier: 1, capital: true },
  { name: 'Barcelona',   coords: [41.3874, 2.1686],  region: 'Catalogne',                       country: 'ES', color: '#f59e0b', tier: 2 },
  { name: 'Valencia',    coords: [39.4699, -0.3763], region: 'Communauté valencienne',           country: 'ES', color: '#f59e0b', tier: 2 },
  { name: 'Sevilla',     coords: [37.3891, -5.9845], region: 'Andalousie',                      country: 'ES', color: '#f59e0b', tier: 2 },
  { name: 'Zaragoza',    coords: [41.6488, -0.8891], region: 'Aragon',                          country: 'ES', color: '#f59e0b', tier: 3 },
  { name: 'Málaga',      coords: [36.7213, -4.4214], region: 'Andalousie',                      country: 'ES', color: '#f59e0b', tier: 3 },
  { name: 'Murcia',      coords: [37.9922, -1.1307], region: 'Région de Murcie',                country: 'ES', color: '#f59e0b', tier: 3 },
  { name: 'Bilbao',      coords: [43.2630, -2.9350], region: 'Pays basque',                     country: 'ES', color: '#f59e0b', tier: 3 },
  { name: 'Alicante',    coords: [38.3452, -0.4815], region: 'Communauté valencienne',           country: 'ES', color: '#f59e0b', tier: 3 },
  { name: 'Córdoba',     coords: [37.8882, -4.7794], region: 'Andalousie',                      country: 'ES', color: '#f59e0b', tier: 3 },
  { name: 'Valladolid',  coords: [41.6523, -4.7245], region: 'Castille-et-León',                country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Vigo',        coords: [42.2406, -8.7207], region: 'Galice',                          country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Gijón',       coords: [43.5322, -5.6611], region: 'Asturies',                        country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'A Coruña',    coords: [43.3623, -8.4115], region: 'Galice',                          country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Vitoria-Gasteiz', coords: [42.8467, -2.6716], region: 'Pays basque',                 country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Granada',     coords: [37.1773, -3.5986], region: 'Andalousie',                      country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Elche',       coords: [38.2699, -0.7011], region: 'Communauté valencienne',           country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Oviedo',      coords: [43.3614, -5.8593], region: 'Asturies',                        country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Cartagena',   coords: [37.6057, -0.9862], region: 'Région de Murcie',                country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Santander',   coords: [43.4623, -3.8100], region: 'Cantabrie',                       country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Pamplona',    coords: [42.8125, -1.6458], region: 'Navarre',                         country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Salamanca',   coords: [40.9701, -5.6635], region: 'Castille-et-León',                country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'San Sebastián', coords: [43.3183, -1.9812], region: 'Pays basque',                   country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Almería',     coords: [36.8340, -2.4637], region: 'Andalousie',                      country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Burgos',      coords: [42.3439, -3.6969], region: 'Castille-et-León',                country: 'ES', color: '#f59e0b', tier: 4 },
  { name: 'Albacete',    coords: [38.9943, -1.8585], region: 'Castille-La Manche',              country: 'ES', color: '#f59e0b', tier: 4 },

  /* ── Italie (26) ── */
  { name: 'Roma',        coords: [41.9028, 12.4964], region: 'Latium',                          country: 'IT', color: '#10b981', tier: 1, capital: true },
  { name: 'Milano',      coords: [45.4642, 9.1900],  region: 'Lombardie',                       country: 'IT', color: '#10b981', tier: 2 },
  { name: 'Napoli',      coords: [40.8518, 14.2681], region: 'Campanie',                        country: 'IT', color: '#10b981', tier: 2 },
  { name: 'Torino',      coords: [45.0703, 7.6869],  region: 'Piémont',                         country: 'IT', color: '#10b981', tier: 2 },
  { name: 'Genova',      coords: [44.4056, 8.9463],  region: 'Ligurie',                         country: 'IT', color: '#10b981', tier: 3 },
  { name: 'Bologna',     coords: [44.4949, 11.3426], region: 'Émilie-Romagne',                  country: 'IT', color: '#10b981', tier: 3 },
  { name: 'Firenze',     coords: [43.7696, 11.2558], region: 'Toscane',                         country: 'IT', color: '#10b981', tier: 3 },
  { name: 'Bari',        coords: [41.1171, 16.8719], region: 'Pouilles',                        country: 'IT', color: '#10b981', tier: 3 },
  { name: 'Venezia',     coords: [45.4408, 12.3155], region: 'Vénétie',                         country: 'IT', color: '#10b981', tier: 3 },
  { name: 'Verona',      coords: [45.4384, 10.9916], region: 'Vénétie',                         country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Padova',      coords: [45.4064, 11.8768], region: 'Vénétie',                         country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Trieste',     coords: [45.6495, 13.7768], region: 'Frioul-Vénétie Julienne',         country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Brescia',     coords: [45.5416, 10.2118], region: 'Lombardie',                       country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Parma',       coords: [44.8015, 10.3279], region: 'Émilie-Romagne',                  country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Taranto',     coords: [40.4644, 17.2470], region: 'Pouilles',                        country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Prato',       coords: [43.8777, 11.1022], region: 'Toscane',                         country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Modena',      coords: [44.6471, 10.9252], region: 'Émilie-Romagne',                  country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Reggio Calabria', coords: [38.1113, 15.6473], region: 'Calabre',                     country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Reggio Emilia', coords: [44.6989, 10.6297], region: 'Émilie-Romagne',                country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Perugia',     coords: [43.1107, 12.3908], region: 'Ombrie',                          country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Ravenna',     coords: [44.4184, 12.2035], region: 'Émilie-Romagne',                  country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Livorno',     coords: [43.5485, 10.3106], region: 'Toscane',                         country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Foggia',      coords: [41.4622, 15.5446], region: 'Pouilles',                        country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Rimini',      coords: [44.0678, 12.5695], region: 'Émilie-Romagne',                  country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Salerno',     coords: [40.6824, 14.7681], region: 'Campanie',                        country: 'IT', color: '#10b981', tier: 4 },
  { name: 'Ferrara',     coords: [44.8381, 11.6198], region: 'Émilie-Romagne',                  country: 'IT', color: '#10b981', tier: 4 },

  /* ── Angleterre (22) ── */
  { name: 'London',      coords: [51.5074, -0.1278], region: 'Grand Londres',                   country: 'GB', color: '#ec4899', tier: 1, capital: true },
  { name: 'Birmingham',  coords: [52.4862, -1.8904], region: 'Midlands de l’Ouest',             country: 'GB', color: '#ec4899', tier: 2 },
  { name: 'Manchester',  coords: [53.4808, -2.2426], region: 'Nord-Ouest',                      country: 'GB', color: '#ec4899', tier: 2 },
  { name: 'Leeds',       coords: [53.8008, -1.5491], region: 'Yorkshire-et-Humber',             country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Liverpool',   coords: [53.4084, -2.9916], region: 'Nord-Ouest',                      country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Sheffield',   coords: [53.3811, -1.4701], region: 'Yorkshire-et-Humber',             country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Bristol',     coords: [51.4545, -2.5879], region: 'Sud-Ouest',                       country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Newcastle upon Tyne', coords: [54.9783, -1.6178], region: 'Nord-Est',                country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Nottingham',  coords: [52.9548, -1.1581], region: 'Midlands de l’Est',               country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Leicester',   coords: [52.6369, -1.1398], region: 'Midlands de l’Est',               country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Southampton', coords: [50.9097, -1.4044], region: 'Sud-Est',                         country: 'GB', color: '#ec4899', tier: 3 },
  { name: 'Portsmouth',  coords: [50.8198, -1.0880], region: 'Sud-Est',                         country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Brighton',    coords: [50.8225, -0.1372], region: 'Sud-Est',                         country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Plymouth',    coords: [50.3755, -4.1427], region: 'Sud-Ouest',                       country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Reading',     coords: [51.4543, -0.9781], region: 'Sud-Est',                         country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Derby',       coords: [52.9225, -1.4746], region: 'Midlands de l’Est',               country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Wolverhampton', coords: [52.5862, -2.1288], region: 'Midlands de l’Ouest',           country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Coventry',    coords: [52.4068, -1.5197], region: 'Midlands de l’Ouest',             country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Hull',        coords: [53.7676, -0.3274], region: 'Yorkshire-et-Humber',             country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Stoke-on-Trent', coords: [53.0027, -2.1794], region: 'Midlands de l’Ouest',          country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Sunderland',  coords: [54.9069, -1.3838], region: 'Nord-Est',                        country: 'GB', color: '#ec4899', tier: 4 },
  { name: 'Norwich',     coords: [52.6309, 1.2974],  region: 'Est de l’Angleterre',             country: 'GB', color: '#ec4899', tier: 4 },

  /* ── Portugal (12) ── */
  { name: 'Lisboa',      coords: [38.7223, -9.1393], region: 'Lisbonne',                        country: 'PT', color: '#0ea5e9', tier: 1, capital: true },
  { name: 'Porto',       coords: [41.1579, -8.6291], region: 'Nord',                            country: 'PT', color: '#0ea5e9', tier: 2 },
  { name: 'Braga',       coords: [41.5454, -8.4265], region: 'Nord',                            country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Coimbra',     coords: [40.2033, -8.4103], region: 'Centre',                          country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Aveiro',      coords: [40.6405, -8.6538], region: 'Centre',                          country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Faro',        coords: [37.0194, -7.9304], region: 'Algarve',                         country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Évora',       coords: [38.5714, -7.9135], region: 'Alentejo',                        country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Setúbal',     coords: [38.5244, -8.8882], region: 'Lisbonne',                        country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Leiria',      coords: [39.7436, -8.8071], region: 'Centre',                          country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Viseu',       coords: [40.6566, -7.9125], region: 'Centre',                          country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Guimarães',   coords: [41.4425, -8.2918], region: 'Nord',                            country: 'PT', color: '#0ea5e9', tier: 4 },
  { name: 'Vila Nova de Gaia', coords: [41.1239, -8.6117], region: 'Nord',                      country: 'PT', color: '#0ea5e9', tier: 4 },

  /* ── Belgique (10) ── */
  { name: 'Bruxelles',   coords: [50.8503, 4.3517],  region: 'Bruxelles-Capitale',              country: 'BE', color: '#8b5cf6', tier: 1, capital: true },
  { name: 'Anvers',      coords: [51.2194, 4.4025],  region: 'Flandre',                         country: 'BE', color: '#8b5cf6', tier: 2 },
  { name: 'Gand',        coords: [51.0543, 3.7174],  region: 'Flandre',                         country: 'BE', color: '#8b5cf6', tier: 3 },
  { name: 'Liège',       coords: [50.6326, 5.5797],  region: 'Wallonie',                        country: 'BE', color: '#8b5cf6', tier: 3 },
  { name: 'Charleroi',   coords: [50.4114, 4.4446],  region: 'Wallonie',                        country: 'BE', color: '#8b5cf6', tier: 4 },
  { name: 'Namur',       coords: [50.4674, 4.8718],  region: 'Wallonie',                        country: 'BE', color: '#8b5cf6', tier: 4 },
  { name: 'Bruges',      coords: [51.2093, 3.2247],  region: 'Flandre',                         country: 'BE', color: '#8b5cf6', tier: 4 },
  { name: 'Louvain',     coords: [50.8798, 4.7005],  region: 'Flandre',                         country: 'BE', color: '#8b5cf6', tier: 4 },
  { name: 'Mons',        coords: [50.4542, 3.9523],  region: 'Wallonie',                        country: 'BE', color: '#8b5cf6', tier: 4 },
  { name: 'Hasselt',     coords: [50.9307, 5.3378],  region: 'Flandre',                         country: 'BE', color: '#8b5cf6', tier: 4 },

  /* ── Suisse (10) ── */
  { name: 'Zurich',      coords: [47.3769, 8.5417],  region: 'Zurich',                          country: 'CH', color: '#ef4444', tier: 2 },
  { name: 'Genève',      coords: [46.2044, 6.1432],  region: 'Genève',                          country: 'CH', color: '#ef4444', tier: 2 },
  { name: 'Bâle',        coords: [47.5596, 7.5886],  region: 'Bâle-Ville',                      country: 'CH', color: '#ef4444', tier: 3 },
  { name: 'Berne',       coords: [46.9480, 7.4474],  region: 'Berne',                           country: 'CH', color: '#ef4444', tier: 3, capital: true },
  { name: 'Lausanne',    coords: [46.5197, 6.6323],  region: 'Vaud',                            country: 'CH', color: '#ef4444', tier: 3 },
  { name: 'Lucerne',     coords: [47.0502, 8.3093],  region: 'Lucerne',                         country: 'CH', color: '#ef4444', tier: 4 },
  { name: 'Saint-Gall',  coords: [47.4245, 9.3767],  region: 'Saint-Gall',                      country: 'CH', color: '#ef4444', tier: 4 },
  { name: 'Lugano',      coords: [46.0037, 8.9511],  region: 'Tessin',                          country: 'CH', color: '#ef4444', tier: 4 },
  { name: 'Bienne',      coords: [47.1368, 7.2467],  region: 'Berne',                           country: 'CH', color: '#ef4444', tier: 4 },
  { name: 'Fribourg',    coords: [46.8065, 7.1619],  region: 'Fribourg',                        country: 'CH', color: '#ef4444', tier: 4 },

  /* ── Pays-Bas (10) ── */
  { name: 'Amsterdam',   coords: [52.3676, 4.9041],  region: 'Hollande-Septentrionale', country: 'NL', color: '#f97316', tier: 1, capital: true },
  { name: 'Rotterdam',   coords: [51.9244, 4.4777],  region: 'Hollande-Méridionale',    country: 'NL', color: '#f97316', tier: 2 },
  { name: 'La Haye',     coords: [52.0705, 4.3007],  region: 'Hollande-Méridionale',    country: 'NL', color: '#f97316', tier: 2 },
  { name: 'Utrecht',     coords: [52.0907, 5.1214],  region: 'Utrecht',                 country: 'NL', color: '#f97316', tier: 2 },
  { name: 'Eindhoven',   coords: [51.4416, 5.4697],  region: 'Brabant-Septentrional',   country: 'NL', color: '#f97316', tier: 3 },
  { name: 'Groningen',   coords: [53.2194, 6.5665],  region: 'Groningue',               country: 'NL', color: '#f97316', tier: 3 },
  { name: 'Tilburg',     coords: [51.5555, 5.0913],  region: 'Brabant-Septentrional',   country: 'NL', color: '#f97316', tier: 3 },
  { name: 'Arnhem',      coords: [51.9851, 5.8987],  region: 'Gueldre',                 country: 'NL', color: '#f97316', tier: 3 },
  { name: 'Maastricht',  coords: [50.8514, 5.6910],  region: 'Limbourg',                country: 'NL', color: '#f97316', tier: 3 },
  { name: 'Leeuwarden',  coords: [53.2012, 5.7999],  region: 'Frise',                   country: 'NL', color: '#f97316', tier: 4 },

  /* ── Autriche (8) ── */
  { name: 'Vienne',      coords: [48.2082, 16.3738], region: 'Vienne',                  country: 'AT', color: '#dc2626', tier: 1, capital: true },
  { name: 'Graz',        coords: [47.0707, 15.4395], region: 'Styrie',                  country: 'AT', color: '#dc2626', tier: 2 },
  { name: 'Linz',        coords: [48.3069, 14.2858], region: 'Haute-Autriche',          country: 'AT', color: '#dc2626', tier: 2 },
  { name: 'Salzbourg',   coords: [47.8095, 13.0550], region: 'Salzbourg',               country: 'AT', color: '#dc2626', tier: 2 },
  { name: 'Innsbruck',   coords: [47.2692, 11.4041], region: 'Tyrol',                   country: 'AT', color: '#dc2626', tier: 3 },
  { name: 'Klagenfurt',  coords: [46.6247, 14.3053], region: 'Carinthie',               country: 'AT', color: '#dc2626', tier: 3 },
  { name: 'Villach',     coords: [46.6103, 13.8558], region: 'Carinthie',               country: 'AT', color: '#dc2626', tier: 4 },
  { name: 'Wels',        coords: [48.1575, 14.0350], region: 'Haute-Autriche',          country: 'AT', color: '#dc2626', tier: 4 },

  /* ── Tchéquie (8) ── */
  { name: 'Prague',      coords: [50.0755, 14.4378], region: 'Prague',                  country: 'CZ', color: '#2563eb', tier: 1, capital: true },
  { name: 'Brno',        coords: [49.1951, 16.6068], region: 'Moravie-du-Sud',          country: 'CZ', color: '#2563eb', tier: 2 },
  { name: 'Ostrava',     coords: [49.8209, 18.2625], region: 'Moravie-Silésie',         country: 'CZ', color: '#2563eb', tier: 2 },
  { name: 'Plzeň',       coords: [49.7384, 13.3736], region: 'Plzeň',                   country: 'CZ', color: '#2563eb', tier: 3 },
  { name: 'Liberec',     coords: [50.7663, 15.0543], region: 'Liberec',                 country: 'CZ', color: '#2563eb', tier: 3 },
  { name: 'Olomouc',     coords: [49.5938, 17.2509], region: 'Olomouc',                 country: 'CZ', color: '#2563eb', tier: 3 },
  { name: 'České Budějovice', coords: [48.9745, 14.4743], region: 'Bohême-du-Sud',      country: 'CZ', color: '#2563eb', tier: 4 },
  { name: 'Hradec Králové',   coords: [50.2092, 15.8328], region: 'Hradec Králové',     country: 'CZ', color: '#2563eb', tier: 4 },

  /* ── Irlande (6) ── */
  { name: 'Dublin',      coords: [53.3498, -6.2603], region: 'Leinster',                country: 'IE', color: '#16a34a', tier: 1, capital: true },
  { name: 'Cork',        coords: [51.8985, -8.4756], region: 'Munster',                 country: 'IE', color: '#16a34a', tier: 2 },
  { name: 'Galway',      coords: [53.2707, -9.0568], region: 'Connacht',                country: 'IE', color: '#16a34a', tier: 3 },
  { name: 'Limerick',    coords: [52.6638, -8.6267], region: 'Munster',                 country: 'IE', color: '#16a34a', tier: 3 },
  { name: 'Waterford',   coords: [52.2592, -7.1101], region: 'Munster',                 country: 'IE', color: '#16a34a', tier: 4 },
  { name: 'Sligo',       coords: [54.2766, -8.4761], region: 'Connacht',                country: 'IE', color: '#16a34a', tier: 4 },

  /* ── Danemark (6) ── */
  { name: 'Copenhague',  coords: [55.6761, 12.5683], region: 'Hovedstaden',             country: 'DK', color: '#dc2626', tier: 1, capital: true },
  { name: 'Aarhus',      coords: [56.1629, 10.2039], region: 'Midtjylland',             country: 'DK', color: '#dc2626', tier: 2 },
  { name: 'Odense',      coords: [55.4038, 10.4024], region: 'Syddanmark',              country: 'DK', color: '#dc2626', tier: 3 },
  { name: 'Aalborg',     coords: [57.0488, 9.9217],  region: 'Nordjylland',             country: 'DK', color: '#dc2626', tier: 3 },
  { name: 'Esbjerg',     coords: [55.4765, 8.4594],  region: 'Syddanmark',              country: 'DK', color: '#dc2626', tier: 4 },
  { name: 'Randers',     coords: [56.4607, 10.0364], region: 'Midtjylland',             country: 'DK', color: '#dc2626', tier: 4 },

  /* ── Pologne (10) ── */
  { name: 'Varsovie',    coords: [52.2297, 21.0122], region: 'Mazovie',                 country: 'PL', color: '#dc2626', tier: 1, capital: true },
  { name: 'Cracovie',    coords: [50.0647, 19.9450], region: 'Petite-Pologne',          country: 'PL', color: '#dc2626', tier: 2 },
  { name: 'Łódź',        coords: [51.7592, 19.4560], region: 'Łódź',                    country: 'PL', color: '#dc2626', tier: 2 },
  { name: 'Wrocław',     coords: [51.1079, 17.0385], region: 'Basse-Silésie',           country: 'PL', color: '#dc2626', tier: 2 },
  { name: 'Poznań',      coords: [52.4064, 16.9252], region: 'Grande-Pologne',          country: 'PL', color: '#dc2626', tier: 3 },
  { name: 'Gdańsk',      coords: [54.3520, 18.6466], region: 'Poméranie',               country: 'PL', color: '#dc2626', tier: 3 },
  { name: 'Szczecin',    coords: [53.4285, 14.5528], region: 'Poméranie-Occidentale',   country: 'PL', color: '#dc2626', tier: 3 },
  { name: 'Katowice',    coords: [50.2649, 19.0238], region: 'Silésie',                 country: 'PL', color: '#dc2626', tier: 3 },
  { name: 'Lublin',      coords: [51.2465, 22.5684], region: 'Lublin',                  country: 'PL', color: '#dc2626', tier: 4 },
  { name: 'Białystok',   coords: [53.1325, 23.1688], region: 'Podlachie',               country: 'PL', color: '#dc2626', tier: 4 }
,

  /* ── Suède (10) ── */
  { name: 'Stockholm',    coords: [59.3293, 18.0686], region: 'Stockholm',          country: 'SE', color: '#0ea5e9', tier: 1, capital: true },
  { name: 'Göteborg',     coords: [57.7089, 11.9746], region: 'Västra Götaland',    country: 'SE', color: '#0ea5e9', tier: 2 },
  { name: 'Malmö',        coords: [55.6050, 13.0038], region: 'Scanie',              country: 'SE', color: '#0ea5e9', tier: 2 },
  { name: 'Uppsala',      coords: [59.8586, 17.6389], region: 'Uppsala',             country: 'SE', color: '#0ea5e9', tier: 3 },
  { name: 'Linköping',    coords: [58.4109, 15.6216], region: 'Östergötland',        country: 'SE', color: '#0ea5e9', tier: 3 },
  { name: 'Örebro',       coords: [59.2741, 15.2066], region: 'Örebro',              country: 'SE', color: '#0ea5e9', tier: 3 },
  { name: 'Västerås',     coords: [59.6099, 16.5448], region: 'Västmanland',         country: 'SE', color: '#0ea5e9', tier: 3 },
  { name: 'Helsingborg',  coords: [56.0465, 12.6945], region: 'Scanie',              country: 'SE', color: '#0ea5e9', tier: 3 },
  { name: 'Jönköping',    coords: [57.7826, 14.1618], region: 'Jönköping',           country: 'SE', color: '#0ea5e9', tier: 4 },
  { name: 'Norrköping',   coords: [58.5877, 16.1924], region: 'Östergötland',        country: 'SE', color: '#0ea5e9', tier: 4 },

  /* ── Norvège (8) ── */
  { name: 'Oslo',         coords: [59.9139, 10.7522], region: 'Oslo',                country: 'NO', color: '#dc2626', tier: 1, capital: true },
  { name: 'Bergen',       coords: [60.3913, 5.3221],  region: 'Vestland',            country: 'NO', color: '#dc2626', tier: 2 },
  { name: 'Trondheim',    coords: [63.4305, 10.3951], region: 'Trøndelag',           country: 'NO', color: '#dc2626', tier: 2 },
  { name: 'Stavanger',    coords: [58.9700, 5.7331],  region: 'Rogaland',            country: 'NO', color: '#dc2626', tier: 3 },
  { name: 'Drammen',      coords: [59.7439, 10.2045], region: 'Viken',               country: 'NO', color: '#dc2626', tier: 3 },
  { name: 'Fredrikstad',  coords: [59.2181, 10.9298], region: 'Viken',               country: 'NO', color: '#dc2626', tier: 4 },
  { name: 'Kristiansand', coords: [58.1467, 7.9956],  region: 'Agder',               country: 'NO', color: '#dc2626', tier: 4 },
  { name: 'Tromsø',       coords: [69.6492, 18.9553], region: 'Troms',               country: 'NO', color: '#dc2626', tier: 3 },

  /* ── Finlande (8) ── */
  { name: 'Helsinki',     coords: [60.1699, 24.9384], region: 'Uusimaa',             country: 'FI', color: '#2563eb', tier: 1, capital: true },
  { name: 'Espoo',        coords: [60.2055, 24.6559], region: 'Uusimaa',             country: 'FI', color: '#2563eb', tier: 3 },
  { name: 'Tampere',      coords: [61.4978, 23.7610], region: 'Pirkanmaa',           country: 'FI', color: '#2563eb', tier: 2 },
  { name: 'Vantaa',       coords: [60.2934, 25.0378], region: 'Uusimaa',             country: 'FI', color: '#2563eb', tier: 3 },
  { name: 'Oulu',         coords: [65.0121, 25.4651], region: 'Ostrobotnie du Nord', country: 'FI', color: '#2563eb', tier: 3 },
  { name: 'Turku',        coords: [60.4518, 22.2666], region: 'Finlande du Sud-Ouest', country: 'FI', color: '#2563eb', tier: 3 },
  { name: 'Jyväskylä',    coords: [62.2426, 25.7473], region: 'Finlande centrale',   country: 'FI', color: '#2563eb', tier: 4 },
  { name: 'Lahti',        coords: [60.9827, 25.6615], region: 'Päijänne Tavastia',   country: 'FI', color: '#2563eb', tier: 4 },

  /* ── Grèce (8) ── */
  { name: 'Athènes',      coords: [37.9838, 23.7275], region: 'Attique',             country: 'GR', color: '#0ea5e9', tier: 1, capital: true },
  { name: 'Thessalonique', coords: [40.6401, 22.9444], region: 'Macédoine-Centrale', country: 'GR', color: '#0ea5e9', tier: 2 },
  { name: 'Patras',       coords: [38.2466, 21.7346], region: 'Grèce-Occidentale',   country: 'GR', color: '#0ea5e9', tier: 3 },
  { name: 'Héraklion',    coords: [35.3387, 25.1442], region: 'Crète',               country: 'GR', color: '#0ea5e9', tier: 2 },
  { name: 'Larissa',      coords: [39.6390, 22.4191], region: 'Thessalie',           country: 'GR', color: '#0ea5e9', tier: 3 },
  { name: 'Volos',        coords: [39.3622, 22.9420], region: 'Thessalie',           country: 'GR', color: '#0ea5e9', tier: 4 },
  { name: 'Ioannina',     coords: [39.6650, 20.8537], region: 'Épire',               country: 'GR', color: '#0ea5e9', tier: 4 },
  { name: 'Chania',       coords: [35.5138, 24.0180], region: 'Crète',               country: 'GR', color: '#0ea5e9', tier: 3 },

  /* ── Roumanie (10) ── */
  { name: 'Bucarest',     coords: [44.4268, 26.1025], region: 'Bucarest',            country: 'RO', color: '#f59e0b', tier: 1, capital: true },
  { name: 'Cluj-Napoca',  coords: [46.7712, 23.6236], region: 'Cluj',                country: 'RO', color: '#f59e0b', tier: 2 },
  { name: 'Timișoara',    coords: [45.7489, 21.2087], region: 'Timiș',               country: 'RO', color: '#f59e0b', tier: 2 },
  { name: 'Iași',         coords: [47.1585, 27.6014], region: 'Iași',                country: 'RO', color: '#f59e0b', tier: 2 },
  { name: 'Constanța',    coords: [44.1598, 28.6348], region: 'Constanța',           country: 'RO', color: '#f59e0b', tier: 2 },
  { name: 'Craiova',      coords: [44.3302, 23.7949], region: 'Dolj',                country: 'RO', color: '#f59e0b', tier: 3 },
  { name: 'Brașov',       coords: [45.6579, 25.6012], region: 'Brașov',              country: 'RO', color: '#f59e0b', tier: 3 },
  { name: 'Galați',       coords: [45.4353, 28.0080], region: 'Galați',              country: 'RO', color: '#f59e0b', tier: 3 },
  { name: 'Ploiești',     coords: [44.9362, 26.0290], region: 'Prahova',             country: 'RO', color: '#f59e0b', tier: 3 },
  { name: 'Oradea',       coords: [47.0465, 21.9189], region: 'Bihor',               country: 'RO', color: '#f59e0b', tier: 3 },

  /* ── Hongrie (8) ── */
  { name: 'Budapest',     coords: [47.4979, 19.0402], region: 'Budapest',            country: 'HU', color: '#16a34a', tier: 1, capital: true },
  { name: 'Debrecen',     coords: [47.5316, 21.6273], region: 'Hajdú-Bihar',         country: 'HU', color: '#16a34a', tier: 3 },
  { name: 'Szeged',       coords: [46.2530, 20.1414], region: 'Csongrád',            country: 'HU', color: '#16a34a', tier: 3 },
  { name: 'Miskolc',      coords: [48.1035, 20.7784], region: 'Borsod-Abaúj-Zemplén', country: 'HU', color: '#16a34a', tier: 3 },
  { name: 'Pécs',         coords: [46.0727, 18.2323], region: 'Baranya',             country: 'HU', color: '#16a34a', tier: 3 },
  { name: 'Győr',         coords: [47.6875, 17.6504], region: 'Győr-Moson-Sopron',   country: 'HU', color: '#16a34a', tier: 3 },
  { name: 'Nyíregyháza',  coords: [47.9554, 21.7167], region: 'Szabolcs-Szatmár-Bereg', country: 'HU', color: '#16a34a', tier: 4 },
  { name: 'Kecskemét',    coords: [46.8964, 19.6897], region: 'Bács-Kiskun',         country: 'HU', color: '#16a34a', tier: 4 },

  /* ── Croatie (6) ── */
  { name: 'Zagreb',      coords: [45.8150, 15.9819], region: 'Zagreb',                  country: 'HR', color: '#dc2626', tier: 1, capital: true },
  { name: 'Split',       coords: [43.5081, 16.4402], region: 'Dalmatie',                country: 'HR', color: '#dc2626', tier: 2 },
  { name: 'Rijeka',      coords: [45.3271, 14.4422], region: 'Primorje-Gorski Kotar',   country: 'HR', color: '#dc2626', tier: 2 },
  { name: 'Osijek',      coords: [45.5511, 18.6939], region: 'Osijek-Baranja',          country: 'HR', color: '#dc2626', tier: 3 },
  { name: 'Zadar',       coords: [44.1194, 15.2314], region: 'Zadar',                   country: 'HR', color: '#dc2626', tier: 3 },
  { name: 'Dubrovnik',   coords: [42.6507, 18.0944], region: 'Dubrovnik-Neretva',       country: 'HR', color: '#dc2626', tier: 2 },

  /* ── Serbie (6) ── */
  { name: 'Belgrade',    coords: [44.7866, 20.4489], region: 'Belgrade',                country: 'RS', color: '#2563eb', tier: 1, capital: true },
  { name: 'Novi Sad',    coords: [45.2671, 19.8335], region: 'Voïvodine',               country: 'RS', color: '#2563eb', tier: 2 },
  { name: 'Niš',         coords: [43.3209, 21.8958], region: 'Nišava',                  country: 'RS', color: '#2563eb', tier: 3 },
  { name: 'Kragujevac',  coords: [44.0128, 20.9114], region: 'Šumadija',                country: 'RS', color: '#2563eb', tier: 3 },
  { name: 'Subotica',    coords: [46.1005, 19.6650], region: 'Voïvodine',               country: 'RS', color: '#2563eb', tier: 4 },
  { name: 'Zrenjanin',   coords: [45.3836, 20.3819], region: 'Banat central',           country: 'RS', color: '#2563eb', tier: 4 },

  /* ── Bulgarie (7) ── */
  { name: 'Sofia',       coords: [42.6977, 23.3219], region: 'Sofia',                   country: 'BG', color: '#16a34a', tier: 1, capital: true },
  { name: 'Plovdiv',     coords: [42.1354, 24.7453], region: 'Plovdiv',                 country: 'BG', color: '#16a34a', tier: 2 },
  { name: 'Varna',       coords: [43.2141, 27.9147], region: 'Varna',                   country: 'BG', color: '#16a34a', tier: 2 },
  { name: 'Burgas',      coords: [42.5048, 27.4626], region: 'Bourgas',                 country: 'BG', color: '#16a34a', tier: 2 },
  { name: 'Ruse',        coords: [43.8356, 25.9657], region: 'Roussé',                  country: 'BG', color: '#16a34a', tier: 3 },
  { name: 'Stara Zagora', coords: [42.4258, 25.6345], region: 'Stara Zagora',           country: 'BG', color: '#16a34a', tier: 3 },
  { name: 'Pleven',      coords: [43.4170, 24.6067], region: 'Pleven',                  country: 'BG', color: '#16a34a', tier: 4 },

  /* ── Bosnie-Herzégovine (5) ── */
  { name: 'Sarajevo',    coords: [43.8563, 18.4131], region: 'Sarajevo',                country: 'BA', color: '#f59e0b', tier: 1, capital: true },
  { name: 'Banja Luka',  coords: [44.7722, 17.1910], region: 'Bosnie',                  country: 'BA', color: '#f59e0b', tier: 2 },
  { name: 'Mostar',      coords: [43.3438, 17.8078], region: 'Herzégovine-Neretva',     country: 'BA', color: '#f59e0b', tier: 2 },
  { name: 'Tuzla',       coords: [44.5384, 18.6735], region: 'Tuzla',                   country: 'BA', color: '#f59e0b', tier: 3 },
  { name: 'Zenica',      coords: [44.2017, 17.9039], region: 'Zenica-Doboj',            country: 'BA', color: '#f59e0b', tier: 3 },

  /* ── Slovénie (5) ── */
  { name: 'Ljubljana',   coords: [46.0569, 14.5058], region: 'Slovénie centrale',       country: 'SI', color: '#0ea5e9', tier: 1, capital: true },
  { name: 'Maribor',     coords: [46.5547, 15.6459], region: 'Styrie',                  country: 'SI', color: '#0ea5e9', tier: 2 },
  { name: 'Kranj',       coords: [46.2389, 14.3556], region: 'Haute-Carniole',          country: 'SI', color: '#0ea5e9', tier: 3 },
  { name: 'Koper',       coords: [45.5481, 13.7302], region: 'Littoral',                country: 'SI', color: '#0ea5e9', tier: 3 },
  { name: 'Celje',       coords: [46.2311, 15.2683], region: 'Styrie',                  country: 'SI', color: '#0ea5e9', tier: 4 },

  /* ── Albanie (5) ── */
  { name: 'Tirana',      coords: [41.3275, 19.8187], region: 'Tirana',                  country: 'AL', color: '#b91c1c', tier: 1, capital: true },
  { name: 'Durrës',      coords: [41.3231, 19.4414], region: 'Durrës',                  country: 'AL', color: '#b91c1c', tier: 2 },
  { name: 'Vlorë',       coords: [40.4661, 19.4914], region: 'Vlorë',                   country: 'AL', color: '#b91c1c', tier: 3 },
  { name: 'Shkodër',     coords: [42.0693, 19.5033], region: 'Shkodër',                 country: 'AL', color: '#b91c1c', tier: 3 },
  { name: 'Elbasan',     coords: [41.1125, 20.0822], region: 'Elbasan',                 country: 'AL', color: '#b91c1c', tier: 4 },

  /* ── Macédoine du Nord (5) ── */
  { name: 'Skopje',      coords: [41.9981, 21.4254], region: 'Skopje',                  country: 'MK', color: '#f97316', tier: 1, capital: true },
  { name: 'Bitola',      coords: [41.0297, 21.3292], region: 'Pélagonie',               country: 'MK', color: '#f97316', tier: 3 },
  { name: 'Ohrid',       coords: [41.1231, 20.8016], region: 'Sud-Ouest',               country: 'MK', color: '#f97316', tier: 2 },
  { name: 'Tetovo',      coords: [42.0106, 20.9714], region: 'Polog',                   country: 'MK', color: '#f97316', tier: 4 },
  { name: 'Kumanovo',    coords: [42.1322, 21.7144], region: 'Nord-Est',                country: 'MK', color: '#f97316', tier: 4 },

  /* ── Monténégro (5) ── */
  { name: 'Podgorica',   coords: [42.4304, 19.2594], region: 'Podgorica',               country: 'ME', color: '#0891b2', tier: 1, capital: true },
  { name: 'Nikšić',      coords: [42.7731, 18.9445], region: 'Nikšić',                  country: 'ME', color: '#0891b2', tier: 3 },
  { name: 'Herceg Novi', coords: [42.4531, 18.5372], region: 'Herceg Novi',             country: 'ME', color: '#0891b2', tier: 2 },
  { name: 'Budva',       coords: [42.2911, 18.8400], region: 'Budva',                   country: 'ME', color: '#0891b2', tier: 2 },
  { name: 'Kotor',       coords: [42.4247, 18.7712], region: 'Kotor',                   country: 'ME', color: '#0891b2', tier: 2 },

  /* ── Estonie (5) ── */
  { name: 'Tallinn',     coords: [59.4370, 24.7536], region: 'Harju',                   country: 'EE', color: '#2563eb', tier: 1, capital: true },
  { name: 'Tartu',       coords: [58.3776, 26.7290], region: 'Tartu',                   country: 'EE', color: '#2563eb', tier: 2 },
  { name: 'Narva',       coords: [59.3797, 28.1791], region: 'Ida-Viru',                country: 'EE', color: '#2563eb', tier: 3 },
  { name: 'Pärnu',       coords: [58.3859, 24.4971], region: 'Pärnu',                   country: 'EE', color: '#2563eb', tier: 3 },
  { name: 'Viljandi',    coords: [58.3639, 25.5900], region: 'Viljandi',                country: 'EE', color: '#2563eb', tier: 4 },

  /* ── Lettonie (5) ── */
  { name: 'Riga',        coords: [56.9496, 24.1052], region: 'Riga',                    country: 'LV', color: '#dc2626', tier: 1, capital: true },
  { name: 'Daugavpils',  coords: [55.8747, 26.5360], region: 'Latgale',                 country: 'LV', color: '#dc2626', tier: 3 },
  { name: 'Liepāja',     coords: [56.5047, 21.0108], region: 'Kurzeme',                 country: 'LV', color: '#dc2626', tier: 3 },
  { name: 'Jelgava',     coords: [56.6511, 23.7214], region: 'Zemgale',                 country: 'LV', color: '#dc2626', tier: 3 },
  { name: 'Ventspils',   coords: [57.3941, 21.5647], region: 'Kurzeme',                 country: 'LV', color: '#dc2626', tier: 4 },

  /* ── Lituanie (5) ── */
  { name: 'Vilnius',     coords: [54.6872, 25.2797], region: 'Vilnius',                 country: 'LT', color: '#f59e0b', tier: 1, capital: true },
  { name: 'Kaunas',      coords: [54.8985, 23.9036], region: 'Kaunas',                  country: 'LT', color: '#f59e0b', tier: 2 },
  { name: 'Klaipėda',    coords: [55.7033, 21.1443], region: 'Klaipėda',                country: 'LT', color: '#f59e0b', tier: 2 },
  { name: 'Šiauliai',    coords: [55.9333, 23.3167], region: 'Šiauliai',                country: 'LT', color: '#f59e0b', tier: 3 },
  { name: 'Panevėžys',   coords: [55.7348, 24.3575], region: 'Panevėžys',               country: 'LT', color: '#f59e0b', tier: 3 },

  /* ── Slovaquie (6) ── */
  { name: 'Bratislava',  coords: [48.1486, 17.1077], region: 'Bratislava',              country: 'SK', color: '#2563eb', tier: 1, capital: true },
  { name: 'Košice',      coords: [48.7164, 21.2611], region: 'Košice',                  country: 'SK', color: '#2563eb', tier: 2 },
  { name: 'Prešov',      coords: [48.9975, 21.2393], region: 'Prešov',                  country: 'SK', color: '#2563eb', tier: 3 },
  { name: 'Žilina',      coords: [49.2231, 18.7394], region: 'Žilina',                  country: 'SK', color: '#2563eb', tier: 3 },
  { name: 'Nitra',       coords: [48.3069, 18.0864], region: 'Nitra',                   country: 'SK', color: '#2563eb', tier: 3 },
  { name: 'Banská Bystrica', coords: [48.7395, 19.1532], region: 'Banská Bystrica',     country: 'SK', color: '#2563eb', tier: 3 },

  /* ── Ukraine (8) ── */
  { name: 'Kyiv',        coords: [50.4501, 30.5234], region: 'Kyiv',                    country: 'UA', color: '#2563eb', tier: 1, capital: true },
  { name: 'Kharkiv',     coords: [49.9935, 36.2304], region: 'Kharkiv',                 country: 'UA', color: '#2563eb', tier: 2 },
  { name: 'Odesa',       coords: [46.4825, 30.7233], region: 'Odessa',                  country: 'UA', color: '#2563eb', tier: 2 },
  { name: 'Dnipro',      coords: [48.4647, 35.0462], region: 'Dnipropetrovsk',          country: 'UA', color: '#2563eb', tier: 2 },
  { name: 'Lviv',        coords: [49.8397, 24.0297], region: 'Lviv',                    country: 'UA', color: '#2563eb', tier: 2 },
  { name: 'Zaporizhzhia', coords: [47.8388, 35.1396], region: 'Zaporizhzhia',           country: 'UA', color: '#2563eb', tier: 3 },
  { name: 'Vinnytsia',   coords: [49.2331, 28.4682], region: 'Vinnytsia',               country: 'UA', color: '#2563eb', tier: 3 },
  { name: 'Poltava',     coords: [49.5883, 34.5514], region: 'Poltava',                 country: 'UA', color: '#2563eb', tier: 3 },

  /* ── Moldavie (5) ── */
  { name: 'Chișinău',    coords: [47.0105, 28.8638], region: 'Chișinău',                country: 'MD', color: '#0046AE', tier: 1, capital: true },
  { name: 'Bălți',       coords: [47.7539, 27.9189], region: 'Bălți',                   country: 'MD', color: '#0046AE', tier: 3 },
  { name: 'Cahul',       coords: [45.9044, 28.1944], region: 'Cahul',                   country: 'MD', color: '#0046AE', tier: 4 },
  { name: 'Orhei',       coords: [47.3831, 28.8231], region: 'Orhei',                   country: 'MD', color: '#0046AE', tier: 4 },
  { name: 'Ungheni',     coords: [47.2108, 27.8005], region: 'Ungheni',                 country: 'MD', color: '#0046AE', tier: 4 },

  /* ── Biélorussie (6) ── */
  { name: 'Minsk',       coords: [53.9006, 27.5590], region: 'Minsk',                   country: 'BY', color: '#C8313E', tier: 1, capital: true },
  { name: 'Gomel',       coords: [52.4345, 30.9754], region: 'Gomel',                   country: 'BY', color: '#C8313E', tier: 2 },
  { name: 'Mogilev',     coords: [53.9007, 30.3319], region: 'Moguilev',                country: 'BY', color: '#C8313E', tier: 2 },
  { name: 'Vitebsk',     coords: [55.1904, 30.2049], region: 'Vitebsk',                 country: 'BY', color: '#C8313E', tier: 2 },
  { name: 'Grodno',      coords: [53.6694, 23.8131], region: 'Grodno',                  country: 'BY', color: '#C8313E', tier: 2 },
  { name: 'Brest-Litovsk', coords: [52.0976, 23.7341], region: 'Brest',                 country: 'BY', color: '#C8313E', tier: 2 },

  /* ── Islande (5) ── */
  { name: 'Reykjavík',   coords: [64.1466, -21.9426], region: 'Höfuðborgarsvæðið',       country: 'IS', color: '#02529C', tier: 1, capital: true },
  { name: 'Kópavogur',   coords: [64.1110, -21.9089], region: 'Höfuðborgarsvæðið',       country: 'IS', color: '#02529C', tier: 3 },
  { name: 'Hafnarfjörður', coords: [64.0671, -21.9377], region: 'Höfuðborgarsvæðið',     country: 'IS', color: '#02529C', tier: 3 },
  { name: 'Akureyri',    coords: [65.6835, -18.1002], region: 'Norðurland eystra',       country: 'IS', color: '#02529C', tier: 2 },
  { name: 'Reykjanesbær', coords: [63.9981, -22.5610], region: 'Suðurnes',               country: 'IS', color: '#02529C', tier: 3 },

  /* ── Luxembourg (5) ── */
  { name: 'Luxembourg',  coords: [49.6116, 6.1319],  region: 'Luxembourg',               country: 'LU', color: '#00A1DE', tier: 1, capital: true },
  { name: 'Esch-sur-Alzette', coords: [49.4958, 5.9806], region: 'Esch-sur-Alzette',     country: 'LU', color: '#00A1DE', tier: 2 },
  { name: 'Differdange', coords: [49.5239, 5.8914],  region: 'Esch-sur-Alzette',         country: 'LU', color: '#00A1DE', tier: 3 },
  { name: 'Dudelange',   coords: [49.4806, 6.0875],  region: 'Esch-sur-Alzette',         country: 'LU', color: '#00A1DE', tier: 3 },
  { name: 'Ettelbruck',  coords: [49.8475, 6.1044],  region: 'Diekirch',                 country: 'LU', color: '#00A1DE', tier: 3 },

  /* ── Malte (5) ── */
  { name: 'Valletta',    coords: [35.8989, 14.5146], region: 'Port',                     country: 'MT', color: '#CF142B', tier: 1, capital: true },
  { name: 'Birkirkara',  coords: [35.8971, 14.4614], region: 'Centre',                   country: 'MT', color: '#CF142B', tier: 3 },
  { name: 'Sliema',      coords: [35.9125, 14.5019], region: 'Port',                     country: 'MT', color: '#CF142B', tier: 3 },
  { name: 'Mosta',       coords: [35.9095, 14.4256], region: 'Nord',                     country: 'MT', color: '#CF142B', tier: 3 },
  { name: 'Victoria',    coords: [36.0443, 14.2393], region: 'Gozo',                     country: 'MT', color: '#CF142B', tier: 2 },

  /* ── Chypre (5) ── */
  { name: 'Nicosia',     coords: [35.1856, 33.3823], region: 'Nicosie',                 country: 'CY', color: '#D57800', tier: 1, capital: true },
  { name: 'Limassol',    coords: [34.7071, 33.0226], region: 'Limassol',                country: 'CY', color: '#D57800', tier: 2 },
  { name: 'Larnaca',     coords: [34.9003, 33.6232], region: 'Larnaca',                 country: 'CY', color: '#D57800', tier: 2 },
  { name: 'Paphos',      coords: [34.7754, 32.4245], region: 'Paphos',                  country: 'CY', color: '#D57800', tier: 2 },
  { name: 'Paralimni',   coords: [35.0397, 33.9825], region: 'Famagouste',              country: 'CY', color: '#D57800', tier: 3 }

];
