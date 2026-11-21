/* ============================================================
   Retours à l'écran : toast, notifications, modales.
   Aucune logique métier ici.
   ============================================================ */

import { S } from './store.js';
import { notificationsAllowed } from './settings.js';

let toastTimer = 0;

export function toast(text, options = {}) {
  const box = document.getElementById('toast');
  const textEl = document.getElementById('toastText');
  const iconEl = document.getElementById('toastIcon');
  if (!box || !textEl) return;

  const icon = options.icon || 'check';
  const tone = options.tone || 'amber';
  const colors = { amber: 'text-amber-400', green: 'text-emerald-400', red: 'text-rose-400', blue: 'text-sky-400' };

  textEl.textContent = text;
  if (iconEl) iconEl.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4 ${colors[tone] || colors.amber}"></i>`;
  box.classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), options.ms || 3200);
}

export function notify(title, body, type = 'info') {
  if (!notificationsAllowed(type)) return null;
  const item = {
    id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    body,
    type,
    at: S.gameMinutes,
    read: false
  };
  S.notifications.unshift(item);
  if (S.notifications.length > 60) S.notifications.length = 60;
  S.unread += 1;
  const badge = document.getElementById('notification-badge');
  if (badge) {
    badge.textContent = String(S.unread);
    badge.classList.toggle('hidden', S.unread === 0);
  }
  if (typeof S.onNotify === 'function') S.onNotify();
  return item;
}

export function markNotificationsRead() {
  S.unread = 0;
  S.notifications.forEach(item => { item.read = true; });
  const badge = document.getElementById('notification-badge');
  if (badge) {
    badge.textContent = '0';
    badge.classList.add('hidden');
  }
}

export function openModal({ title, sub = '', body = '', actions = [] }) {
  const modal = document.getElementById('modal');
  if (!modal) return;
  const titleEl = document.getElementById('modal-title');
  const subEl = document.getElementById('modal-sub');
  const bodyEl = document.getElementById('modal-body');
  const actionsEl = document.getElementById('modal-actions');

  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = sub;
  if (bodyEl) bodyEl.innerHTML = body;
  if (actionsEl) {
    actionsEl.innerHTML = '';
    actions.forEach(action => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = action.className || 'btn-light';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        if (action.keepOpen !== true) closeModal();
        if (typeof action.onClick === 'function') action.onClick();
      });
      actionsEl.appendChild(button);
    });
  }
  modal.classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

export function closeModal() {
  const modal = document.getElementById('modal');
  if (modal) modal.classList.add('hidden');
}

export function confirmAction({ title, message, confirmLabel = 'Confirmer', danger = false, onConfirm }) {
  openModal({
    title,
    body: `<p class="text-[11px] text-slate-600 leading-relaxed">${message}</p>`,
    actions: [
      { label: 'Annuler', className: 'btn-light', onClick: () => {} },
      { label: confirmLabel, className: danger ? 'btn-danger' : 'btn-dark', onClick: onConfirm }
    ]
  });
}
