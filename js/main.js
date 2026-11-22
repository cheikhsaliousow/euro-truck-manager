/* ============================================================
   Boucle principale : horloge, missions, sauvegarde.
   ============================================================ */

import { S } from './store.js';
import { initUI, updateLiveUI } from './ui.js';
import { initStart } from './start.js';
import { saveGame, autosave } from './persistence.js';
import { advanceRealTime } from './clock.js';
import { tickMissions, tickMarket, tickRequests } from './missions.js';
import { tickLoan } from './bank.js';
import { updateCandidates, tickDriverPayroll } from './drivers.js';
import { invalidateMap, updateTruckPosition } from './map.js';

function boot() {
  initUI();
  initStart();

  let last = Date.now();
  setInterval(() => {
    const now = Date.now();
    const delta = now - last;
    last = now;
    if (!S.started) return;

    advanceRealTime(delta);
    tickMissions();
    tickMarket();
    tickRequests();
    tickLoan();
    updateCandidates();
    tickDriverPayroll();
    updateLiveUI();
    if ((S.missions || []).some(mission => mission.phase === 'driving')) updateTruckPosition();
    autosave();
  }, 250);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveGame();
  });
  window.addEventListener('beforeunload', () => saveGame());
  window.addEventListener('resize', invalidateMap);

  /* Accès de debug dans la console du navigateur. */
  window.ETM = { S };
}

boot();
