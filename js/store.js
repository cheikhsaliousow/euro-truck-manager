/* ============================================================
   État unique du jeu.
   Tout module lit/écrit dans S ; aucun état métier ailleurs.
   ============================================================ */

export const S = {
  version: 1,

  /* Partie */
  started: false,
  company: null,
  activeSaveSlot: 1,

  /* Temps */
  gameMinutes: 0,
  lastRealMs: Date.now(),
  lastSaveMs: Date.now(),

  /* Argent */
  money: 0,
  coins: 0,
  coinsEarned: 0,
  adDay: 0,
  adsWatched: 0,
  adCoinsEarned: 0,
  premiumPackPurchased: false,
  premiumPackPurchasedAt: 0,
  essentialPackPurchased: false,
  essentialPackPurchasedAt: 0,
  heavyPackPurchased: false,
  heavyPackPurchasedAt: 0,
  urbanPackPurchased: false,
  urbanPackPurchasedAt: 0,
  transactions: [],
  totals: { revenue: 0, cost: 0, missions: 0, km: 0 },

  /* Flotte */
  fleet: [],
  activeVehicleId: null,
  trailers: [],
  activeTrailerId: null,
  truck: null,
  missions: [],
  missionSelectedId: null,
  offers: [],
  history: [],

  /* Interface */
  view: 'carte',
  shopTab: 'packs',
  missionTab: 'active',
  fleetTab: 'mine',
  parkTab: 'trucks',
  driverDraft: null,
  fleetIndex: 0,
  trailerIndex: 0,
  trailerShop: false,
  selectedOfferId: null,
  candidates: [],
  drivers: [],
  nextCandidateAt: 0,
  driverPayrollAt: 0,
  histPeriod: 7,
  histStatus: '',
  notifications: [],
  unread: 0,
  mailFolder: 'demandes',
  mailCountry: null,
  mailCategory: 'all',
  mailTruckChoice: null,
  publicMarketSeq: 0,
  objectivesClaimed: {},
  deliveredCities: [],
  career: null,
  coinLedger: [],
  security: { anomalies: 0, lastAt: 0, lastReason: '', recoveredFromBackup: false },
  playerId: null,
  playerSecret: null,
  rankingClaimedSeasons: [],
  mailSearch: '',
  mailSelectedId: null,
  mailCandidateId: null,
  mailDriverId: null,

  /* Banque */
  loan: null,

  /* Impôt sur le revenu */
  tax: {
    periodStart: 0,
    revenueStart: 0,
    costStart: 0,
    paidTotal: 0,
    lastBillAt: 0,
    lastBillAmount: 0,
    lastProfit: 0
  },

  /* Marché */
  market: null,

  /* Carte et sites */
  sites: [],
  sitesContinent: null,
  sitesVersion: 0,
  map: null,
  mapReady: false,
  layers: {},
  truckMarker: null,
  vehicleMarkers: new Map(),
  routeLine: null,
  routeFocused: false,
  cityMarkers: new Map(),
};
