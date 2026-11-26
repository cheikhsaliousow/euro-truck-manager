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
import { tickIncomeTax } from './tax.js';
import { updateCandidates, tickDriverPayroll, tickDriverCondition, tickDriverContracts } from './drivers.js';
import { advanceMarket } from './market.js';
import { notify } from './feedback.js';
import { ensureMap, invalidateMap, updateTruckPosition } from './map.js';
import { tickFleetMaintenance, tickTransfers, tickDriverFuel } from './fleet.js';
import { watchEconomy } from './anti-cheat.js';
import { syncOnlineRanking } from './online-ranking.js';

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
    tickIncomeTax();
    const marketTick = advanceMarket();
    if (marketTick.changed) {
      marketTick.newEvents.forEach(event => notify(
        'Marché',
        `${event.label} · effet ${event.multiplier > 1 ? '+' : ''}${Math.round((event.multiplier - 1) * 100)} %`,
        'finance'
      ));
    }
    updateCandidates();
    tickDriverContracts();
    tickDriverPayroll();
    tickDriverCondition();
    tickFleetMaintenance();
    tickTransfers();
    tickDriverFuel();
    watchEconomy();
    syncOnlineRanking();
    updateLiveUI();
    ensureMap();
    if ((S.missions || []).some(mission => mission.phase === 'driving')) updateTruckPosition();
    autosave();
  }, 250);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveGame();
    else ensureMap();
  });
  window.addEventListener('pageshow', () => ensureMap());
  window.addEventListener('focus', () => ensureMap());
  window.addEventListener('beforeunload', () => saveGame());
  window.addEventListener('resize', invalidateMap);

  /* Accès de debug dans la console du navigateur. */
  window.ETM = { S };

  /* Test de charge interne : ouvrir le jeu avec ?stress=200. */
  const stressCount = Number(new URLSearchParams(window.location.search).get('stress') || 0);
  if (stressCount > 0) {
    const stressTimer = setInterval(() => {
      if (!S.started || !S.map) return;
      clearInterval(stressTimer);
      import('./stress.js').then(module => {
        module.startFleetStress(stressCount);
        window.ETM.stress = module.startFleetStress;
      }).catch(() => {});
    }, 500);
  }
}

boot();
