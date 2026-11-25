/* ============================================================
   Réglages généraux de l'application.
   Comme dans Euro Coach Manager : ils vivent hors de la
   sauvegarde de partie (une réinitialisation de partie les garde).
   ============================================================ */

const KEY = 'etm.settings.v1';

const DEFAULTS = {
  autosave: true,
  quality: 'auto',
  mailNotif: true,
  notifFinance: true,
  notifFleet: true,
  notifTransport: true,
  notifAlerts: true,
  onlineRanking: false
};

export const settings = { ...DEFAULTS };

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return settings;
    const saved = JSON.parse(raw);
    Object.keys(DEFAULTS).forEach(key => {
      if (saved[key] != null) settings[key] = saved[key];
    });
  } catch (error) { /* réglages illisibles : on garde les valeurs par défaut */ }
  return settings;
}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (error) { /* stockage plein */ }
}

export function setSetting(key, value) {
  if (!(key in DEFAULTS)) return;
  settings[key] = value;
  saveSettings();
  if (key === 'quality') applyQuality();
}

export function resetSettings() {
  Object.assign(settings, DEFAULTS);
  saveSettings();
  applyQuality();
}

/* Qualité graphique : même logique que le coach. */
export function detectedQuality() {
  const memory = Number(navigator.deviceMemory) || 0;
  const cores = Number(navigator.hardwareConcurrency) || 0;
  const dpr = Number(window.devicePixelRatio) || 1;
  let score = 0;
  if (memory >= 8) score += 3;
  else if (memory >= 6) score += 2;
  else if (memory >= 4) score += 1;
  else if (memory && memory <= 2) score -= 2;
  if (cores >= 8) score += 2;
  else if (cores >= 6) score += 1;
  else if (cores && cores <= 4) score -= 1;
  if (dpr >= 2.5) score += 1;
  if (score >= 3) return 'high';
  if (score <= -1) return 'low';
  return 'medium';
}

export function qualityTier() {
  if (settings.quality === 'high') return 'high';
  if (settings.quality === 'low') return 'low';
  return detectedQuality();
}

export function applyQuality() {
  const tier = qualityTier();
  const body = document.body;
  if (!body) return tier;
  body.classList.toggle('quality-high', tier === 'high');
  body.classList.toggle('quality-low', tier === 'low');
  body.dataset.quality = tier;
  return tier;
}

/* Une notification de cette catégorie doit-elle être affichée ? */
export function notificationsAllowed(type) {
  if (!settings.mailNotif) return false;
  if (type === 'finance') return settings.notifFinance;
  if (type === 'fleet') return settings.notifFleet;
  if (type === 'mission' || type === 'transport') return settings.notifTransport;
  return settings.notifAlerts;
}

loadSettings();
if (typeof document !== 'undefined') {
  if (document.body) applyQuality();
  else document.addEventListener('DOMContentLoaded', () => applyQuality(), { once: true });
}
