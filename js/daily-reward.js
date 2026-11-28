/* ============================================================
   Récompenses quotidiennes (système Euro Coach Manager)
   - 3 récompenses par jour réel : 1 principale + 2 bonus en argent
   - La récompense principale se réclame directement
   - Les 2 bonus demandent une publicité récompensée de 30 s
   - La série (streak) avance d'un jour par jour consécutif
   ============================================================ */

import { S } from './store.js';
import { formatCoins, formatMoney } from './utils.js';

export const REWARD_AD_MS = 30000;
export const DAILY_EXTRA_REWARDS = [
  { id: 'bonus1', amount: 1500 },
  { id: 'bonus2', amount: 3000 }
];

const CASH_BASE = 5000;
const CASH_STEP = 500;
const CASH_CAP = 20000;
const BONUS_EVERY = 7;
const BONUS_BASE = 8;
const BONUS_STEP = 1;
const BONUS_CAP = 12;

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function previousDateKey(now = new Date()) {
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return dateKey(yesterday);
}

export function ensureDailyRewardState() {
  if (!S.dailyReward || typeof S.dailyReward !== 'object') {
    S.dailyReward = { lastClaimDate: null, streak: 0, extrasDate: null, extrasClaimed: [] };
  }
  if (!Array.isArray(S.dailyReward.extrasClaimed)) S.dailyReward.extrasClaimed = [];
  if (typeof S.dailyReward.extrasDate !== 'string' || !S.dailyReward.extrasDate) {
    S.dailyReward.extrasDate = dateKey();
  }
  return S.dailyReward;
}

/* Récompense principale selon le jour de série (1 = premier jour). */
export function rewardForStreakDay(day) {
  const streakDay = Math.max(1, Math.round(Number(day) || 1));
  const cash = Math.min(CASH_CAP, Math.round((CASH_BASE + (streakDay - 1) * CASH_STEP) / 50) * 50);
  const coins = streakDay % BONUS_EVERY === 0
    ? Math.min(BONUS_CAP, BONUS_BASE + Math.round(streakDay / BONUS_EVERY) - 1)
    : 0;
  return { day: streakDay, cash, coins };
}

export function getDailyRewardStatus(now = new Date()) {
  const state = ensureDailyRewardState();
  const today = dateKey(now);
  const claimedToday = state.lastClaimDate === today;
  const streak = Number(state.streak) || 0;
  const nextDay = claimedToday ? Math.max(1, streak) : Math.max(1, state.lastClaimDate === previousDateKey(now) ? streak + 1 : 1);
  const next = rewardForStreakDay(nextDay);
  return {
    today,
    claimed: claimedToday,
    streak,
    nextDay,
    nextCash: next.cash,
    nextCoins: next.coins
  };
}

export function getDailyExtraStatus(now = new Date()) {
  const state = ensureDailyRewardState();
  const today = dateKey(now);
  if (state.extrasDate !== today) {
    state.extrasDate = today;
    state.extrasClaimed = [];
  }
  return DAILY_EXTRA_REWARDS.map(reward => ({
    ...reward,
    claimed: state.extrasClaimed.includes(reward.id)
  }));
}

function persist() {
  try {
    import('./persistence.js').then(module => {
      if (typeof module.saveGame === 'function') module.saveGame();
    }).catch(() => {});
  } catch (error) { /* sauvegarde automatique */ }
}

function grant({ cash = 0, coins = 0 }) {
  if (cash) S.money = Math.max(0, (Number(S.money) || 0) + cash);
  if (coins) S.coins = Math.max(0, (Number(S.coins) || 0) + coins);
}

function announce(text, tone = 'success') {
  try {
    import('./ui.js').then(module => {
      if (typeof module.toast === 'function') module.toast(text, tone);
    }).catch(() => {});
  } catch (error) { /* silencieux */ }
}

