/* ============================================================
   Récompenses publicitaires quotidiennes.
   Cinq publicités simulées par jour, avec une récompense
   croissante. Le compteur repart à zéro chaque jour de jeu.
   ============================================================ */

export const AD_REWARDS = [5, 8, 10, 12, 15];
export const ADS_PER_DAY = AD_REWARDS.length;
export const AD_TOTAL_COINS = AD_REWARDS.reduce((sum, value) => sum + value, 0);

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
