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
