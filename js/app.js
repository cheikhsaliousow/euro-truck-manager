/* ============================================================
   Euro Truck Manager — point d'entrée.
   Modules ES, sans build : servir le dossier par HTTP.
   ============================================================ */

import './store.js';
import './utils.js';
import './data-cities.js';
import './data-world.js';
import './continents.js';
import './data.js';
import './clock.js';
import './routing.js';
import './map-tiles.js';
import './map.js';
import './finance.js';
import './feedback.js';
import './settings.js';
import './bank.js';
import './drivers.js';
import './objectives.js';
import './missions.js';
import './pages.js';
import './ui.js';
import './persistence.js';
import './start.js';
import './main.js';

/* Application installable sur Android / Chrome. */
const isEmbeddedApp = location.hostname === 'appassets.androidplatform.net';
if ('serviceWorker' in navigator && !isEmbeddedApp) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

let installPrompt = null;
const installButton = document.getElementById('install-app');

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  if (installButton && /Android/i.test(navigator.userAgent)) {
    installButton.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  }
});

installButton?.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  try { await installPrompt.userChoice; } catch (error) { /* ignoré */ }
  installPrompt = null;
  installButton.classList.add('hidden');
});

window.addEventListener('appinstalled', () => {
  installButton?.classList.add('hidden');
});