export function claimDailyReward() {
  const status = getDailyRewardStatus();
  if (status.claimed) return { claimed: false, reason: 'Récompense déjà réclamée aujourd’hui.' };
  const state = ensureDailyRewardState();
  const reward = rewardForStreakDay(status.nextDay);
  state.lastClaimDate = status.today;
  state.streak = status.nextDay;
  grant(reward);
  persist();
  renderDailyRewards();
  announce(`Récompense du jour : ${formatMoney(reward.cash)}${reward.coins ? ` + ${formatCoins(reward.coins)}` : ''}`);
  return { claimed: true, ...reward };
}

export async function claimDailyExtraReward(id) {
  const extras = getDailyExtraStatus();
  const target = extras.find(item => item.id === id);
  if (!target) return { claimed: false, reason: 'Récompense inconnue.' };
  if (target.claimed) return { claimed: false, reason: 'Déjà réclamée aujourd’hui.' };
  const state = ensureDailyRewardState();
  state.extrasClaimed.push(target.id);
  grant({ cash: target.amount });
  persist();
  renderDailyRewards();
  announce(`Bonus : ${formatMoney(target.amount)}`);
  return { claimed: true, amount: target.amount };
}

/* ---------------- Publicité simulée de 30 s ---------------- */

let adTimer = null;

export function playRewardAd(onDone) {
  const overlay = document.createElement('div');
  overlay.id = 'daily-ad-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;'
    + 'background:rgba(15,23,42,.72);backdrop-filter:blur(4px);';
  overlay.innerHTML = `
    <div style="width:min(420px,92vw);background:#fff;border-radius:18px;padding:22px;text-align:center;box-shadow:0 30px 80px rgba(2,6,23,.45);">
      <p style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#64748b;font-weight:600;margin:0 0 6px;">Publicité</p>
      <p style="font-size:15px;font-weight:700;color:#0f172a;margin:0 0 14px;">Votre récompense dans <span id="daily-ad-left">30</span> s</p>
      <div style="height:8px;border-radius:999px;background:#e2e8f0;overflow:hidden;margin-bottom:16px;">
        <div id="daily-ad-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#f59e0b,#f97316);transition:width 1s linear;"></div>
      </div>
      <p style="font-size:10px;color:#94a3b8;margin:0 0 16px;">Les publicités permettent de garder le jeu gratuit.</p>
      <button type="button" id="daily-ad-close" style="width:100%;border:0;border-radius:12px;padding:11px;font-size:12px;font-weight:700;color:#fff;background:#0f172a;cursor:pointer;">Fermer</button>
    </div>`;
  document.body.appendChild(overlay);

  let remaining = Math.round(REWARD_AD_MS / 1000);
  const left = overlay.querySelector('#daily-ad-left');
  const bar = overlay.querySelector('#daily-ad-bar');
  left.textContent = String(remaining);
  bar.style.width = '0%';

  const stop = () => {
    if (adTimer) clearInterval(adTimer);
    adTimer = null;
    overlay.remove();
  };

  overlay.querySelector('#daily-ad-close').addEventListener('click', stop);

  adTimer = setInterval(() => {
    remaining -= 1;
    if (left) left.textContent = String(Math.max(0, remaining));
    if (bar) bar.style.width = `${Math.min(100, ((REWARD_AD_MS / 1000 - remaining) / (REWARD_AD_MS / 1000)) * 100)}%`;
    if (remaining <= 0) {
      stop();
      if (typeof onDone === 'function') onDone();
    }
  }, 1000);
}

/* ---------------- Rendu de la page Récompenses ---------------- */

