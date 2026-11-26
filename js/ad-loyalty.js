/* ============================================================
   Parcours de fidélité publicitaire.
   30 jours, une publicité minimum par jour pour débloquer
   le jour suivant. Le jour 15 offre l'Auvray E-10, le jour 30
   l'Auvray C35. Entre ces paliers : pièces et argent.
   ============================================================ */

export const LOYALTY_DAYS = 30;

/* Véhicules offerts. Le joueur les reçoit même s'il possède déjà
   le modèle : un doublon reste possible dans la flotte. */
export const LOYALTY_VEHICLES = {
  15: 'auvray-e10',
  30: 'auvray-c35'
};

/* Photos détourées fournies pour la page Récompenses. */
export const LOYALTY_PHOTOS = {
  'auvray-e10': 'assets/vehicles/auvray-e10-reward.png',
  'auvray-c35': 'assets/vehicles/auvray-c35-reward.png'
};

export function loyaltyPhoto(modelId) {
  return LOYALTY_PHOTOS[modelId] || null;
}

/* Paliers importants hors véhicules. */
const MILESTONES = {
  5: { money: 2500, coins: 5 },
  7: { money: 3000, coins: 25 },
  10: { money: 6000, coins: 10 },
  14: { money: 10000, coins: 12 },
  20: { money: 12000, coins: 15 },
  25: { money: 15000, coins: 18 }
};

function baseReward(day) {
  if (day % 2 === 1) {
    return { money: 500, coins: 2 + Math.floor(day / 6) };
  }
  return { money: 750 + day * 80, coins: 1 };
}

function buildSchedule() {
  const days = [];
  for (let day = 1; day <= LOYALTY_DAYS; day += 1) {
    const vehicle = LOYALTY_VEHICLES[day] || null;
    if (vehicle) {
      days.push({
        day,
        money: day === 15 ? 5000 : 10000,
        coins: day === 15 ? 10 : 25,
        vehicle
      });
      continue;
    }
    const milestone = MILESTONES[day];
    days.push({
      day,
      money: milestone ? milestone.money : baseReward(day).money,
      coins: milestone ? milestone.coins : baseReward(day).coins,
      vehicle: null
    });
  }
  return days;
}

export const LOYALTY_REWARDS = buildSchedule();

function clampProgress(value) {
  return Math.max(0, Math.min(LOYALTY_DAYS, Number(value) || 0));
}

export function loyaltyReward(day) {
  const index = Math.max(0, Math.min(LOYALTY_DAYS - 1, (Number(day) || 1) - 1));
  return LOYALTY_REWARDS[index];
}

export function loyaltyVehicleReward(day) {
  const reward = loyaltyReward(day);
  return reward && reward.vehicle ? reward : null;
}

/* Marque le jour comme débloqué après la première publicité du jour.
   Une seule journée peut être débloquée par jour de jeu. */
export function unlockLoyalty(state, gameMinutes) {
  const progress = clampProgress(state && state.progress);
  const ready = !!(state && state.ready);
  const lastDay = Number.isFinite(Number(state && state.lastDay))
    ? Number(state.lastDay)
    : -1;
  const normalized = { progress, ready, lastDay, changed: false };
  if (progress >= LOYALTY_DAYS) return normalized;
  if (ready) return normalized;
  const today = Math.floor(Math.max(0, Number(gameMinutes) || 0) / 1440);
  if (lastDay === today) return normalized;
  return {
    progress,
    ready: true,
    lastDay: today,
    changed: true,
    day: progress + 1
  };
}

/* Récupère la récompense du prochain jour. La disponibilité est
   contrôlée par l'état « ready », alimenté par la publicité. */
export function claimLoyalty(state) {
  const progress = clampProgress(state && state.progress);
  if (progress >= LOYALTY_DAYS) {
    return { claimed: false, reason: 'Le parcours de 30 jours est terminé.' };
  }
  if (!state || !state.ready) {
    return { claimed: false, reason: 'Regardez une publicité aujourd’hui pour débloquer ce jour.' };
  }
  const day = progress + 1;
  return {
    claimed: true,
    day,
    reward: loyaltyReward(day),
    progress: day,
    ready: false,
    lastDay: Number.isFinite(Number(state.lastDay)) ? Number(state.lastDay) : -1
  };
}

export function loyaltySummary(state) {
  const progress = clampProgress(state && state.progress);
  return {
    progress,
    total: LOYALTY_DAYS,
    percent: Math.round((progress / LOYALTY_DAYS) * 100),
    nextDay: progress < LOYALTY_DAYS ? progress + 1 : 0,
    nextReward: progress < LOYALTY_DAYS ? loyaltyReward(progress + 1) : null,
    ready: !!(state && state.ready) && progress < LOYALTY_DAYS,
    complete: progress >= LOYALTY_DAYS
  };
}
