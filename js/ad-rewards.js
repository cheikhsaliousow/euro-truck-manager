/* ============================================================
   Récompenses publicitaires quotidiennes.
   Format retenu : rewarded video de 15 s, lancée volontairement
   par le joueur. C'est le format le plus rentable et le moins
   intrusif pour ce type de récompense.
   Cinq publicités par jour, avec une récompense croissante.
   Le compteur repart à zéro chaque jour de jeu.
   ============================================================ */

export const AD_FORMAT = 'rewarded-video';
export const AD_REWARDS = [2, 3, 4, 5, 6];
export const ADS_PER_DAY = AD_REWARDS.length;
export const AD_TOTAL_COINS = AD_REWARDS.reduce((sum, value) => sum + value, 0);
export const AD_SECONDS = 15;
export const AD_CHEST_COINS = 5;
export const AD_CHEST_CASH = 5000;
export const AD_STREAK_DAYS = 7;
export const AD_STREAK_COINS = 25;
export const REPAIR_ADS_PER_DAY = 3;
export const REPAIR_WEAR_PERCENT = 25;

export function adDay(gameMinutes) {
  return Math.floor(Math.max(0, Number(gameMinutes) || 0) / 1440);
}

export function adProgress(gameMinutes, day, watched) {
  const today = adDay(gameMinutes);
  const count = Number(day) === today
    ? Math.max(0, Math.min(ADS_PER_DAY, Number(watched) || 0))
    : 0;
  return {
    day: today,
    watched: count,
    remaining: ADS_PER_DAY - count,
    nextReward: count < ADS_PER_DAY ? AD_REWARDS[count] : 0,
    totalReward: AD_TOTAL_COINS,
    rewards: AD_REWARDS
  };
}

export function adChestProgress(gameMinutes, chestDay) {
  const today = adDay(gameMinutes);
  return {
    day: today,
    ready: Number(chestDay) !== today,
    claimed: Number(chestDay) === today
  };
}

export function claimAdChest(gameMinutes, day, watched, chestDay, streak, lastFullDay) {
  const progress = adProgress(gameMinutes, day, watched);
  if (progress.remaining > 0) {
    return { claimed: false, reason: `Terminez les ${ADS_PER_DAY} publicités du jour.` };
  }
  if (Number(chestDay) === progress.day) {
    return { claimed: false, reason: 'Le coffre du jour est déjà ouvert.' };
  }
  const continued = Number(lastFullDay) === progress.day - 1;
  const nextStreak = continued ? Math.max(0, Number(streak) || 0) + 1 : 1;
  const weekly = nextStreak % AD_STREAK_DAYS === 0;
  return {
    claimed: true,
    day: progress.day,
    streak: nextStreak,
    weekly,
    coins: AD_CHEST_COINS + (weekly ? AD_STREAK_COINS : 0),
    cash: AD_CHEST_CASH
  };
}

export function repairAdProgress(gameMinutes, day, watched) {
  const today = adDay(gameMinutes);
  const count = Number(day) === today
    ? Math.max(0, Math.min(REPAIR_ADS_PER_DAY, Number(watched) || 0))
    : 0;
  return {
    day: today,
    watched: count,
    remaining: REPAIR_ADS_PER_DAY - count,
    total: REPAIR_ADS_PER_DAY
  };
}

export function claimRepairAd(gameMinutes, day, watched) {
  const progress = repairAdProgress(gameMinutes, day, watched);
  if (!progress.remaining) {
    return { claimed: false, reason: 'Les réparations publicitaires du jour sont épuisées.' };
  }
  return {
    claimed: true,
    day: progress.day,
    watched: progress.watched + 1,
    remaining: progress.remaining - 1
  };
}

export function claimAdReward(gameMinutes, day, watched) {
  const progress = adProgress(gameMinutes, day, watched);
  if (!progress.nextReward) return { ...progress, claimed: false, reward: 0 };
  const reward = progress.nextReward;
  return {
    ...adProgress(gameMinutes, progress.day, progress.watched + 1),
    claimed: true,
    reward
  };
}