function card({ title, subtitle, amount, coins = 0, buttonLabel, disabled, badge, onClick }) {
  const wrapper = document.createElement('div');
  wrapper.className = 'panel';
  wrapper.style.cssText = 'padding:16px;border-radius:16px;border:1px solid #e2e8f0;background:#fff;margin-bottom:12px;'
    + 'display:flex;align-items:center;gap:14px;justify-content:space-between;';
  wrapper.innerHTML = `
    <div style="min-width:0;">
      <p style="margin:0;font-size:12px;font-weight:700;color:#0f172a;">${title}${badge ? ` <span style="font-size:9px;font-weight:700;color:#b45309;background:#fef3c7;border-radius:999px;padding:2px 7px;margin-left:6px;">${badge}</span>` : ''}</p>
      <p style="margin:2px 0 0;font-size:10px;color:#64748b;">${subtitle}</p>
      <p style="margin:6px 0 0;font-size:15px;font-weight:800;color:#0f172a;">${formatMoney(amount)}${coins ? ` <span style="font-size:12px;font-weight:700;color:#b45309;">+ ${formatCoins(coins)}</span>` : ''}</p>
    </div>
    <button type="button" ${disabled ? 'disabled' : ''} style="border:0;border-radius:12px;padding:10px 14px;font-size:11px;font-weight:700;cursor:${disabled ? 'default' : 'pointer'};background:${disabled ? '#e2e8f0' : '#0f172a'};color:${disabled ? '#94a3b8' : '#fff'};white-space:nowrap;">${buttonLabel}</button>`;
  const button = wrapper.querySelector('button');
  if (!disabled && button && onClick) button.addEventListener('click', onClick);
  return wrapper;
}

/* Sous-titre de la carte « Récompenses » du menu Plus. */
export function updatePlusRewardsHint() {
  const el = document.getElementById('plus-rewards-hint');
  if (!el) return;
  const status = getDailyRewardStatus();
  const extras = getDailyExtraStatus();
  const available = (status.claimed ? 0 : 1) + extras.filter(item => !item.claimed).length;
  el.textContent = available <= 0
    ? 'Tout est récupéré aujourd’hui. Revenez demain.'
    : `${available} récompense${available > 1 ? 's' : ''} disponible${available > 1 ? 's' : ''} aujourd’hui.`;
}

export function renderDailyRewards() {
  const summary = document.getElementById('rewards-summary');
  const list = document.getElementById('rewards-list');
  if (!summary && !list) return;

  const status = getDailyRewardStatus();
  const extras = getDailyExtraStatus();
  const claimedExtras = extras.filter(item => item.claimed).length;
  const done = (status.claimed ? 1 : 0) + claimedExtras;

  if (summary) {
    summary.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div>
          <p style="margin:0;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#64748b;font-weight:700;">Récompenses quotidiennes</p>
          <p style="margin:4px 0 0;font-size:15px;font-weight:800;color:#0f172a;">${done} / 3 récompenses récupérées</p>
          <p style="margin:2px 0 0;font-size:11px;color:#64748b;">Série actuelle : ${status.streak} jour${status.streak > 1 ? 's' : ''} · remise à zéro chaque jour réel.</p>
        </div>
        <div style="display:flex;gap:6px;">
          ${[0, 1, 2].map(index => `<span style="width:26px;height:8px;border-radius:999px;background:${index < done ? '#f59e0b' : '#e2e8f0'};"></span>`).join('')}
        </div>
      </div>`;
  }

  if (list) {
    list.innerHTML = '';
    list.appendChild(card({
      title: 'Récompense du jour',
      subtitle: status.claimed ? 'Revenez demain pour la suite de la série.' : `Jour ${status.nextDay} de la série`,
      amount: status.nextCash,
      coins: status.nextCoins,
      buttonLabel: status.claimed ? 'Récupérée' : 'Réclamer',
      disabled: status.claimed,
      badge: status.nextCoins ? 'BONUS' : '',
      onClick: () => claimDailyReward()
    }));

    extras.forEach(item => {
      list.appendChild(card({
        title: item.id === 'bonus1' ? 'Bonus publicitaire 1' : 'Bonus publicitaire 2',
        subtitle: item.claimed ? 'Déjà récupéré aujourd’hui.' : `Publicité de ${Math.round(REWARD_AD_MS / 1000)} s`,
        amount: item.amount,
        buttonLabel: item.claimed ? 'Récupéré' : 'Voir la pub',
        disabled: item.claimed,
        onClick: () => playRewardAd(() => claimDailyExtraReward(item.id))
      }));
    });
  }

  updatePlusRewardsHint();
}

if (typeof document !== 'undefined') {
  setTimeout(updatePlusRewardsHint, 1500);
  setInterval(updatePlusRewardsHint, 60000);
}
