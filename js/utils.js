/* ============================================================
   Formatage et petits utilitaires partagés.
   ============================================================ */

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function round(value, decimals = 0) {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatMoney(value) {
  const n = Math.round(Number(value) || 0);
  return `${n.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} €`;
}

export function formatSignedMoney(value) {
  const n = Math.round(Number(value) || 0);
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${Math.abs(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} €`;
}

export function formatNumber(value) {
  return Math.round(Number(value) || 0).toLocaleString('fr-FR').replace(/\u202f/g, ' ');
}

export function formatCoins(value) {
  const n = Math.round(Number(value) || 0);
  return `${formatNumber(n)} pièce${n > 1 ? 's' : ''}`;
}

export function formatKm(value) {
  return `${formatNumber(value)} km`;
}

export function formatTonnes(kg) {
  const tonnes = (Number(kg) || 0) / 1000;
  return `${tonnes.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t`;
}

export function formatVolume(m3) {
  return `${Math.round(Number(m3) || 0)} m³`;
}

export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) return `${days} j ${hours} h`;
  if (hours > 0) return `${hours} h ${String(mins).padStart(2, '0')}`;
  return `${mins} min`;
}

export function formatPercent(value, digits = 0) {
  return `${(Number(value) || 0).toFixed(digits)} %`;
}

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function pick(array) {
  return array[Math.floor(Math.random() * array.length)];
}

export function weightedPick(entries) {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = Math.random() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.value;
  }
  return entries[entries.length - 1].value;
}
