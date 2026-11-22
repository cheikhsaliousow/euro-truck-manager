/* ============================================================
   Drapeaux des pays jouables.
   Images locales (assets/flags, PNG 80 px) : aucun réseau,
   rendu identique sur tous les systèmes, y compris Windows.
   ============================================================ */

const COUNTRY_CODES = {
  'France': 'FR',
  'Allemagne': 'DE',
  'Italie': 'IT',
  'Espagne': 'ES',
  'Royaume-Uni': 'GB',
  'Japon': 'JP',
  'États-Unis': 'US',
  'USA': 'US',
  'Brésil': 'BR',
  'Canada': 'CA',
  'Suède': 'SE',
  'Belgique': 'BE',
  'Pays-Bas': 'NL',
  'Autriche': 'AT',
  'Tchéquie': 'CZ',
  'République tchèque': 'CZ',
  'Irlande': 'IE',
  'Danemark': 'DK',
  'Pologne': 'PL',
  'Norvège': 'NO',
  'Finlande': 'FI',
  'Grèce': 'GR',
  'Roumanie': 'RO',
  'Hongrie': 'HU',
  'Croatie': 'HR',
  'Serbie': 'RS',
  'Bulgarie': 'BG',
  'Bosnie-Herzégovine': 'BA',
  'Slovénie': 'SI',
  'Albanie': 'AL',
  'Macédoine du Nord': 'MK',
  'Monténégro': 'ME',
  'Estonie': 'EE',
  'Lettonie': 'LV',
  'Lituanie': 'LT',
  'Slovaquie': 'SK',
  'Ukraine': 'UA',
  'Moldavie': 'MD',
  'Biélorussie': 'BY',
  'Islande': 'IS',
  'Luxembourg': 'LU',
  'Malte': 'MT',
  'Chypre': 'CY',
  'Suisse': 'CH',
  'Corée du Sud': 'KR',
  'Russie': 'RU',
  'Australie': 'AU',
  'Chili': 'CL',
  'Argentine': 'AR',
  'Afrique du Sud': 'ZA',
  'Afr. du Sud': 'ZA',
  'Mexique': 'MX',
  'Turquie': 'TR',
  'Inde': 'IN',
  'Chine': 'CN',
  'Maroc': 'MA',
  'Égypte': 'EG',
  'Nigeria': 'NG',
  'Kenya': 'KE',
  'Sénégal': 'SN',
  'Tunisie': 'TN',
  'Algérie': 'DZ',
  'Nouvelle-Zélande': 'NZ'
};

export function countryCodeFromName(name) {
  const raw = String(name || '').trim();
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  return COUNTRY_CODES[raw] || '';
}

/* Drapeau par code ISO (« FR », « DE »…). Renvoie '' si inconnu. */
export function countryFlagSVG(code, height = 14) {
  const iso = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(iso)) return '';
  return `<img class="country-flag-img" src="assets/flags/${iso.toLowerCase()}.png" alt="" width="24" height="${height}" loading="eager" decoding="async" style="height:${height}px;width:auto">`;
}
