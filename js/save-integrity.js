/* ============================================================
   Intégrité des sauvegardes : signature locale et détection des
   modifications faites à la main dans le stockage du navigateur.
   Ce n'est pas une sécurité serveur : un joueur très motivé peut
   toujours modifier le code. Cela bloque les éditions occasionnelles
   du JSON et permet de restaurer la dernière sauvegarde saine.
   ============================================================ */

const SIGNATURE_PREFIX = 'etm1';
const SALT_A = 'EuroTruckManager::save::2026::a7f3c9';
const SALT_B = 'fret-securise::ne-pas-modifier::b91e4d';

function hash64(input) {
  const text = String(input || '');
  let h1 = 0x9e3779b9 ^ text.length;
  let h2 = 0x41c6ce57 ^ (text.length * 31);
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function canonicalPayload(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return '';
  const copy = { ...snapshot };
  delete copy.integrity;
  return JSON.stringify(copy);
}

export function signSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  const payload = { ...snapshot, secure: true };
  delete payload.integrity;
  const signature = hash64(`${SALT_A}|${canonicalPayload(payload)}|${SALT_B}`);
  return { ...payload, integrity: `${SIGNATURE_PREFIX}:${signature}` };
}

export function verifySnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return { ok: false, legacy: false, reason: 'Sauvegarde absente ou illisible.' };
  }
  if (!snapshot.integrity) {
    if (snapshot.secure) {
      return { ok: false, legacy: false, reason: 'Signature de sauvegarde manquante.' };
    }
    /* Ancienne sauvegarde d'avant la protection : acceptée puis signée
       au prochain enregistrement. */
    return { ok: true, legacy: true, reason: 'Ancienne sauvegarde sans signature.' };
  }
  const expected = `${SIGNATURE_PREFIX}:${hash64(`${SALT_A}|${canonicalPayload(snapshot)}|${SALT_B}`)}`;
  if (snapshot.integrity !== expected) {
    return { ok: false, legacy: false, reason: 'La sauvegarde a été modifiée.' };
  }
  return { ok: true, legacy: false, reason: '' };
}
